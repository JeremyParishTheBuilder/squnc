import type { ColumnValue } from "../../../types/ColumnValue.js";
import type {
  ExpressionNode,
  ResolvedExpressionNode,
} from "../ExpressionNode.js";
import { AggregateBinaryExpressionMixin } from "./AggregateBinaryExpressionMixin.js";
import { AggregateExpressionNode } from "./AggregateExpressionNode.js";

// export class CountExpressionNode extends AggregateExpressionNode {
//   readonly kind = "count" as const;

//   constructor(readonly expr: "*" | ExpressionNode | ColumnValue) {
//     super();
//   }
// }

export class CountExpressionNode extends AggregateBinaryExpressionMixin(
  AggregateExpressionNode,
) {
  readonly kind = "count" as const;

  constructor(readonly expr: "*" | ExpressionNode | ColumnValue) {
    super();
  }
}

export class ResolvedCountExpressionNode {
  readonly kind = "count" as const;

  constructor(readonly expr: "*" | ResolvedExpressionNode) {}
}
