import type { Table } from "../../relational/Table.js";
import {
  relationColumnsFromTable,
  type RelationColumn,
} from "./RelationColumn.js";

export interface RelationBinding {
  databaseName?: string;
  name?: string;
  columns: readonly RelationColumn[];
}

export function relationBindingFromTable(
  table: Table,
  databaseName?: string,
): RelationBinding {
  return {
    databaseName,
    name: table.name,
    columns: relationColumnsFromTable(table),
  };
}
