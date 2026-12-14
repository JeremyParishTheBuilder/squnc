import type { RowView } from "../../../relational/RowView.js";
import type { ColumnValue } from "../../../types/ColumnValue.js";
import {
  assertFiniteNumber,
  assertIsNumber,
} from "../../utility/numericAssertion.js";
import {
  safeAdd,
  safeDivide,
  safeIncrement,
} from "../../utility/safeNumericOperations.js";
import type { Expression } from "../Expression.js";
import type {
  AggregateAccumulator,
  AggregateExpression,
} from "./AggregateExpression.js";

export class AvgExpression implements AggregateExpression<number | null> {
  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  createAccumulator(): AggregateAccumulator<number | null> {
    return new AvgAccumulator(this.expression);
  }
}

export class AvgAccumulator implements AggregateAccumulator<number | null> {
  private sum: number | null = null;
  private count: number = 0;

  constructor(private readonly expression: Expression<RowView, ColumnValue>) {}

  accumulate(row: RowView): void {
    const value = this.expression.evaluate(row);

    if (value === null) {
      return;
    }

    assertIsNumber(value);
    assertFiniteNumber(value);

    this.sum = this.sum === null ? value : safeAdd(this.sum, value);
    this.count = safeIncrement(this.count);
  }

  result(): number | null {
    return this.sum === null ? null : safeDivide(this.sum, this.count);
  }
}
