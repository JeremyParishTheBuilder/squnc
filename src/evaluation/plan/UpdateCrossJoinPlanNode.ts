import type { RowView } from "../../relational/RowView.js";
import type { PlanNode } from "./PlanNode.js";

export interface UpdateCrossJoinRowView extends RowView {
  leftRow: RowView;
}

export class UpdateCrossJoinPlanNode implements PlanNode {
  constructor(
    public left: PlanNode,
    public right: PlanNode,
  ) {}

  public *execute(): IterableIterator<UpdateCrossJoinRowView> {
    yield* updateCrossJoin(this.left.execute(), this.right.execute());
  }
}

function* updateCrossJoin(
  left: IterableIterator<RowView>,
  right: IterableIterator<RowView>,
): IterableIterator<UpdateCrossJoinRowView> {
  let index = 0;
  const rightRows = [...right];

  for (const leftRow of left) {
    for (const rightRow of rightRows) {
      yield {
        index: index++,
        values: [...leftRow.values, ...rightRow.values],
        leftRow,
      };
    }
  }
}

export function* toUpdateRowViews(
  rows: IterableIterator<UpdateCrossJoinRowView>,
): IterableIterator<RowView> {
  for (const row of rows) {
    yield {
      index: row.leftRow.index,
      values: row.values,
    };
  }
}
