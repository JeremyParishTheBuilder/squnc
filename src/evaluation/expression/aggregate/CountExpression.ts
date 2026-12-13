import type { RowView } from "../../../relational/RowView.js";
import type { ColumnValue } from "../../../types/ColumnValue.js";
import { safeIncrement } from "../../utility/safeNumericOperations.js";
import type { Expression } from "../Expression.js";
import type {
  AggregateAccumulator,
  AggregateExpression,
} from "./AggregateExpression.js";

export class CountExpression implements AggregateExpression<number> {
  constructor(private readonly expression?: Expression<RowView, ColumnValue>) {}

  createAccumulator(): AggregateAccumulator<number> {
    return new CountAccumulator(this.expression);
  }
}

export class CountAccumulator implements AggregateAccumulator<number> {
  private count = 0;

  constructor(private readonly expression?: Expression<RowView, ColumnValue>) {}

  accumulate(row: RowView): void {
    if (!this.expression || this.expression.evaluate(row) !== null) {
      this.count = safeIncrement(this.count);
    }
  }

  result(): number {
    return this.count;
  }
}
