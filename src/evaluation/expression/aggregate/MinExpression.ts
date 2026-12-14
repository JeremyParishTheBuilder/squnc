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

export class MinExpression implements AggregateExpression<number | null> {
  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  createAccumulator(): AggregateAccumulator<number | null> {
    return new MinAccumulator(this.expression);
  }
}

export class MinAccumulator implements AggregateAccumulator<number | null> {
  private min: number | null = null;

  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  accumulate(row: RowView): void {
    const value = this.expression.evaluate(row);
    console.log(value);

    if (value === null) {
      return;
    }

    assertIsNumber(value);
    assertFiniteNumber(value);

    if (this.min === null) {
      this.min = value;
      return;
    }

    this.min = value < this.min ? value : this.min;
  }

  result(): number | null {
    return this.min;
  }
}
