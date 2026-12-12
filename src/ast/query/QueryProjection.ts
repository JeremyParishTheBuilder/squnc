import type { ColumnValue } from "../../types/ColumnValue.js";
import type {
  AggregateExpressionNode,
  AggregateExpressionProjection,
} from "../expression/aggregate/AggregateExpressionNode.js";
import type {
  ExpressionNode,
  ExpressionProjection,
} from "../expression/ExpressionNode.js";

export type QueryProjectionItem =
  | ColumnValue
  | ExpressionNode
  | ExpressionProjection
  | AggregateExpressionNode
  | AggregateExpressionProjection;

export type QueryProjection = "*" | QueryProjectionItem[];
