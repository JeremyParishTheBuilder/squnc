import { describe, it, expect } from "vitest";
import { buildTable, createColumnTestSpec } from "../utils/buildSchema.js";
import { SQL_INTEGER } from "../../src/types/SqlType.js";
import { RelationScope } from "../../src/semantic/relation/RelationScope.js";
import { relationBindingFromTable } from "../../src/semantic/relation/RelationBinding.js";
import { and, cast, col, count, not, val } from "../../src/ast/dsl.js";
import {
  bindAggregateExpression,
  getAggregateExpressionNullability,
  getNameFromAggregateExpression,
  resolveAggregateExpression,
  sqlTypeFromAggregateExpression,
} from "../../src/semantic/aggregateExpression.js";
import {
  isRowIndependentExpression,
  isRowIndependentSqlFunction,
  resolveExpression,
} from "../../src/semantic/expression.js";
import type { SqlFunctionKind } from "../../src/evaluation/expression/SqlFunctionExpression.js";
import { createScopeFromTable } from "../utils/engineHelpers.js";
import type { ExpressionNode } from "../../src/ast/expression/ExpressionNode.js";
import type { PredicateNode } from "../../src/ast/predicate/PredicateNode.js";
import {
  isRowIndependentPredicate,
  resolvePredicate,
} from "../../src/semantic/predicate.js";

describe("SemanticAnalyzer::bindAggregateExpression", () => {
  function createScope() {
    const table = buildTable({ name: "Users" }).createColumn(
      createColumnTestSpec({
        name: "Id",
        type: SQL_INTEGER,
        nullable: false,
      }),
    );

    return new RelationScope([relationBindingFromTable(table)]);
  }

  it("resolves COUNT(*)", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("*"), scope);

    expect(resolved).toEqual({
      kind: "count",
      expr: "*",
    });
  });

  it("binds a resolved COUNT(*) expression", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("*"), scope);

    const bound = bindAggregateExpression(resolved, scope);

    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [1] });
    accumulator.accumulate({ index: 1, values: [2] });

    expect(accumulator.result()).toBe(2);
  });

  it("returns zero for an aggregate over no rows", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("*"), scope);

    const bound = bindAggregateExpression(resolved, scope);

    const accumulator = bound.createAccumulator();

    expect(accumulator.result()).toBe(0);
  });

  it("resolves the default name for COUNT(*)", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("*"), scope);

    expect(getNameFromAggregateExpression(resolved)).toBe("count");
  });

  it("resolves the SQL type for COUNT(*)", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("*"), scope);

    expect(sqlTypeFromAggregateExpression(resolved)).toBe(SQL_INTEGER);
  });

  it("resolves COUNT(*) as non-nullable", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("*"), scope);

    expect(getAggregateExpressionNullability(resolved)).toBe(false);
  });

  it("resolves a column expression inside COUNT", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(col("Id")), scope);

    expect(resolved).toMatchObject({
      kind: "count",
      expr: {
        kind: "column",
      },
    });
  });

  it("binds a column expression inside COUNT", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(col("Id")), scope);

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(2);
  });

  it("resolves a raw literal inside COUNT", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("hello"), scope);

    expect(resolved).toMatchObject({
      kind: "count",
      expr: {
        kind: "literal",
        value: "hello",
      },
    });
  });

  it("binds a raw literal inside COUNT", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count("hello"), scope);

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [] });
    accumulator.accumulate({ index: 1, values: [] });

    expect(accumulator.result()).toBe(2);
  });

  it("resolves a null literal inside COUNT", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(null), scope);

    expect(resolved).toMatchObject({
      kind: "count",
      expr: {
        kind: "literal",
        value: null,
      },
    });
  });

  it("rejects an unknown column inside COUNT", () => {
    const scope = createScope();

    expect(() =>
      resolveAggregateExpression(count(col("Missing")), scope),
    ).toThrow(/column/i);
  });

  it("resolves an aggregate binary expression with an aggregate on the left", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(col("Id")).add(1), scope);

    expect(resolved).toMatchObject({
      kind: "aggregate_binary",
      left: {
        kind: "count",
        expr: {
          kind: "column",
        },
      },
      operator: "add",
      right: {
        kind: "literal",
        value: 1,
      },
    });
  });

  it("resolves an aggregate binary expression with an aggregate on the right", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      val(1).add(count(col("Id"))),
      scope,
    );

    expect(resolved).toMatchObject({
      kind: "aggregate_binary",
      left: {
        kind: "literal",
        value: 1,
      },
      operator: "add",
      right: {
        kind: "count",
        expr: {
          kind: "column",
        },
      },
    });
  });

  it("binds an aggregate binary expression", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(col("Id")).add(1), scope);

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds an aggregate binary expression with the aggregate on the right", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      val(1).add(count(col("Id"))),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a numeric literal alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(col("Id")).add(1), scope);

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a casted numeric expression alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add(cast("1").as(SQL_INTEGER)),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a row-independent binary expression alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add(val(1).multiply(2)),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(4);
  });

  it("allows a null scalar operand alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add(null),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBeNull();
  });

  it("rejects a row-dependent scalar operand alongside an aggregate", () => {
    const scope = createScope();

    expect(() =>
      resolveAggregateExpression(count(col("Id")).add(col("Id")), scope),
    ).toThrow(/row-independent/i);
  });

  it("rejects a nonnumeric scalar expression alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add("hello"),
      scope,
    );

    expect(() => bindAggregateExpression(resolved, scope)).toThrow(/numeric/i);
  });

  it("binds a numeric literal alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(count(col("Id")).add(1), scope);

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a casted numeric expression alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add(cast("1").as(SQL_INTEGER)),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a row-independent binary expression alongside an aggregate", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add(val(1).multiply(2)),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(4);
  });

  it("rejects a nonnumeric scalar operand", () => {
    const scope = createScope();

    const resolved = resolveAggregateExpression(
      count(col("Id")).add("hello"),
      scope,
    );

    expect(() => bindAggregateExpression(resolved, scope)).toThrow(/numeric/i);
  });

  it("binds a numeric literal alongside an aggregate", () => {
    const scope = createScope();
    const resolved = resolveAggregateExpression(count(col("Id")).add(1), scope);

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a casted numeric expression alongside an aggregate", () => {
    const scope = createScope();
    const resolved = resolveAggregateExpression(
      count(col("Id")).add(cast("1").as(SQL_INTEGER)),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(3);
  });

  it("binds a row-independent binary expression alongside an aggregate", () => {
    const scope = createScope();
    const resolved = resolveAggregateExpression(
      count(col("Id")).add(val(1).multiply(2)),
      scope,
    );

    const bound = bindAggregateExpression(resolved, scope);
    const accumulator = bound.createAccumulator();

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });

    expect(accumulator.result()).toBe(4);
  });

  it("rejects a row-dependent scalar operand", () => {
    const scope = createScope();

    expect(() =>
      resolveAggregateExpression(count(col("Id")).add(col("Id")), scope),
    ).toThrow(/row-independent/i);
  });

  it("rejects a nonnumeric scalar operand", () => {
    const scope = createScope();
    const resolved = resolveAggregateExpression(
      count(col("Id")).add("hello"),
      scope,
    );

    expect(() => bindAggregateExpression(resolved, scope)).toThrow(/numeric/i);
  });
});

