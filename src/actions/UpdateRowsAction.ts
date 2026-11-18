import { type Action } from "./Action.js";
import { type Databases } from "../relational/Databases.js";
import { type ColumnId } from "../relational/Column.js";
import { type Predicate } from "../evaluation/predicate/Predicate.js";
import { FilterNode } from "../evaluation/plan/FilterNode.js";
import { TableScanNode } from "../evaluation/plan/TableScanNode.js";
import { type PlanNode } from "../evaluation/plan/PlanNode.js";
import type { UpdateAssignment } from "../types/UpdateAssignment.js";
import {
  toUpdateRowViews,
  UpdateCrossJoinPlanNode,
  type UpdateCrossJoinRowView,
} from "../evaluation/plan/UpdateCrossJoinPlanNode.js";

export class UpdateRowsAction implements Action {
  constructor(
    private dbName: string,
    private tableName: string,
    private assignments: Map<ColumnId, UpdateAssignment>,
    private fromSource?: PlanNode,
    private whereClause?: Predicate,
  ) {}

  apply(databases: Databases) {
    const db = databases.requireByName(this.dbName);

    const table = db.tables.requireByName(this.tableName);

    const tablePlanNode: TableScanNode = new TableScanNode(table);

    let node: PlanNode = tablePlanNode;

    if (this.fromSource) {
      node = new UpdateCrossJoinPlanNode(node, this.fromSource);
    }

    if (this.whereClause) {
      node = new FilterNode(this.whereClause, node);
    }

    const affectedRows = this.fromSource
      ? toUpdateRowViews(
          node.execute() as IterableIterator<UpdateCrossJoinRowView>,
        )
      : node.execute();

    const updatedDatabase = db.resolveAndUpdateRows(
      this.tableName,
      affectedRows,
      this.assignments,
    );

    return databases.update(updatedDatabase);
  }
}
