import type { ColumnValue } from "../../../types/ColumnValue.js";
import type {
  ExpressionNode,
  ResolvedExpressionNode,
} from "../ExpressionNode.js";
import { AggregateBinaryExpressionMixin } from "./AggregateBinaryExpressionMixin.js";
import { AggregateExpressionNode } from "./AggregateExpressionNode.js";

export class MinExpressionNode extends AggregateBinaryExpressionMixin(
  AggregateExpressionNode,
) {
  readonly kind = "min" as const;

  constructor(readonly expr: ExpressionNode | ColumnValue) {
    super();
  }
}

export class ResolvedMinExpressionNode {
  readonly kind = "min" as const;

  constructor(readonly expr: ResolvedExpressionNode) {}
}
