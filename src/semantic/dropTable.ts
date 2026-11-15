import type { Action } from "../actions/Action.js";
import { DropTableAction } from "../actions/DropTableAction.js";
import type { DropTableStatement } from "../statements/index.js";
import { normalizeIdentifier } from "../utils/normalizeIdentifier.js";
import type { SemanticAnalyzer } from "./SemanticAnalyzer.js";

export function bindDropTable(
  semantic: SemanticAnalyzer,
  stmt: DropTableStatement,
): Action[] {
  const stmtActions: Action[] = [];

  const ctx = semantic.ctx;

  const dbName = ctx.requireDatabase().name;

  const tableNames = new Set<string>();

  for (const operation of stmt.operations) {
    const tableName = operation.tableName;
    const normalizedTableName = normalizeIdentifier(tableName);

    if (tableNames.has(normalizedTableName)) {
      throw new Error(`Duplicate talbe name listed ${tableName}`);
    }
    tableNames.add(normalizedTableName);

    const table = ctx.requireTable(tableName);

    stmtActions.push(new DropTableAction(dbName, table.id));
  }

  return stmtActions;
}
