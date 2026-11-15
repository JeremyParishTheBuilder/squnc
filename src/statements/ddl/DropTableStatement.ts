import { type BaseStatement, type StatementBuilder } from "../Statement.js";

export interface DropTableStatement extends BaseStatement {
  kind: "drop_table";
  operations: DropTableOperation[];
}

export interface DropTableOperation {
  op: "drop_table";
  tableName: string;
}

export class DropTableBuilder implements StatementBuilder {
  private operations: DropTableOperation[] = [];

  constructor(nameOrNames: string | string[]) {
    const tableNames = Array.isArray(nameOrNames) ? nameOrNames : [nameOrNames];

    for (const tableName of tableNames) {
      this.withOperation({
        op: "drop_table",
        tableName,
      });
    }

    return this;
  }

  public withOperation(operation: DropTableOperation): this {
    this.operations.push(operation);

    return this;
  }

  getNextCalls() {
    return {
      required: [],
      optional: [],
    };
  }

  createStatement(): DropTableStatement {
    if (this.operations.length < 1) {
      throw new Error(`No operations specified in DROP TABLE statement`);
    }

    return {
      kind: "drop_table",
      operations: [...this.operations],
    };
  }
}
