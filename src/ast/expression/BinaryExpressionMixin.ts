import type { ColumnValue } from "../../types/ColumnValue.js";
import {
  AggregateBinaryExpressionNode,
  type AggregateExpressionOperand,
} from "./aggregate/AggregateBinaryExpressionNode.js";
import { AggregateExpressionNode } from "./aggregate/AggregateExpressionNode.js";
import { BinaryExpressionNode } from "./BinaryExpressionNode.js";
import type { ExpressionNode } from "./ExpressionNode.js";

// TypeScript requires mixin constructors to use `any[]`.
type ExpressionNodeConstructor = abstract new (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...args: any[]
) => ExpressionNode;

export function BinaryExpressionMixin<TBase extends ExpressionNodeConstructor>(
  Base: TBase,
) {
  abstract class BinaryExpressionMethods extends Base {
    add(expr: AggregateExpressionNode): AggregateBinaryExpressionNode;
    add(expr: ExpressionNode | ColumnValue): BinaryExpressionNode;
    add(expr: AggregateExpressionOperand) {
      if (expr instanceof AggregateExpressionNode) {
        return new AggregateBinaryExpressionNode(this, "add", expr);
      }

      return new BinaryExpressionNode(this, "add", expr);
    }

    subtract(expr: AggregateExpressionNode): AggregateBinaryExpressionNode;
    subtract(expr: ExpressionNode | ColumnValue): BinaryExpressionNode;
    subtract(expr: AggregateExpressionOperand) {
      if (expr instanceof AggregateExpressionNode) {
        return new AggregateBinaryExpressionNode(this, "subtract", expr);
      }

      return new BinaryExpressionNode(this, "subtract", expr);
    }

    multiply(expr: AggregateExpressionNode): AggregateBinaryExpressionNode;
    multiply(expr: ExpressionNode | ColumnValue): BinaryExpressionNode;
    multiply(expr: AggregateExpressionOperand) {
      if (expr instanceof AggregateExpressionNode) {
        return new AggregateBinaryExpressionNode(this, "multiply", expr);
      }

      return new BinaryExpressionNode(this, "multiply", expr);
    }

    divide(expr: AggregateExpressionNode): AggregateBinaryExpressionNode;
    divide(expr: ExpressionNode | ColumnValue): BinaryExpressionNode;
    divide(expr: AggregateExpressionOperand) {
      if (expr instanceof AggregateExpressionNode) {
        return new AggregateBinaryExpressionNode(this, "divide", expr);
      }

      return new BinaryExpressionNode(this, "divide", expr);
    }

    mod(expr: AggregateExpressionNode): AggregateBinaryExpressionNode;
    mod(expr: ExpressionNode | ColumnValue): BinaryExpressionNode;
    mod(expr: AggregateExpressionOperand) {
      if (expr instanceof AggregateExpressionNode) {
        return new AggregateBinaryExpressionNode(this, "mod", expr);
      }

      return new BinaryExpressionNode(this, "mod", expr);
    }
  }

  return BinaryExpressionMethods;
}
