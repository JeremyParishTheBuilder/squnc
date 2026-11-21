import type { RowView } from "../../../relational/RowView.js";
import type { Predicate } from "../../predicate/Predicate.js";
import type { PlanNode } from "../PlanNode.js";

export class RightJoinPlanNode implements PlanNode {
  constructor(
    public left: PlanNode,
    public right: PlanNode,
    public predicate: Predicate,
    public leftWidth: number,
  ) {}

  public *execute(): IterableIterator<RowView> {
    yield* rightJoin(
      this.left.execute(),
      this.right.execute(),
      this.predicate,
      this.leftWidth,
    );
  }
}

function* rightJoin(
  left: IterableIterator<RowView>,
  right: IterableIterator<RowView>,
  predicate: Predicate,
  leftWidth: number,
): IterableIterator<RowView> {
  let index = 0;
  const leftRows = [...left];

  for (const rightRow of right) {
    let matched = false;

    for (const leftRow of leftRows) {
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
        values: [...Array(leftWidth).fill(null), ...rightRow.values],
      };
    }
  }
}
