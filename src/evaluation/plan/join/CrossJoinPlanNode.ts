import type { RowView } from "../../../relational/RowView.js";
import type { PlanNode } from "../PlanNode.js";

export class CrossJoinPlanNode implements PlanNode {
  constructor(
    public left: PlanNode,
    public right: PlanNode,
  ) {}

  public *execute(): IterableIterator<RowView> {
    yield* crossJoin(this.left.execute(), this.right.execute());
  }
}

function* crossJoin(
  left: IterableIterator<RowView>,
  right: IterableIterator<RowView>,
): IterableIterator<RowView> {
  let index = 0;
  const rightRows = [...right];

  for (const leftRow of left) {
    for (const rightRow of rightRows) {
      const values = [...leftRow.values, ...rightRow.values];

      yield {
        index: index++,
        values,
      };
    }
  }
}
