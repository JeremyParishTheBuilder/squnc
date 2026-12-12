import type { StructuredValue } from "../../../mapping/value/StructuredValue.js";
import type { RowView } from "../../../relational/RowView.js";

export interface AggregateExpression<
  TResult extends StructuredValue = StructuredValue,
> {
  createAccumulator(): AggregateAccumulator<TResult>;
}

export interface AggregateAccumulator<
  TResult extends StructuredValue = StructuredValue,
> {
  accumulate(row: RowView): void;
  result(): TResult;
}
