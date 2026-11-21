import type { PredicateNode } from "../../../ast/predicate/PredicateNode.js";
import { JoinNode } from "../../../ast/tabular/JoinNode.js";
import type { TabularExpressionProjection } from "../../../ast/tabular/TabularExpressionNode.js";
import type { TabularExpressionReferencer } from "../TabularExpressionReferencer.js";
import { JoinBuilder } from "./JoinStatement.js";

export interface RightJoinStatement {
  kind: "rightJoin";
  left: TabularExpressionProjection;
  right: TabularExpressionProjection;
  on: PredicateNode;
}

export class RightJoinBuilder extends JoinBuilder {
  constructor(
    left: TabularExpressionProjection,
    right: TabularExpressionProjection,
    outerQueryBuilder: TabularExpressionReferencer,
  ) {
    super(
      "rightJoin",
      left,
      right,
      outerQueryBuilder,
    );
  }

  createStatement(): RightJoinStatement {
    return {
      kind: "rightJoin",
      left: this.left,
      right: this.right,
      on: this.requirePredicate(),
    };
  }
}