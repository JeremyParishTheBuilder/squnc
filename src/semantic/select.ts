import { type PlanNode } from "../evaluation/plan/PlanNode.js";
import { FilterNode } from "../evaluation/plan/FilterNode.js";

import { type SelectStatement } from "../statements/index.js";
import { type SemanticAnalyzer } from "./SemanticAnalyzer.js";
import { bindPredicate, resolvePredicate } from "./predicate.js";
import { type QueryPlan } from "../evaluation/plan/QueryPlan.js";
import {
  isExpressionNodeUnion,
  type ExpressionProjection,
  type ResolvedExpressionNode,
} from "../ast/expression/ExpressionNode.js";
import {
  bindExpression,
  getExpressionNullability,
  getNameFromExpression,
  resolveExpression,
  sqlTypeFromExpression,
} from "./expression.js";
import { IdAllocator } from "../types/IdAllocator.js";
import { normalizeIdentifier } from "../utils/normalizeIdentifier.js";
import { RelationScope } from "./relation/RelationScope.js";
import type { BoundRelation } from "./relation/BoundRelation.js";
import { bindTabularExpression } from "./relation/bindTabularExpression.js";
import type { RowView } from "../relational/RowView.js";
import type { Expression } from "../evaluation/expression/Expression.js";
import {
  ColumnExpressionNode,
  ResolvedColumnExpressionNode,
} from "../ast/expression/ColumnExpressionNode.js";
import { ColumnExpression } from "../evaluation/expression/ColumnExpression.js";
import {
  isAggregateExpressionNodeUnion,
  type AggregateExpressionProjection,
  type ResolvedAggregateExpressionNode,
} from "../ast/expression/aggregate/AggregateExpressionNode.js";
import type { QueryProjectionItem } from "../ast/query/QueryProjection.js";
import { AggregateProjectionNode } from "../evaluation/plan/AggregateProjectionNode.js";
import { isColumnValue, type ColumnValue } from "../types/ColumnValue.js";
import { asExpressionNode } from "../ast/expression/asExpressionNode.js";
import type { AggregateExpression } from "../evaluation/expression/aggregate/AggregateExpression.js";
import { ScalarProjectionNode } from "../evaluation/plan/ScalarProjectionNode.js";
import {
  bindAggregateExpression,
  getAggregateExpressionNullability,
  getNameFromAggregateExpression,
  resolveAggregateExpression,
  sqlTypeFromAggregateExpression,
} from "./aggregateExpression.js";
import type { ExpressionSqlType, SqlType } from "../types/SqlType.js";

export function bindSelect(
  semantic: SemanticAnalyzer,
  stmt: SelectStatement,
): QueryPlan {
  const source = bindTabularExpression(semantic, stmt.source);

  let node: PlanNode = source.plan.root;

  const scope = new RelationScope([...source.relations]);

  if (stmt.where) {
    const predicate = bindPredicate(resolvePredicate(stmt.where, scope), scope);

    node = new FilterNode(predicate, node);
  }

  const defaultColumnName: string = semantic.ctx.rules.default.resultColumnName;
  const defaultColumnNamingToolkit: ColumnNamingToolkit = {
    columnName: defaultColumnName,
    normalizedName: normalizeIdentifier(defaultColumnName),
    counter: new IdAllocator<number>(),
  };

  if (stmt.projection === "*") {
    const boundProjection = bindStarProjection(source);

    return projectScalarExpressionQuery(
      node,
      boundProjection,
      defaultColumnNamingToolkit,
    );
  }

  const normalized = normalizeSelectInputs(stmt.projection);

  const aggregateProjections = normalized
    .filter((x) => x.kind === "aggregate")
    .map((x) => x.projection);

  const scalarProjections = normalized
    .filter((x) => x.kind === "expression")
    .map((x) => x.projection);

  if (aggregateProjections.length > 0 && scalarProjections.length > 0) {
    throw new Error(
      "Cannot mix aggregate and non-aggregate projections without GROUP BY",
    );
  }

  if (aggregateProjections.length > 0) {
    const boundProjection = bindExplicitAggregateProjection(
      aggregateProjections,
      scope,
    );

    return projectAggregateExpressionQuery(
      node,
      boundProjection,
      defaultColumnNamingToolkit,
    );
  }

  const boundProjection = bindExplicitProjection(scalarProjections, scope);

  return projectScalarExpressionQuery(
    node,
    boundProjection,
    defaultColumnNamingToolkit,
  );
}

type ColumnNamingToolkit = {
  columnName: string;
  normalizedName: string;
  counter: IdAllocator<number>;
};

function allocateDefaultColumnName(
  toolkit: ColumnNamingToolkit,
): ColumnNamingToolkit {
  const [id, counter] = toolkit.counter.allocate();

  return {
    columnName: `${toolkit.columnName}${id}`,
    normalizedName: `${toolkit.normalizedName}${id}`,
    counter,
  };
}

function allocateColumnName(
  name: string | undefined,
  toolkit: ColumnNamingToolkit,
): string {
  let resultColumnName: string;
  let normalizedName: string;

  if (!name) {
    const defaultColumn = allocateDefaultColumnName(toolkit);
    resultColumnName = defaultColumn.columnName;
    toolkit.counter = defaultColumn.counter;
  } else {
    resultColumnName = name;
    normalizedName = normalizeIdentifier(name);

    if (normalizedName.startsWith(toolkit.normalizedName)) {
      throw new Error(
        `Column name "${resultColumnName}" uses the reserved default column name prefix`,
      );
    }
  }

  return resultColumnName;
}

