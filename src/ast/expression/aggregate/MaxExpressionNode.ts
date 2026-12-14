import type { ColumnValue } from "../../../types/ColumnValue.js";
import type {
  ExpressionNode,
  ResolvedExpressionNode,
} from "../ExpressionNode.js";
import { AggregateBinaryExpressionMixin } from "./AggregateBinaryExpressionMixin.js";
import { AggregateExpressionNode } from "./AggregateExpressionNode.js";

export class MaxExpressionNode extends AggregateBinaryExpressionMixin(
  AggregateExpressionNode,
) {
  readonly kind = "max" as const;

  constructor(readonly expr: ExpressionNode | ColumnValue) {
    super();
  }
}

export class ResolvedMaxExpressionNode {
  readonly kind = "max" as const;

  constructor(readonly expr: ResolvedExpressionNode) {}
}
