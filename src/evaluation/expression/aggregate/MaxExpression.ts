import type { RowView } from "../../../relational/RowView.js";
import type { ColumnValue } from "../../../types/ColumnValue.js";
import {
  assertFiniteNumber,
  assertIsNumber,
} from "../../utility/numericAssertion.js";
import type { Expression } from "../Expression.js";
import type {
  AggregateAccumulator,
  AggregateExpression,
} from "./AggregateExpression.js";

export class MaxExpression implements AggregateExpression<number | null> {
  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  createAccumulator(): AggregateAccumulator<number | null> {
    return new MaxAccumulator(this.expression);
  }
}

export class MaxAccumulator implements AggregateAccumulator<number | null> {
  private max: number | null = null;

  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  accumulate(row: RowView): void {
    const value = this.expression.evaluate(row);

    if (value === null) {
      return;
    }

    assertIsNumber(value);
    assertFiniteNumber(value);

    if (this.max === null) {
      this.max = value;
      return;
    }

    this.max = value > this.max ? value : this.max;
  }

  result(): number | null {
    return this.max;
  }
}
