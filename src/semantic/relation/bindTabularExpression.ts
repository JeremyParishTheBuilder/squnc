import {
  type QueryColumn,
  type QueryPlan,
} from "../../evaluation/plan/QueryPlan.js";
import {
  TableScanNode,
  queryColumnsFromTable,
} from "../../evaluation/plan/TableScanNode.js";
import { bindQuery } from "../query.js";
import type { SemanticAnalyzer } from "../SemanticAnalyzer.js";
import type { BoundRelation } from "./BoundRelation.js";
import {
  relationColumnsFromQueryPlan,
  relationColumnsFromTable,
  type RelationColumn,
} from "./RelationColumn.js";
import { normalizeIdentifier } from "../../utils/normalizeIdentifier.js";
import type {
  TabularExpressionNode,
  TabularExpressionProjection,
} from "../../ast/tabular/TabularExpressionNode.js";
import type { TableReferenceNode } from "../../ast/tabular/TableReferenceNode.js";
import { QueryReferenceNode } from "../../ast/tabular/QueryReferenceNode.js";
import type { JoinNode, JoinType } from "../../ast/tabular/JoinNode.js";
import { bindPredicate, resolvePredicate } from "../predicate.js";
import { RelationScope } from "./RelationScope.js";
import type { PlanNode } from "../../evaluation/plan/PlanNode.js";
import type { Predicate } from "../../evaluation/predicate/Predicate.js";
import type { RowView } from "../../relational/RowView.js";
import { InnerJoinPlanNode } from "../../evaluation/plan/join/InnerJoinPlanNode.js";
import { LeftJoinPlanNode } from "../../evaluation/plan/join/LeftJoinPlanNode.js";
import { RightJoinPlanNode } from "../../evaluation/plan/join/RightJoinPlanNode.js";
import { FullJoinPlanNode } from "../../evaluation/plan/join/FullJoinPlanNode.js";
import { CrossJoinPlanNode } from "../../evaluation/plan/join/CrossJoinPlanNode.js";
import { assertNever } from "../../utils/assertNever.js";
import type { RelationBinding } from "./RelationBinding.js";

export function bindTabularExpression(
  semantic: SemanticAnalyzer,
  source: TabularExpressionProjection,
): BoundRelation {
  switch (source.source.kind) {
    case "table":
      return bindTableReference(semantic, source);

    case "query":
      return bindQueryReference(semantic, source);

    case "join":
      return bindJoin(semantic, source);

    default: {
      throw new Error(`Source unknown: ${source.source} `);
    }
  }
}

function bindTableReference(
  semantic: SemanticAnalyzer,
  source: TabularExpressionProjection,
): BoundRelation {
  const tableNode = source.source;
  assertTableReferenceNode(tableNode);

  const qualifiedTableReference = tableNode.name;
  const separatorIndex = qualifiedTableReference.indexOf(".");

  const dbName =
    separatorIndex === -1
      ? semantic.ctx.requireDatabase().name
      : qualifiedTableReference.slice(0, separatorIndex);

  const tableName =
    separatorIndex === -1
      ? qualifiedTableReference
      : qualifiedTableReference.slice(separatorIndex + 1);

  const table =
    separatorIndex === -1
      ? semantic.ctx.requireTable(tableName)
      : semantic.ctx.requireTable(tableName, dbName);

  return {
    plan: {
      root: new TableScanNode(table),
      columns: queryColumnsFromTable(table),
    },
    relations: [
      {
        databaseName: dbName,
        name: source.alias ?? table.name,
        columns: relationColumnsFromTable(table),
      },
    ],
  };
}

function bindQueryReference(
  semantic: SemanticAnalyzer,
  source: TabularExpressionProjection,
): BoundRelation {
  const queryNode = source.source;
  assertQueryReferenceNode(queryNode);

  const plan = bindQuery(semantic, queryNode.query);

  const columns = relationColumnsFromQueryPlan(plan);

  if (semantic.ctx.rules.dql.denyDuplicateDerivedTableColumnNames) {
    assertNoDuplicateColumnNames(columns);
  }

  return {
    plan,
    relations: [
      {
        name: source.alias,
        columns: columns,
      },
    ],
  };
}

