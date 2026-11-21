import type { RowView } from "../../../relational/RowView.js";
import type { Predicate } from "../../predicate/Predicate.js";
import type { PlanNode } from "../PlanNode.js";

export class LeftJoinPlanNode implements PlanNode {
  constructor(
    public left: PlanNode,
    public right: PlanNode,
    public predicate: Predicate,
    public rightWidth: number,
  ) {}

  public *execute(): IterableIterator<RowView> {
    yield* leftJoin(
      this.left.execute(),
      this.right.execute(),
      this.predicate,
      this.rightWidth,
    );
  }
}

function* leftJoin(
  left: IterableIterator<RowView>,
  right: IterableIterator<RowView>,
  predicate: Predicate,
  rightWidth: number,
): IterableIterator<RowView> {
  let index = 0;
  const rightRows = [...right];

  for (const leftRow of left) {
    let matched = false;

    for (const rightRow of rightRows) {
      const values = [...leftRow.values, ...rightRow.values];

      if (predicate.evaluate({ index, values })) {
        matched = true;

        yield {
          index: index++,
          values,
        };
      }
    }

    if (!matched) {
      yield {
        index: index++,
        values: [...leftRow.values, ...Array(rightWidth).fill(null)],
      };
    }
  }
}
