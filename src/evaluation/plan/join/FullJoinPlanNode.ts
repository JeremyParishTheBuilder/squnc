import type { RowView } from "../../../relational/RowView.js";
import type { Predicate } from "../../predicate/Predicate.js";
import type { PlanNode } from "../PlanNode.js";

export class FullJoinPlanNode implements PlanNode {
  constructor(
    public left: PlanNode,
    public right: PlanNode,
    public predicate: Predicate,
    public leftWidth: number,
    public rightWidth: number,
  ) {}

  public *execute(): IterableIterator<RowView> {
    yield* fullJoin(
      this.left.execute(),
      this.right.execute(),
      this.predicate,
      this.leftWidth,
      this.rightWidth,
    );
  }
}

function* fullJoin(
  left: IterableIterator<RowView>,
  right: IterableIterator<RowView>,
  predicate: Predicate,
  rightWidth: number,
  leftWidth: number,
): IterableIterator<RowView> {
  let index = 0;
  const rightRows = [...right];
  const matchedRight = new Set<number>();

  for (const leftRow of left) {
    let matchedLeft = false;

    for (let i = 0; i < rightRows.length; i++) {
      const rightRow = rightRows[i];
      const values = [...leftRow.values, ...rightRow.values];

      if (predicate.evaluate({ index, values })) {
        matchedLeft = true;
        matchedRight.add(i);

        yield {
          index: index++,
          values,
        };
      }
    }

    if (!matchedLeft) {
      yield {
        index: index++,
        values: [...leftRow.values, ...Array(rightWidth).fill(null)],
      };
    }
  }

  for (let i = 0; i < rightRows.length; i++) {
    if (!matchedRight.has(i)) {
      yield {
        index: index++,
        values: [...Array(leftWidth).fill(null), ...rightRows[i].values],
      };
    }
  }
}
