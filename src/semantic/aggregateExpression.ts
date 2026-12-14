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
import { ResolvedAvgExpressionNode } from "../ast/expression/aggregate/AvgExpressionNode.js";
import { ResolvedCountExpressionNode } from "../ast/expression/aggregate/CountExpressionNode.js";
import { ResolvedMaxExpressionNode } from "../ast/expression/aggregate/MaxExpressionNode.js";
import { ResolvedMinExpressionNode } from "../ast/expression/aggregate/MinExpressionNode.js";
import { ResolvedSumExpressionNode } from "../ast/expression/aggregate/SumExpressionNode.js";
import {
  AggregateBinaryExpression,
  type AggregateBinaryOperand,
} from "../evaluation/expression/aggregate/AggregateBinaryExpression.js";
import type { AggregateExpression } from "../evaluation/expression/aggregate/AggregateExpression.js";
import { AvgExpression } from "../evaluation/expression/aggregate/AvgExpression.js";
import { CountExpression } from "../evaluation/expression/aggregate/CountExpression.js";
import { MaxExpression } from "../evaluation/expression/aggregate/MaxExpression.js";
import { MinExpression } from "../evaluation/expression/aggregate/MinExpression.js";
import { SumExpression } from "../evaluation/expression/aggregate/SumExpression.js";
import {
  isNumericSqlType,
  SQL_DECIMAL,
  SQL_INTEGER,
  type ExpressionSqlType,
  type SqlType,
} from "../types/SqlType.js";
import {
  assertNumericExpressionType,
  bindExpression,
  commonExpressionSqlType,
  evaluateRowIndependentExpression,
  getNameFromExpression,
  isRowIndependentExpression,
  resolveExpression,
  sqlTypeFromExpression,
} from "./expression.js";
import type { ColumnBinder } from "./relation/ColumnBinder.js";
import type { ColumnResolver } from "./relation/ColumnResolver.js";
import { requireConcreteSqlType } from "./select.js";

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
      const left = resolveAggregateOperand(expr.left, scope);
      const right = resolveAggregateOperand(expr.right, scope);

      assertNumericBinaryOperands(left, right, "aggregate_binary");

      return new ResolvedAggregateBinaryExpressionNode(
        left,
        expr.operator,
        right,
      );
    }

    case "sum": {
      const innerExpression = resolveExpression(expr.expr, scope);

      assertNumericExpressionType(innerExpression, expr.kind);

      return new ResolvedSumExpressionNode(innerExpression);
    }

    case "min": {
      const innerExpression = resolveExpression(expr.expr, scope);

      assertNumericExpressionType(innerExpression, expr.kind);

      return new ResolvedMinExpressionNode(innerExpression);
    }

    case "max": {
      const innerExpression = resolveExpression(expr.expr, scope);

      assertNumericExpressionType(innerExpression, expr.kind);

      return new ResolvedMaxExpressionNode(innerExpression);
    }

    case "avg": {
      const innerExpression = resolveExpression(expr.expr, scope);

      assertNumericExpressionType(innerExpression, expr.kind);

      return new ResolvedAvgExpressionNode(innerExpression);
    }

    default: {
      const _exhaustiveCheck: never = expr;
      throw new Error(`Unsupported aggregate expression: ${expr}`);
    }
  }
}

export function assertNumericBinaryOperands(
  left: ResolvedAggregateOperand,
  right: ResolvedAggregateOperand,
  context: string,
): void {
  const leftType = sqlTypeFromAggregateOperand(left);
  const rightType = sqlTypeFromAggregateOperand(right);

  const leftValid = leftType.kind === "null" || isNumericSqlType(leftType);

  const rightValid = rightType.kind === "null" || isNumericSqlType(rightType);

  if (!leftValid || !rightValid) {
    throw new Error(`${context} requires numeric operands.`);
  }

  if (leftType.kind === "null" && rightType.kind === "null") {
    throw new Error(
      `${context} cannot infer a numeric type from NULL operands.`,
    );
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

    case "sum": {
      return new SumExpression(bindExpression(expr.expr, binder));
    }

    case "min": {
      return new MinExpression(bindExpression(expr.expr, binder));
    }

    case "max": {
      return new MaxExpression(bindExpression(expr.expr, binder));
    }

    case "avg": {
      return new AvgExpression(bindExpression(expr.expr, binder));
    }

    default: {
      const _exhaustiveCheck: never = expr;
      throw new Error(`Unsupported aggregate expression: ${expr}`);
    }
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
    case "count": {
      const innerName =
        expr.expr === "*" ? "*" : getNameFromExpression(expr.expr);
      return `count(${innerName})`;
    }

    case "sum":
    case "min":
    case "max":
    case "avg": {
      const innerName = getNameFromExpression(expr.expr);
      return `${expr.kind}(${innerName})`;
    }

    case "aggregate_binary":
      return expr.kind;

    default: {
      const _exhaustiveCheck: never = expr;
      throw new Error(`Unsupported expression: ${expr}`);
    }
  }
}

export function sqlTypeFromAggregateExpression(
  expr: ResolvedAggregateExpressionNode,
): SqlType {
  switch (expr.kind) {
    case "count":
      return SQL_INTEGER;

    case "aggregate_binary":
      return commonExpressionSqlType([
        sqlTypeFromAggregateOperand(expr.left),
        sqlTypeFromAggregateOperand(expr.right),
      ]);

    case "sum":
    case "min":
    case "max": {
      return requireConcreteSqlType(sqlTypeFromExpression(expr.expr));
    }

    case "avg":
      return SQL_DECIMAL;

    default: {
      const _exhaustiveCheck: never = expr;
      throw new Error(`Unsupported expression: ${expr}`);
    }
  }
}

export function sqlTypeFromAggregateOperand(
  operand: ResolvedAggregateOperand,
): ExpressionSqlType {
  if (isResolvedAggregateExpressionNode(operand)) {
    return sqlTypeFromAggregateExpression(operand);
  }

  return sqlTypeFromExpression(operand);
}

export function assertNumericSqlType(
  type: ExpressionSqlType,
  context: string,
): void {
  if (type.kind === "null" || !isNumericSqlType(type)) {
    throw new Error(`${context} requires numeric operands.`);
  }
}

export function getAggregateExpressionNullability(
  expr: ResolvedAggregateExpressionNode,
): boolean {
  switch (expr.kind) {
    case "count":
      return false;

    case "aggregate_binary":
    case "sum":
    case "min":
    case "max":
    case "avg":
      return true;

    default: {
      const _exhaustiveCheck: never = expr;
      throw new Error(`Unsupported expression: ${expr}`);
    }
  }
}
