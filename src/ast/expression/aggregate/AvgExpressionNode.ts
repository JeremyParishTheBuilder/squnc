import type { ColumnValue } from "../../../types/ColumnValue.js";
import type {
  ExpressionNode,
  ResolvedExpressionNode,
} from "../ExpressionNode.js";
import { AggregateBinaryExpressionMixin } from "./AggregateBinaryExpressionMixin.js";
import { AggregateExpressionNode } from "./AggregateExpressionNode.js";

export class AvgExpressionNode extends AggregateBinaryExpressionMixin(
  AggregateExpressionNode,
) {
  readonly kind = "avg" as const;

  constructor(readonly expr: ExpressionNode | ColumnValue) {
    super();
  }
}

export class ResolvedAvgExpressionNode {
  readonly kind = "avg" as const;

  constructor(readonly expr: ResolvedExpressionNode) {}
}
