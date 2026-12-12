import type { RowView } from "../../relational/RowView.js";
import type { AggregateExpression } from "../expression/aggregate/AggregateExpression.js";
import type { PlanNode } from "./PlanNode.js";

export class AggregateProjectionNode implements PlanNode {
  constructor(
    readonly input: PlanNode,
    readonly aggregates: readonly AggregateExpression[],
  ) {}

  public *execute(): IterableIterator<RowView> {
    const accumulators = this.aggregates.map((aggregate) =>
      aggregate.createAccumulator(),
    );

    for (const row of this.input.execute()) {
      for (const accumulator of accumulators) {
        accumulator.accumulate(row);
      }
    }

    yield {
      index: 0,
      values: accumulators.map((accumulator) => accumulator.result()),
    };
  }
}
