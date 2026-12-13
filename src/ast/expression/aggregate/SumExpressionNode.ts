import type { ColumnValue } from "../../../types/ColumnValue.js";
import type {
  ExpressionNode,
  ResolvedExpressionNode,
} from "../ExpressionNode.js";
import { AggregateBinaryExpressionMixin } from "./AggregateBinaryExpressionMixin.js";
import { AggregateExpressionNode } from "./AggregateExpressionNode.js";

export class SumExpressionNode extends AggregateBinaryExpressionMixin(
  AggregateExpressionNode,
) {
  readonly kind = "sum" as const;

  constructor(readonly expr: ExpressionNode | ColumnValue) {
    super();
  }
}

export class ResolvedSumExpressionNode {
  readonly kind = "sum" as const;

  constructor(readonly expr: ResolvedExpressionNode) {}
}
