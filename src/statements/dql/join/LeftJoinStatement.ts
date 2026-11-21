import type { PredicateNode } from "../../../ast/predicate/PredicateNode.js";
import { JoinNode } from "../../../ast/tabular/JoinNode.js";
import type { TabularExpressionProjection } from "../../../ast/tabular/TabularExpressionNode.js";
import type { TabularExpressionReferencer } from "../TabularExpressionReferencer.js";
import { JoinBuilder } from "./JoinStatement.js";

export interface LeftJoinStatement {
  kind: "leftJoin";
  left: TabularExpressionProjection;
  right: TabularExpressionProjection;
  on: PredicateNode;
}

export class LeftJoinBuilder extends JoinBuilder {
  constructor(
    left: TabularExpressionProjection,
    right: TabularExpressionProjection,
    outerQueryBuilder: TabularExpressionReferencer,
  ) {
    super(
      "leftJoin",
      left,
      right,
      outerQueryBuilder,
    );
  }

  createStatement(): LeftJoinStatement {
    return {
      kind: "leftJoin",
      left: this.left,
      right: this.right,
      on: this.requirePredicate(),
    };
  }
}