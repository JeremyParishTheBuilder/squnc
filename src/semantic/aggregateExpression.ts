import {
  ResolvedAggregateBinaryExpressionNode,
  type AggregateExpressionOperand,
  type ResolvedAggregateOperand,
} from "../ast/expression/aggregate/AggregateBinaryExpressionNode.js";
import {
  isAggregateExpressionNode,
  isAggregateExpressionNodeUnion,
  isResolvedAggregateExpressionNode,
  type AggregateExpressionNode,
  type ResolvedAggregateExpressionNode,
} from "../ast/expression/aggregate/AggregateExpressionNode.js";
import { ResolvedCountExpressionNode } from "../ast/expression/aggregate/CountExpressionNode.js";
import {
  AggregateBinaryExpression,
  type AggregateBinaryOperand,
} from "../evaluation/expression/aggregate/AggregateBinaryExpression.js";
import type { AggregateExpression } from "../evaluation/expression/aggregate/AggregateExpression.js";
import { CountExpression } from "../evaluation/expression/aggregate/CountExpression.js";
import { SQL_DECIMAL, SQL_INTEGER, type SqlType } from "../types/SqlType.js";
import {
  bindExpression,
  evaluateRowIndependentExpression,
  isRowIndependentExpression,
  resolveExpression,
} from "./expression.js";
import type { ColumnBinder } from "./relation/ColumnBinder.js";
import type { ColumnResolver } from "./relation/ColumnResolver.js";

export function resolveAggregateExpression(
  expr: AggregateExpressionNode,
  scope: ColumnResolver,
): ResolvedAggregateExpressionNode {
  if (!isAggregateExpressionNodeUnion(expr)) {
    throw new Error(`Unsupported expression node: ${expr.kind}`);
  }

  switch (expr.kind) {
    case "count":
      return new ResolvedCountExpressionNode(
        expr.expr === "*" ? "*" : resolveExpression(expr.expr, scope),
      );

    case "aggregate_binary": {
      return new ResolvedAggregateBinaryExpressionNode(
        resolveAggregateOperand(expr.left, scope),
        expr.operator,
        resolveAggregateOperand(expr.right, scope),
      );
    }

    default:
      throw new Error(`Unsupported aggregate expression: ${expr}`);
  }
}

function resolveAggregateOperand(
  expr: AggregateExpressionOperand,
  scope: ColumnResolver,
): ResolvedAggregateOperand {
  if (isAggregateExpressionNode(expr)) {
    return resolveAggregateExpression(expr, scope);
  }

  const resolved = resolveExpression(expr, scope);

  if (!isRowIndependentExpression(resolved)) {
    throw new Error(
      "Scalar expression outside an aggregate must be row-independent.",
    );
  }

  return resolved;
}

export function bindAggregateExpression(
  expr: ResolvedAggregateExpressionNode,
  binder: ColumnBinder,
): AggregateExpression<number | null> {
  switch (expr.kind) {
    case "count":
      return new CountExpression(
        expr.expr === "*" ? undefined : bindExpression(expr.expr, binder),
      );

    case "aggregate_binary": {
      return new AggregateBinaryExpression(
        bindAggregateOperand(expr.left, binder),
        expr.operator,
        bindAggregateOperand(expr.right, binder),
      );
    }

    default:
      throw new Error(`Unsupported aggregate expression: ${expr}`);
  }
}

function bindAggregateOperand(
  expr: ResolvedAggregateOperand,
  binder: ColumnBinder,
): AggregateBinaryOperand {
  if (isResolvedAggregateExpressionNode(expr)) {
    return {
      kind: "aggregate",
      expression: bindAggregateExpression(expr, binder),
    };
  }

  if (!isRowIndependentExpression(expr)) {
    throw new Error(
      "Scalar operands alongside aggregates must be row-independent.",
    );
  }

  const expression = bindExpression(expr, binder);
  const value = evaluateRowIndependentExpression(expression);

  if (value !== null && typeof value !== "number") {
    throw new Error(
      "Scalar operands of arithmetic aggregate expressions must be numeric.",
    );
  }

  return {
    kind: "scalar",
    value: value,
  };
}

export function getNameFromAggregateExpression(
  expr: ResolvedAggregateExpressionNode,
): string | undefined {
  switch (expr.kind) {
    case "count":
      return "count";

    case "aggregate_binary":
      return "aggregate_binary";

    default:
      return undefined;
  }
}

export function sqlTypeFromAggregateExpression(
  expr: ResolvedAggregateExpressionNode,
): SqlType {
  switch (expr.kind) {
    case "count":
      return SQL_INTEGER;

    case "aggregate_binary":
      return SQL_DECIMAL;

    default:
      throw new Error(`Unsupported expression: ${expr}`);
  }
}

export function getAggregateExpressionNullability(
  expr: ResolvedAggregateExpressionNode,
): boolean {
  switch (expr.kind) {
    case "count":
      return false;

    case "aggregate_binary":
      return true;

    default:
      throw new Error(`Unsupported expression: ${expr}`);
  }
}
