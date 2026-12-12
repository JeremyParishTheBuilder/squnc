import type { ColumnValue } from "../../../types/ColumnValue.js";
import type { BinaryOperator } from "../BinaryExpressionNode.js";
import type {
  ExpressionNode,
  ResolvedExpressionNode,
} from "../ExpressionNode.js";
import { AggregateBinaryExpressionMixin } from "./AggregateBinaryExpressionMixin.js";
import {
  AggregateExpressionNode,
  type ResolvedAggregateExpressionNode,
} from "./AggregateExpressionNode.js";

export type AggregateExpressionOperand =
  AggregateExpressionNode | ExpressionNode | ColumnValue;

export class AggregateBinaryExpressionNode extends AggregateBinaryExpressionMixin(
  AggregateExpressionNode,
) {
  readonly kind = "aggregate_binary" as const;

  constructor(
    readonly left: AggregateExpressionOperand,
    readonly operator: BinaryOperator,
    readonly right: AggregateExpressionOperand,
  ) {
    super();
  }
}

export type ResolvedAggregateOperand =
  ResolvedAggregateExpressionNode | ResolvedExpressionNode;

export class ResolvedAggregateBinaryExpressionNode {
  readonly kind = "aggregate_binary" as const;

  constructor(
    public readonly left: ResolvedAggregateOperand,
    public readonly operator: BinaryOperator,
    public readonly right: ResolvedAggregateOperand,
  ) {}
}
