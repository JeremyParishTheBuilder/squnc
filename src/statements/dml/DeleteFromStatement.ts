import { type BaseStatement, type StatementBuilder } from "../Statement.js";
import { type PredicateNode } from "../../ast/predicate/PredicateNode.js";
import type {
  TableReferenceInput,
  TableReferenceProjection,
} from "../../ast/tabular/TableReferenceNode.js";
import { asTableReferenceProjection } from "../dql/TabularExpressionReferencer.js";

export interface DeleteFromStatement extends BaseStatement {
  kind: "delete_from";
  table: TableReferenceProjection;
  where?: PredicateNode;
  returning?: string[];
}

export class DeleteFromBuilder implements StatementBuilder {
  private table: TableReferenceProjection;
  private whereClause?: PredicateNode;
  private returningCols?: string[];

  constructor(table: TableReferenceInput) {
    this.table = asTableReferenceProjection(table);
  }

  as(alias: string): this {
    if (this.table.alias) {
      throw new Error("Target table already has an alias");
    }

    this.table = {
      ...this.table,
      alias,
    };

    return this;
  }

  where(predicate: PredicateNode): this {
    this.whereClause = predicate;

    return this;
  }

  returning(cols: string[]): this {
    this.returningCols = cols;

    return this;
  }

  getNextCalls(): {
    required: string[];
    optional: string[];
  } {
    const required: string[] = [];
    const optional: string[] = [];

    const nextCalls = {
      required,
      optional,
    };

    if (this.returningCols) {
      return nextCalls;
    }
    optional.push("returning");

    if (this.whereClause) {
      return nextCalls;
    }
    optional.push("where");

    if (this.table.alias !== undefined) {
      return nextCalls;
    }
    optional.push("as");

    return nextCalls;
  }

  createStatement(): DeleteFromStatement {
    return {
      kind: "delete_from",
      table: this.table,
      where: this.whereClause,
      returning: this.returningCols,
    };
  }
}
