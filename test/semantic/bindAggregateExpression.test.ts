import { describe, it, expect, beforeAll } from "vitest";
import {
  buildTable,
  createColumnTestSpec,
  createScope,
  createScopeFromTable,
} from "../utils/buildSchema.js";
import {
  SQL_DECIMAL,
  SQL_INTEGER,
  SQL_VARCHAR,
} from "../../src/types/SqlType.js";
import {
  and,
  avg,
  cast,
  col,
  count,
  max,
  min,
  not,
  sum,
  val,
} from "../../src/ast/dsl.js";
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
import type { ExpressionNode } from "../../src/ast/expression/ExpressionNode.js";
import type { PredicateNode } from "../../src/ast/predicate/PredicateNode.js";
import {
  isRowIndependentPredicate,
  resolvePredicate,
} from "../../src/semantic/predicate.js";
import type { RelationScope } from "../../src/semantic/relation/RelationScope.js";
import type { Table } from "../../src/relational/Table.js";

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

describe("SemanticAnalyzer::bindAggregateExpression", () => {
  let scope: RelationScope;
  let table: Table;

  beforeAll(() => {
    table = buildTable({ name: "Users" })
      .createColumn(
        createColumnTestSpec({
          name: "Id",
          type: SQL_INTEGER,
          nullable: false,
        }),
      )
      .createColumn(
        createColumnTestSpec({
          name: "Amount",
          type: SQL_DECIMAL,
          nullable: true,
        }),
      );

    scope = createScopeFromTable(table);
  });

  describe("count()", () => {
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

      expect(getNameFromAggregateExpression(resolved)).toBe("count(*)");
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

      const resolved = resolveAggregateExpression(
        count(col("Id")).add(1),
        scope,
      );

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

      const resolved = resolveAggregateExpression(
        count(col("Id")).add(1),
        scope,
      );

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

      const resolved = resolveAggregateExpression(
        count(col("Id")).add(1),
        scope,
      );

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

      expect(() =>
        resolveAggregateExpression(count(col("Id")).add("hello"), scope),
      ).toThrow(/numeric/i);
    });

    it("binds a numeric literal alongside an aggregate", () => {
      const scope = createScope();

      const resolved = resolveAggregateExpression(
        count(col("Id")).add(1),
        scope,
      );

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

      expect(() =>
        resolveAggregateExpression(count(col("Id")).add("hello"), scope),
      ).toThrow(/numeric/i);
    });

    it("binds a numeric literal alongside an aggregate", () => {
      const scope = createScope();
      const resolved = resolveAggregateExpression(
        count(col("Id")).add(1),
        scope,
      );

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
  });

  describe("sum()", () => {
    it("accumulates positive integers", () => {
      const resolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 10] });
      accumulator.accumulate({ index: 1, values: [2, 25] });

      expect(accumulator.result()).toBe(35);
    });

    it("accumulates negative integers", () => {
      const resolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, -10] });
      accumulator.accumulate({ index: 1, values: [2, -5] });
      accumulator.accumulate({ index: 2, values: [3, 3] });

      expect(accumulator.result()).toBe(-12);
    });

    it("accumulates decimal values", () => {
      const resolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 12.5] });
      accumulator.accumulate({ index: 1, values: [2, 7.25] });

      expect(accumulator.result()).toBeCloseTo(19.75);
    });

    it("ignores NULL values when non-NULL values are present", () => {
      const resolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 10] });
      accumulator.accumulate({ index: 1, values: [2, null] });
      accumulator.accumulate({ index: 2, values: [3, 20] });

      expect(accumulator.result()).toBe(30);
    });

    it("returns NULL when all values are NULL", () => {
      const resolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      accumulator.accumulate({ index: 1, values: [2, null] });

      expect(accumulator.result()).toBeNull();
    });

    it("returns NULL on empty input", () => {
      const resolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      expect(accumulator.result()).toBeNull();
    });

    it("rejects unsupported input types during resolution or binding", () => {
      const tableWithName = table.createColumn(
        createColumnTestSpec({
          name: "Name",
          type: SQL_VARCHAR,
          nullable: true,
        }),
      );

      const scope = createScopeFromTable(tableWithName);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(sum(col("Name")), scope),
          scope,
        ),
      ).toThrow(/numeric|type/i);
    });

    it("composes sum() with arithmetic and independent accumulators", () => {
      const sumResolved = resolveAggregateExpression(sum(col("Amount")), scope);
      const countResolved = resolveAggregateExpression(count(col("Id")), scope);
      const scaledResolved = resolveAggregateExpression(
        sum(col("Amount")).multiply(2),
        scope,
      );

      const sumAcc = bindAggregateExpression(
        sumResolved,
        scope,
      ).createAccumulator();
      const countAcc = bindAggregateExpression(
        countResolved,
        scope,
      ).createAccumulator();
      const scaledAcc = bindAggregateExpression(
        scaledResolved,
        scope,
      ).createAccumulator();

      for (const row of [
        { index: 0, values: [1, 10] },
        { index: 1, values: [2, null] },
        { index: 2, values: [3, 5] },
      ]) {
        sumAcc.accumulate(row);
        countAcc.accumulate(row);
        scaledAcc.accumulate(row);
      }

      expect(sumAcc.result()).toBe(15);
      expect(countAcc.result()).toBe(3);
      expect(scaledAcc.result()).toBe(30);
    });

    it("rejects untyped NULL in SUM", () => {
      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(sum(val(null)), scope),
          scope,
        ),
      ).toThrow();
    });

    it("accepts explicitly typed NULL via CAST in SUM and returns null", () => {
      const resolved = resolveAggregateExpression(
        sum(cast(val(null)).as(SQL_INTEGER)),
        scope,
      );
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      accumulator.accumulate({ index: 1, values: [2, null] });

      expect(accumulator.result()).toBeNull();
    });
  });

  describe("min()", () => {
    it("resolves, binds, and computes minimum over numeric inputs", () => {
      const resolved = resolveAggregateExpression(min(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 10] });
      accumulator.accumulate({ index: 1, values: [2, 4] });
      accumulator.accumulate({ index: 2, values: [3, 25] });

      expect(accumulator.result()).toBe(4);
      expect(sqlTypeFromAggregateExpression(resolved)).toEqual(SQL_DECIMAL);
      expect(getAggregateExpressionNullability(resolved)).toBe(true);
      expect(getNameFromAggregateExpression(resolved)).toBeDefined();
    });

    it("ignores NULL values when non-NULL values are present", () => {
      const resolved = resolveAggregateExpression(min(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      accumulator.accumulate({ index: 1, values: [2, 12] });
      accumulator.accumulate({ index: 2, values: [3, 5] });

      expect(accumulator.result()).toBe(5);
    });

    it("returns NULL when all values are NULL or input is empty", () => {
      const allNullResolved = resolveAggregateExpression(
        min(col("Amount")),
        scope,
      );
      const allNullAcc = bindAggregateExpression(
        allNullResolved,
        scope,
      ).createAccumulator();

      allNullAcc.accumulate({ index: 0, values: [1, null] });
      allNullAcc.accumulate({ index: 1, values: [2, null] });
      expect(allNullAcc.result()).toBeNull();

      const emptyResolved = resolveAggregateExpression(
        min(col("Amount")),
        scope,
      );
      const emptyAcc = bindAggregateExpression(
        emptyResolved,
        scope,
      ).createAccumulator();
      expect(emptyAcc.result()).toBeNull();
    });

    it("rejects non-numeric arguments and untyped NULL", () => {
      const tableWithName = table.createColumn(
        createColumnTestSpec({
          name: "Name",
          type: SQL_VARCHAR,
          nullable: true,
        }),
      );
      const customScope = createScopeFromTable(tableWithName);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(min(col("Name")), customScope),
          customScope,
        ),
      ).toThrow(/numeric|type/i);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(min(val(null)), scope),
          scope,
        ),
      ).toThrow();
    });

    it("accepts explicitly typed NULL via CAST in MIN and returns null", () => {
      const resolved = resolveAggregateExpression(
        min(cast(val(null)).as(SQL_INTEGER)),
        scope,
      );
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      expect(accumulator.result()).toBeNull();
    });
  });

  describe("max()", () => {
    it("resolves, binds, and computes maximum over numeric inputs", () => {
      const resolved = resolveAggregateExpression(max(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 10] });
      accumulator.accumulate({ index: 1, values: [2, 25] });
      accumulator.accumulate({ index: 2, values: [3, 4] });

      expect(accumulator.result()).toBe(25);
      expect(sqlTypeFromAggregateExpression(resolved)).toEqual(SQL_DECIMAL);
      expect(getAggregateExpressionNullability(resolved)).toBe(true);
      expect(getNameFromAggregateExpression(resolved)).toBeDefined();
    });

    it("ignores NULL values when non-NULL values are present", () => {
      const resolved = resolveAggregateExpression(max(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      accumulator.accumulate({ index: 1, values: [2, 18] });
      accumulator.accumulate({ index: 2, values: [3, 9] });

      expect(accumulator.result()).toBe(18);
    });

    it("returns NULL when all values are NULL or input is empty", () => {
      const allNullResolved = resolveAggregateExpression(
        max(col("Amount")),
        scope,
      );
      const allNullAcc = bindAggregateExpression(
        allNullResolved,
        scope,
      ).createAccumulator();

      allNullAcc.accumulate({ index: 0, values: [1, null] });
      allNullAcc.accumulate({ index: 1, values: [2, null] });
      expect(allNullAcc.result()).toBeNull();

      const emptyResolved = resolveAggregateExpression(
        max(col("Amount")),
        scope,
      );
      const emptyAcc = bindAggregateExpression(
        emptyResolved,
        scope,
      ).createAccumulator();
      expect(emptyAcc.result()).toBeNull();
    });

    it("rejects non-numeric arguments and untyped NULL", () => {
      const tableWithName = table.createColumn(
        createColumnTestSpec({
          name: "Name",
          type: SQL_VARCHAR,
          nullable: true,
        }),
      );
      const customScope = createScopeFromTable(tableWithName);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(max(col("Name")), customScope),
          customScope,
        ),
      ).toThrow(/numeric|type/i);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(max(val(null)), scope),
          scope,
        ),
      ).toThrow();
    });

    it("accepts explicitly typed NULL via CAST in MAX and returns null", () => {
      const resolved = resolveAggregateExpression(
        max(cast(val(null)).as(SQL_INTEGER)),
        scope,
      );
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      expect(accumulator.result()).toBeNull();
    });
  });

  describe("avg()", () => {
    it("resolves, binds, and computes average over numeric inputs", () => {
      const resolved = resolveAggregateExpression(avg(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 10] });
      accumulator.accumulate({ index: 1, values: [2, 20] });
      accumulator.accumulate({ index: 2, values: [3, 30] });

      expect(accumulator.result()).toBe(20);
      expect(sqlTypeFromAggregateExpression(resolved)).toEqual(SQL_DECIMAL);
      expect(getAggregateExpressionNullability(resolved)).toBe(true);
      expect(getNameFromAggregateExpression(resolved)).toBeDefined();
    });

    it("ignores NULL values when computing average", () => {
      const resolved = resolveAggregateExpression(avg(col("Amount")), scope);
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, 10] });
      accumulator.accumulate({ index: 1, values: [2, null] });
      accumulator.accumulate({ index: 2, values: [3, 20] });

      expect(accumulator.result()).toBe(15);
    });

    it("returns NULL when all values are NULL or input is empty", () => {
      const allNullResolved = resolveAggregateExpression(
        avg(col("Amount")),
        scope,
      );
      const allNullAcc = bindAggregateExpression(
        allNullResolved,
        scope,
      ).createAccumulator();

      allNullAcc.accumulate({ index: 0, values: [1, null] });
      allNullAcc.accumulate({ index: 1, values: [2, null] });
      expect(allNullAcc.result()).toBeNull();

      const emptyResolved = resolveAggregateExpression(
        avg(col("Amount")),
        scope,
      );
      const emptyAcc = bindAggregateExpression(
        emptyResolved,
        scope,
      ).createAccumulator();
      expect(emptyAcc.result()).toBeNull();
    });

    it("rejects non-numeric arguments and untyped NULL", () => {
      const tableWithName = table.createColumn(
        createColumnTestSpec({
          name: "Name",
          type: SQL_VARCHAR,
          nullable: true,
        }),
      );
      const customScope = createScopeFromTable(tableWithName);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(avg(col("Name")), customScope),
          customScope,
        ),
      ).toThrow(/numeric|type/i);

      expect(() =>
        bindAggregateExpression(
          resolveAggregateExpression(avg(val(null)), scope),
          scope,
        ),
      ).toThrow();
    });

    it("accepts explicitly typed NULL via CAST in AVG and returns null", () => {
      const resolved = resolveAggregateExpression(
        avg(cast(val(null)).as(SQL_INTEGER)),
        scope,
      );
      const bound = bindAggregateExpression(resolved, scope);
      const accumulator = bound.createAccumulator();

      accumulator.accumulate({ index: 0, values: [1, null] });
      expect(accumulator.result()).toBeNull();
    });
  });
});
