import type { PredicateNode } from "../../../ast/predicate/PredicateNode.js";
import { type BaseStatement } from "../../Statement.js";
import { JoinBuilder } from "./JoinStatement.js";
import type { TabularExpressionReferencer } from "../TabularExpressionReferencer.js";
import type { TabularExpressionProjection } from "../../../ast/tabular/TabularExpressionNode.js";
import { JoinNode } from "../../../ast/tabular/JoinNode.js";

export interface InnerJoinStatement extends BaseStatement {
  kind: "innerJoin";
  left: TabularExpressionProjection;
  right: TabularExpressionProjection;
  on: PredicateNode;
}

export class InnerJoinBuilder extends JoinBuilder {
  constructor(
    left: TabularExpressionProjection,
    right: TabularExpressionProjection,
    outerQueryBuilder: TabularExpressionReferencer,
  ) {
    super(
      "innerJoin",
      left,
      right,
      outerQueryBuilder,
    );
  }

  createStatement(): InnerJoinStatement {
    throw new Error(`Cannot create Inner Join Statement`);
    // return {
    //   kind: "innerJoin",
    //   left: this.left,
    //   right: this.right,
    //   on: this.requirePredicate(),
    // };
  }
}