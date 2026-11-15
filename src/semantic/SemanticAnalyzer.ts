import { type ExecutionContext } from "../engine/ExecutionContext.js";
import { type Statement } from "../statements/index.js";

import { type BindResult } from "../engine/BindResult.js";
import { bindCreateDatabase } from "./createDatabase.js";
import { bindCreateTable } from "./createTable.js";
import { bindInsertInto } from "./insertInto.js";
import { bindAlterTable } from "./alterTable.js";
import { bindUpdateSet } from "./updateSet.js";
import { bindDeleteFrom } from "./deleteFrom.js";
import { bindQuery } from "./query.js";
import { bindDropTable } from "./dropTable.js";

export class SemanticAnalyzer {
  constructor(public readonly ctx: ExecutionContext) {}

  public bindStatement(stmt: Statement): BindResult {
    switch (stmt.kind) {
      case "create_database":
        return { kind: "actions", actions: bindCreateDatabase(this, stmt) };

      case "create_table":
        return { kind: "actions", actions: bindCreateTable(this, stmt) };

      case "alter_table":
        return { kind: "actions", actions: bindAlterTable(this, stmt) };

      case "drop_table":
        return { kind: "actions", actions: bindDropTable(this, stmt) };

      case "insert_into":
        return { kind: "actions", actions: bindInsertInto(this, stmt) };

      case "update_set":
        return { kind: "actions", actions: bindUpdateSet(this, stmt) };

      case "delete_from":
        return { kind: "actions", actions: bindDeleteFrom(this, stmt) };

      case "select":
      case "unionAll":
        return { kind: "query", plan: bindQuery(this, stmt) };

      default:
        throw new Error(`Unsupported statement`);
    }
  }
}
