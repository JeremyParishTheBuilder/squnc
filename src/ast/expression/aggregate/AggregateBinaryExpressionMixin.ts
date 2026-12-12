import type { ColumnValue } from "../../../types/ColumnValue.js";
import type { ExpressionNode } from "../ExpressionNode.js";
import { AggregateBinaryExpressionNode } from "./AggregateBinaryExpressionNode.js";
import type { AggregateExpressionNode } from "./AggregateExpressionNode.js";

type AggregateExpressionNodeConstructor = abstract new (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ...args: any[]
) => AggregateExpressionNode;

export function AggregateBinaryExpressionMixin<
  TBase extends AggregateExpressionNodeConstructor,
>(Base: TBase) {
  abstract class AggregateBinaryExpressionMethods extends Base {
    add(expr: AggregateExpressionNode | ExpressionNode | ColumnValue) {
      return new AggregateBinaryExpressionNode(this, "add", expr);
    }

    subtract(expr: AggregateExpressionNode | ExpressionNode | ColumnValue) {
      return new AggregateBinaryExpressionNode(this, "subtract", expr);
    }

    multiply(expr: AggregateExpressionNode | ExpressionNode | ColumnValue) {
      return new AggregateBinaryExpressionNode(this, "multiply", expr);
    }

    divide(expr: AggregateExpressionNode | ExpressionNode | ColumnValue) {
      return new AggregateBinaryExpressionNode(this, "divide", expr);
    }

    mod(expr: AggregateExpressionNode | ExpressionNode | ColumnValue) {
      return new AggregateBinaryExpressionNode(this, "mod", expr);
    }
  }

  return AggregateBinaryExpressionMethods;
}
