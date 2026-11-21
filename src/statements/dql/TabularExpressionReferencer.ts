import { JoinNode } from "../../ast/tabular/JoinNode.js";
import { QueryReferenceNode } from "../../ast/tabular/QueryReferenceNode.js";
import {
  TableReferenceNode,
  type TableReferenceProjection,
} from "../../ast/tabular/TableReferenceNode.js";
import {
  TabularExpressionNode,
  type TabularExpressionProjection,
} from "../../ast/tabular/TabularExpressionNode.js";
import type { Statement, StatementBuilder } from "../Statement.js";
import { JoinBuilder } from "./JoinBuilder.js";
import type { QueryStatement } from "./QueryStatement.js";

export type TabularExpressionInput =
  string | QueryStatement | TabularExpressionNode | TabularExpressionProjection;

export abstract class TabularExpressionReferencer implements StatementBuilder {
  protected source?: TabularExpressionProjection;

  from(source: TabularExpressionInput): this {
    if (this.source) {
      throw new Error("Source already provided");
    }

    this.source = asTabularExpressionProjection(source);

    return this;
  }

  innerJoin(right: TabularExpressionInput): JoinBuilder {
    if (!this.source) {
      throw new Error(`No Left Relation Source`);
    }

    return new JoinBuilder(
      "innerJoin",
      this.source,
      asTabularExpressionProjection(right),
      this,
    );
  }

  leftJoin(right: TabularExpressionInput): JoinBuilder {
    if (!this.source) {
      throw new Error(`No Left Relation Source`);
    }

    return new JoinBuilder(
      "leftJoin",
      this.source,
      asTabularExpressionProjection(right),
      this,
    );
  }

  rightJoin(right: TabularExpressionInput): JoinBuilder {
    if (!this.source) {
      throw new Error(`No Left Relation Source`);
    }

    return new JoinBuilder(
      "rightJoin",
      this.source,
      asTabularExpressionProjection(right),
      this,
    );
  }

  fullJoin(right: TabularExpressionInput): JoinBuilder {
    if (!this.source) {
      throw new Error(`No Left Relation Source`);
    }

    return new JoinBuilder(
      "fullJoin",
      this.source,
      asTabularExpressionProjection(right),
      this,
    );
  }

  crossJoin(right: TabularExpressionInput): TabularExpressionReferencer {
    if (!this.source) {
      throw new Error(`No Left Relation Source`);
    }

    return this.withSource(
      new JoinNode(
        "crossJoin",
        this.source,
        asTabularExpressionProjection(right),
      ),
    );
  }

  withSource(source: TabularExpressionNode): this {
    this.source = {
      kind: "tabularProjection",
      source,
    };

    return this;
  }

  as(alias: string): this {
    if (!this.source) {
      throw new Error(`No Source`);
    }

    this.assertSourceNotProjected();

    this.source = {
      kind: "tabularProjection",
      source: this.source.source,
      alias,
    };

    return this;
  }

  assertSourceNotProjected(): void {
    if (!this.source) {
      throw new Error(`No source`);
    }

    if (this.source.alias) {
      throw new Error(`Source already projected.`);
    }
  }

  getNextCalls(): {
    required: string[];
    optional: string[];
  } {
    const required: string[] = [];
    let optional: string[] = [];

    if (this.source && !this.source.alias) {
      optional.push("as");
    }

    optional = optional.concat([
      "innerJoin",
      "leftJoin",
      "rightJoin",
      "fullJoin",
      "crossJoin",
    ]);

    return {
      required,
      optional,
    };
  }

  abstract createStatement(): Statement;
}

function isTabularExpressionProjection(
  value: unknown,
): value is TabularExpressionProjection {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "tabularProjection"
  );
}

export function asTabularExpressionProjection(
  source:
    | string
    | QueryStatement
    | TabularExpressionNode
    | TabularExpressionProjection,
): TabularExpressionProjection {
  if (isTabularExpressionProjection(source)) {
    return source;
  }

  if (typeof source === "string") {
    return {
      kind: "tabularProjection",
      source: new TableReferenceNode(source),
    };
  }

  if (source instanceof TabularExpressionNode) {
    return {
      kind: "tabularProjection",
      source,
    };
  }

  return {
    kind: "tabularProjection",
    source: new QueryReferenceNode(source),
  };
}

export function asTableReferenceProjection(
  source: string | TableReferenceNode | TableReferenceProjection,
): TableReferenceProjection {
  if (typeof source === "string") {
    return {
      kind: "tabularProjection",
      source: new TableReferenceNode(source),
    };
  }

  if (source instanceof TableReferenceNode) {
    return {
      kind: "tabularProjection",
      source,
    };
  }

  return source;
}
