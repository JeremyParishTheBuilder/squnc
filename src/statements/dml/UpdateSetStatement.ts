import { type BaseStatement } from "../Statement.js";
import { type PredicateNode } from "../../ast/predicate/PredicateNode.js";
import type { UpdateInput } from "../../types/UpdateInput.js";
import { DefaultValueNode } from "../../ast/DefaultValueNode.js";
import { toExpressionNode } from "../../semantic/toExpressionNode.js";
import type { ExpressionNode } from "../../ast/expression/ExpressionNode.js";
import {
  type TableReferenceInput,
  type TableReferenceProjection,
} from "../../ast/tabular/TableReferenceNode.js";
import type { TabularExpressionProjection } from "../../ast/tabular/TabularExpressionNode.js";
import {
  asTableReferenceProjection,
  asTabularExpressionProjection,
  TabularExpressionReferencer,
  type TabularExpressionInput,
} from "../dql/TabularExpressionReferencer.js";

export interface UpdateSetStatement extends BaseStatement {
  kind: "update_set";
  table: TableReferenceProjection;
  values: Record<string, ExpressionNode | DefaultValueNode>;
  source?: TabularExpressionProjection;
  where?: PredicateNode;
  returning?: string[];
}

export class UpdateSetBuilder extends TabularExpressionReferencer {
  private table: TableReferenceProjection;
  private values?: Record<string, ExpressionNode | DefaultValueNode>;
  private whereClause?: PredicateNode;
  private returningCols?: string[];

  constructor(table: TableReferenceInput) {
    super();
    this.table = asTableReferenceProjection(table);
  }

  as(alias: string): this {
    if (this.source) {
      return super.as(alias);
    }

    if (this.table.alias) {
      throw new Error("Target table already has an alias");
    }

    this.table = {
      ...this.table,
      alias,
    };

    return this;
  }

  set(data: Record<string, UpdateInput>): this {
    const normalized: Record<string, ExpressionNode | DefaultValueNode> = {};

    for (const key in data) {
      normalized[key] = toExpressionNode(data[key]);
    }

    this.values = normalized;

    return this;
  }

  from(source: TabularExpressionInput): this {
    if (!this.values) {
      throw new Error(`Cannot call FROM <source> before SET <values>`);
    }

    this.source = asTabularExpressionProjection(source);

    return this;
  }

  where(predicate: PredicateNode): this {
    this.whereClause = predicate;

    return this;
  }

  returning(cols: string[]): this {
    if (!this.values) {
      throw new Error(`Cannot call returning() before values()`);
    }

    this.returningCols = cols;

    return this;
  }

  getNextCalls(): {
    required: string[];
    optional: string[];
  } {
    const calls = super.getNextCalls();

    const optional = calls.optional;

    if (this.returningCols) {
      return calls;
    }
    optional.push("returning");

    if (this.whereClause) {
      return calls;
    }
    optional.push("where");

    if (this.source) {
      return calls;
    }
    optional.push("from");

    if (this.values) {
      return calls;
    }
    optional.push("set");

    if (this.table.alias !== undefined) {
      return calls;
    }
    optional.push("as");

    return calls;
  }

  createStatement(): UpdateSetStatement {
    if (!this.values) {
      throw new Error("Missing required call: set()");
    }

    return {
      kind: "update_set",
      table: this.table,
      values: this.values,
      source: this.source,
      where: this.whereClause,
      returning: this.returningCols,
    };
  }
}
