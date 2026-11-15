import { type Action } from "./Action.js";
import { type Databases } from "../relational/Databases.js";
import type { TableId } from "../relational/Table.js";

export class DropTableAction implements Action {
  constructor(
    private dbName: string,
    private tableId: TableId,
  ) {}

  apply(databases: Databases): Databases {
    const db = databases.requireByName(this.dbName);

    db.tables.require(this.tableId);

    return databases.update(db.removeTableById(this.tableId));
  }
}