function isExpressionProjection(value: unknown): value is ExpressionProjection {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "expression_projection"
  );
}

function isAggregateExpressionProjection(
  value: unknown,
): value is AggregateExpressionProjection {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "aggregate_expression_projection"
  );
}

export type NormalizedQueryProjection =
  | {
      kind: "expression";
      projection: ExpressionProjection;
    }
  | {
      kind: "aggregate";
      projection: AggregateExpressionProjection;
    };

function normalizeSelectInputs(
  inputs: QueryProjectionItem[],
): NormalizedQueryProjection[] {
  return inputs.map((item) => {
    // Aggregate projection with an alias.
    if (isAggregateExpressionProjection(item)) {
      return {
        kind: "aggregate",
        projection: item,
      };
    }

    // Scalar projection with an alias.
    if (isExpressionProjection(item)) {
      return {
        kind: "expression",
        projection: item,
      };
    }

    // Aggregate expression without an alias.
    if (isAggregateExpressionNodeUnion(item)) {
      return {
        kind: "aggregate",
        projection: {
          kind: "aggregate_expression_projection",
          expression: item,
        },
      };
    }

    // Scalar expression without an alias.
    if (isExpressionNodeUnion(item)) {
      return {
        kind: "expression",
        projection: {
          kind: "expression_projection",
          expression: item,
        },
      };
    }

    // Direct literal value.
    if (isColumnValue(item)) {
      return {
        kind: "expression",
        projection: {
          kind: "expression_projection",
          expression: asExpressionNode(item),
        },
      };
    }

    throw new Error("Unsupported query projection");
  });
}

function getColumnName(
  item: ExpressionProjection,
  resolved: ResolvedExpressionNode,
): string | undefined {
  if (item.alias) {
    return item.alias;
  }

  return getNameFromExpression(resolved);
}

function getAggregateColumnName(
  item: AggregateExpressionProjection,
  resolved: ResolvedAggregateExpressionNode,
): string | undefined {
  if (item.alias) {
    return item.alias;
  }

  return getNameFromAggregateExpression(resolved);
}

type BoundScalarProjection = {
  node: ExpressionProjection;
  resolved: ResolvedExpressionNode;
  bound: Expression<RowView, ColumnValue>;
};

type BoundAggregateProjection = {
  node: AggregateExpressionProjection;
  resolved: ResolvedAggregateExpressionNode;
  bound: AggregateExpression;
};

function bindStarProjection(source: BoundRelation): BoundScalarProjection[] {
  return source.plan.columns.map((column, position) => {
    const node: ExpressionProjection = {
      kind: "expression_projection",
      expression: new ColumnExpressionNode(column.name),
    };

    const resolved = new ResolvedColumnExpressionNode({
      column: {
        column,
      },
    });

    const bound = new ColumnExpression(position);

    return {
      node,
      resolved,
      bound,
    };
  });
}

function bindExplicitProjection(
  projection: ExpressionProjection[],
  scope: RelationScope,
): BoundScalarProjection[] {
  return projection.map((node) => {
    const resolved = resolveExpression(node.expression, scope);

    const bound = bindExpression(resolved, scope);

    return {
      node,
      resolved,
      bound,
    };
  });
}

function bindExplicitAggregateProjection(
  projection: AggregateExpressionProjection[],
  scope: RelationScope,
): BoundAggregateProjection[] {
  return projection.map((node) => {
    const resolved = resolveAggregateExpression(node.expression, scope);

    const bound = bindAggregateExpression(resolved, scope);

    return {
      node,
      resolved,
      bound,
    };
  });
}

function projectScalarExpressionQuery(
  input: PlanNode,
  boundProjection: BoundScalarProjection[],
  naming: ColumnNamingToolkit,
): QueryPlan {
  const root = new ScalarProjectionNode(
    boundProjection.map((x) => x.bound),
    input,
  );

  const columns = boundProjection.map((x) => ({
    name: allocateColumnName(getColumnName(x.node, x.resolved), naming),
    type: requireConcreteSqlType(sqlTypeFromExpression(x.resolved)),
    nullable: getExpressionNullability(x.resolved),
  }));

  return {
    root,
    columns,
  };
}

export function requireConcreteSqlType(type: ExpressionSqlType): SqlType {
  if (type.kind === "null") {
    throw new Error(
      "Cannot infer SQL type from NULL. Use CAST to specify a type.",
    );
  }

  return type;
}

function projectAggregateExpressionQuery(
  input: PlanNode,
  boundProjection: BoundAggregateProjection[],
  naming: ColumnNamingToolkit,
): QueryPlan {
  const root = new AggregateProjectionNode(
    input,
    boundProjection.map((x) => x.bound),
  );

  const columns = boundProjection.map((x) => ({
    name: allocateColumnName(
      getAggregateColumnName(x.node, x.resolved),
      naming,
    ),
    type: requireConcreteSqlType(sqlTypeFromAggregateExpression(x.resolved)),
    nullable: getAggregateExpressionNullability(x.resolved),
  }));

  return {
    root,
    columns,
  };
}