export function bindJoin(
  semantic: SemanticAnalyzer,
  source: TabularExpressionProjection,
): BoundRelation {
  const joinNode = source.source;
  assertJoinNode(joinNode);

  const left = bindTabularExpression(semantic, joinNode.left);
  const right = bindTabularExpression(semantic, joinNode.right);

  const scope = new RelationScope([...left.relations, ...right.relations]);

  const plan: QueryPlan = {
    root: createJoinPlan(joinNode, left, right, scope),
    columns: getJoinOutputColumns(
      joinNode.type,
      left.plan.columns,
      right.plan.columns,
    ),
  };

  const relations = source.alias
    ? [
        {
          name: source.alias,
          columns: relationColumnsFromQueryPlan(plan),
        },
      ]
    : getJoinOutputRelations(joinNode.type, left.relations, right.relations);

  return {
    plan,
    relations,
  };
}

function createJoinPlan(
  node: JoinNode,
  left: BoundRelation,
  right: BoundRelation,
  scope: RelationScope,
): PlanNode {
  switch (node.type) {
    case "innerJoin":
      return new InnerJoinPlanNode(
        left.plan.root,
        right.plan.root,
        bindJoinPredicate(node, scope),
      );

    case "leftJoin":
      return new LeftJoinPlanNode(
        left.plan.root,
        right.plan.root,
        bindJoinPredicate(node, scope),
        right.plan.columns.length,
      );

    case "rightJoin":
      return new RightJoinPlanNode(
        left.plan.root,
        right.plan.root,
        bindJoinPredicate(node, scope),
        left.plan.columns.length,
      );

    case "fullJoin":
      return new FullJoinPlanNode(
        left.plan.root,
        right.plan.root,
        bindJoinPredicate(node, scope),
        left.plan.columns.length,
        right.plan.columns.length,
      );

    case "crossJoin":
      return new CrossJoinPlanNode(left.plan.root, right.plan.root);

    default:
      return assertNever(node.type);
  }
}

function bindJoinPredicate(
  node: JoinNode,
  scope: RelationScope,
): Predicate<RowView> {
  if (node.on === undefined) {
    throw new Error(`Predicate missing for ${node.type}`);
  }

  return bindPredicate(resolvePredicate(node.on, scope), scope);
}

function assertTableReferenceNode(
  source: TabularExpressionNode,
): asserts source is TableReferenceNode {
  if (source.kind !== "table") {
    throw new Error(`Expected table reference, got "${source.kind}".`);
  }
}

function assertQueryReferenceNode(
  source: TabularExpressionNode,
): asserts source is QueryReferenceNode {
  if (source.kind !== "query") {
    throw new Error(`Expected query reference, got "${source.kind}".`);
  }
}

function assertJoinNode(
  source: TabularExpressionNode,
): asserts source is JoinNode {
  if (source.kind !== "join") {
    throw new Error(`Expected join node, got "${source.kind}".`);
  }
}

function assertNoDuplicateColumnNames(columns: RelationColumn[]): void {
  const seen = new Set<string>();

  for (const col of columns) {
    const name = normalizeIdentifier(col.column.name);

    if (seen.has(name)) {
      throw new Error(`Duplicate column name '${col.column.name}'`);
    }

    seen.add(name);
  }
}

function getJoinOutputColumns(
  type: JoinType,
  leftColumns: readonly QueryColumn[],
  rightColumns: readonly QueryColumn[],
): QueryColumn[] {
  switch (type) {
    case "innerJoin":
    case "crossJoin":
      return [...leftColumns, ...rightColumns];

    case "leftJoin":
      return [
        ...leftColumns,
        ...rightColumns.map((column) => ({
          ...column,
          nullable: true,
        })),
      ];

    case "rightJoin":
      return [
        ...leftColumns.map((column) => ({
          ...column,
          nullable: true,
        })),
        ...rightColumns,
      ];

    case "fullJoin":
      return [
        ...leftColumns.map((column) => ({
          ...column,
          nullable: true,
        })),
        ...rightColumns.map((column) => ({
          ...column,
          nullable: true,
        })),
      ];

    default:
      return assertNever(type);
  }
}

function getJoinOutputRelations(
  type: JoinType,
  left: readonly RelationBinding[],
  right: readonly RelationBinding[],
): RelationBinding[] {
  const makeNullable = (
    relations: readonly RelationBinding[],
  ): RelationBinding[] =>
    relations.map((relation) => ({
      ...relation,
      columns: relation.columns.map((column) => ({
        ...column,
        column: {
          ...column.column,
          nullable: true,
        },
      })),
    }));

  switch (type) {
    case "innerJoin":
    case "crossJoin":
      return [...left, ...right];

    case "leftJoin":
      return [...left, ...makeNullable(right)];

    case "rightJoin":
      return [...makeNullable(left), ...right];

    case "fullJoin":
      return [...makeNullable(left), ...makeNullable(right)];
  }
}
