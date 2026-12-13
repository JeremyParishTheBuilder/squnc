import type { RowView } from "../../../relational/RowView.js";
import type { ColumnValue } from "../../../types/ColumnValue.js";
import {
  assertFiniteNumber,
  assertIsNumber,
} from "../../utility/numericAssertion.js";
import { safeAdd } from "../../utility/safeNumericOperations.js";
import type { Expression } from "../Expression.js";
import type {
  AggregateAccumulator,
  AggregateExpression,
} from "./AggregateExpression.js";

export class SumExpression implements AggregateExpression<number | null> {
  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  createAccumulator(): AggregateAccumulator<number | null> {
    return new SumAccumulator(this.expression);
  }
}

export class SumAccumulator implements AggregateAccumulator<number | null> {
  private sum: number | null = null;

  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  accumulate(row: RowView): void {
    const value = this.expression.evaluate(row);

    if (value === null) {
      return;
    }

    assertIsNumber(value);
    assertFiniteNumber(value);

    this.sum = this.sum === null ? value : safeAdd(this.sum, value);
  }

  result(): number | null {
    return this.sum;
  }
}
