import type { InnerJoinStatement } from "./InnerJoinStatement.js";
import type { LeftJoinStatement } from "./LeftJoinStatement.js";
import type { FullJoinStatement } from "./FullJoinStatement.js";
import type { RightJoinStatement } from "./RightJoinStatement.js";
import type { PredicateNode } from "../../../ast/predicate/PredicateNode.js";
import type { TabularExpressionReferencer } from "../TabularExpressionReferencer.js";
import type { StatementBuilder } from "../../Statement.js";
import type { TabularExpressionProjection } from "../../../ast/tabular/TabularExpressionNode.js";
import { JoinNode } from "../../../ast/tabular/JoinNode.js";

export type JoinStatement =
  | InnerJoinStatement
  | LeftJoinStatement
  | RightJoinStatement
  | FullJoinStatement;

export abstract class JoinBuilder implements StatementBuilder {
  protected predicate?: PredicateNode;

  constructor(
    protected kind:
      | "innerJoin"
      | "leftJoin"
      | "rightJoin"
      | "fullJoin",
    protected left: TabularExpressionProjection,
    protected right: TabularExpressionProjection,
    protected outerQueryBuilder: TabularExpressionReferencer,
  ) {}

  on(predicate: PredicateNode): TabularExpressionReferencer {
    if (this.predicate !== undefined) {
      throw new Error(`JOIN already has a predicate`);
    }

    this.predicate = predicate;

    return this.outerQueryBuilder.withSource(this.createNode());
  }

  protected requirePredicate(): PredicateNode {
    if (!this.predicate) {
      throw new Error(`'ON' predicate required for ${this.kind}`);
    }

    return this.predicate;
  }

  createNode(): JoinNode {
    return new JoinNode(
      this.kind,
      this.left,
      this.right,
      this.requirePredicate(),
    );
  }

  getNextCalls() {
    return this.predicate
      ? { required: [], optional: [] }
      : { required: ["on"], optional: [] };
  }

  abstract createStatement(): JoinStatement;
}