describe("isRowIndependentSqlFunction", () => {
  it("returns true for NOW", () => {
    expect(isRowIndependentSqlFunction("now")).toBe(true);
  });

  it("returns true for GETDATE", () => {
    expect(isRowIndependentSqlFunction("getdate")).toBe(true);
  });

  it("throws for an unsupported SQL function", () => {
    expect(() =>
      isRowIndependentSqlFunction("unsupported" as SqlFunctionKind),
    ).toThrow(/Unsupported SQL function/i);
  });
});

describe("isRowIndependentExpression", () => {
  const table = buildTable({ name: "Users" }).createColumn(
    createColumnTestSpec({
      name: "Id",
      type: SQL_INTEGER,
      nullable: false,
    }),
  );

  const scope = createScopeFromTable(table);

  function check(expression: ExpressionNode) {
    return isRowIndependentExpression(resolveExpression(expression, scope));
  }

  it("recognizes literal expressions as row-independent", () => {
    expect(check(val(1))).toBe(true);
  });

  it("recognizes literal binary expressions as row-independent", () => {
    expect(check(val(1).add(2))).toBe(true);
  });

  it("recognizes cast expressions as row-independent", () => {
    expect(check(cast("1").as(SQL_INTEGER))).toBe(true);
  });

  it("recognizes column expressions as row-dependent", () => {
    expect(check(col("Id"))).toBe(false);
  });

  it("recognizes binary expressions containing columns as row-dependent", () => {
    expect(check(col("Id").add(1))).toBe(false);
  });
});

describe("isRowIndependentPredicate", () => {
  const table = buildTable({ name: "Users" }).createColumn(
    createColumnTestSpec({
      name: "Id",
      type: SQL_INTEGER,
      nullable: false,
    }),
  );

  const scope = createScopeFromTable(table);

  function check(predicate: PredicateNode) {
    return isRowIndependentPredicate(resolvePredicate(predicate, scope));
  }

  it("recognizes literal comparisons as row-independent", () => {
    expect(check(val(1).eq(1))).toBe(true);
  });

  it("recognizes column comparisons as row-dependent", () => {
    expect(check(col("Id").eq(1))).toBe(false);
  });

  it("recognizes AND predicates containing only independent predicates", () => {
    expect(check(and(val(1).eq(1), val(2).eq(2)))).toBe(true);
  });

  it("recognizes AND predicates containing a dependent predicate", () => {
    expect(check(and(col("Id").eq(1), val(2).eq(2)))).toBe(false);
  });

  it("recognizes NOT predicates as row-independent when their inner predicate is", () => {
    expect(check(not(val(1).eq(1)))).toBe(true);
  });
});
