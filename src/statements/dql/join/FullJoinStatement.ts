import type { PredicateNode } from "../../../ast/predicate/PredicateNode.js";
import type { TabularExpressionProjection } from "../../../ast/tabular/TabularExpressionNode.js";
import type { TabularExpressionReferencer } from "../TabularExpressionReferencer.js";
import { JoinBuilder } from "./JoinStatement.js";

export interface FullJoinStatement {
  kind: "fullJoin";
  left: TabularExpressionProjection;
  right: TabularExpressionProjection;
  on: PredicateNode;
}

export class FullJoinBuilder extends JoinBuilder {
  constructor(
    left: TabularExpressionProjection,
    right: TabularExpressionProjection,
    outerQueryBuilder: TabularExpressionReferencer,
  ) {
    super(
      "fullJoin",
      left,
      right,
      outerQueryBuilder,
    );
  }

  createStatement(): FullJoinStatement {
    return {
      kind: "fullJoin",
      left: this.left,
      right: this.right,
      on: this.requirePredicate(),
    };
  }
}