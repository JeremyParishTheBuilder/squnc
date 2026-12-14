import type {
  AggregateBinaryExpressionNode,
  ResolvedAggregateBinaryExpressionNode,
} from "./AggregateBinaryExpressionNode.js";
import type {
  AvgExpressionNode,
  ResolvedAvgExpressionNode,
} from "./AvgExpressionNode.js";
import type {
  CountExpressionNode,
  ResolvedCountExpressionNode,
} from "./CountExpressionNode.js";
import type {
  MaxExpressionNode,
  ResolvedMaxExpressionNode,
} from "./MaxExpressionNode.js";
import type {
  MinExpressionNode,
  ResolvedMinExpressionNode,
} from "./MinExpressionNode.js";
import type {
  ResolvedSumExpressionNode,
  SumExpressionNode,
} from "./SumExpressionNode.js";

export type ResolvedAggregateExpressionNode =
  | ResolvedCountExpressionNode
  | ResolvedAggregateBinaryExpressionNode
  | ResolvedSumExpressionNode
  | ResolvedMaxExpressionNode
  | ResolvedMinExpressionNode
  | ResolvedAvgExpressionNode;

export type AggregateExpressionNodeUnion =
  | CountExpressionNode
  | AggregateBinaryExpressionNode
  | SumExpressionNode
  | MinExpressionNode
  | MaxExpressionNode
  | AvgExpressionNode;

const aggregateExpressionKinds = [
  "count",
  "aggregate_binary",
  "sum",
  "min",
  "max",
  "avg",
] as const;

type AggregateExpressionKind = (typeof aggregateExpressionKinds)[number];

function isAggregateExpressionKind(
  kind: unknown,
): kind is AggregateExpressionKind {
  return (
    typeof kind === "string" &&
    (aggregateExpressionKinds as readonly string[]).includes(kind)
  );
}

export function isAggregateExpressionNodeUnion(
  value: unknown,
): value is AggregateExpressionNodeUnion {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    isAggregateExpressionKind(value.kind)
  );
}

export function isResolvedAggregateExpressionNode(
  value: unknown,
): value is ResolvedAggregateExpressionNode {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    isAggregateExpressionKind(value.kind)
  );
}

export function isAggregateExpressionNode(
  expr: unknown,
): expr is AggregateExpressionNode {
  return expr instanceof AggregateExpressionNode;
}

export interface AggregateExpressionProjection {
  readonly kind: "aggregate_expression_projection";
  readonly expression: AggregateExpressionNode;
  readonly alias?: string;
}

export abstract class AggregateExpressionNode {
  abstract readonly kind: AggregateExpressionKind;

  as(alias: string): AggregateExpressionProjection {
    return {
      kind: "aggregate_expression_projection",
      expression: this,
      alias,
    };
  }
}
