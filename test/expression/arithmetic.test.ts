import { describe, it, expect } from "vitest";
import { LiteralExpressionNode } from "../../src/ast/expression/LiteralExpressionNode.ts";
import {
  bindExpression,
  resolveExpression,
} from "../../src/semantic/expression.ts";
import { BinaryExpression } from "../../src/evaluation/expression/BinaryExpression.ts";
import { LiteralExpression } from "../../src/evaluation/expression/LiteralExpression.ts";
import { buildTable, createScopeFromTable } from "../utils/buildSchema.ts";
import type { RowView } from "../../src/relational/RowView.ts";
import { BinaryAggregateAccumulator } from "../../src/evaluation/expression/aggregate/AggregateBinaryExpression.ts";

describe("Expression::arithmetic", () => {
  it("evaluates binary arithmetic", () => {
    const expr = new BinaryExpression(
      new LiteralExpression(10),
      "add",
      new LiteralExpression(5),
    );

    expect(expr.evaluate(undefined)).toBe(15);
  });

  it("supports arithmetic operations on literal expressions", () => {
    const expr = new LiteralExpressionNode(10).add(5).multiply(2);

    expect(expr.kind).toBe("binary");

    const table = buildTable();

    const scope = createScopeFromTable(table);

    const resolved = resolveExpression(expr, scope);
    const bound = bindExpression(resolved, scope);

    const rowView: RowView = { index: 0, values: [] };

    expect(bound.evaluate(rowView)).toBe(30);
  });

  it("throws when addition overflows to Infinity", () => {
    const expr = new BinaryExpression(
      new LiteralExpression(Number.MAX_VALUE),
      "add",
      new LiteralExpression(Number.MAX_VALUE),
    );

    expect(() => expr.evaluate({ index: 0, values: [] })).toThrow(/finite/i);
  });

  it("throws when multiplication overflows to Infinity", () => {
    const expr = new BinaryExpression(
      new LiteralExpression(Number.MAX_VALUE),
      "multiply",
      new LiteralExpression(2),
    );

    expect(() => expr.evaluate({ index: 0, values: [] })).toThrow(/finite/i);
  });

  it("throws on division by zero and non-finite modulo", () => {
    const divByZero = new BinaryExpression(
      new LiteralExpression(10),
      "divide",
      new LiteralExpression(0),
    );
    const modByZero = new BinaryExpression(
      new LiteralExpression(10),
      "mod",
      new LiteralExpression(0),
    );

    expect(() => divByZero.evaluate({ index: 0, values: [] })).toThrow(
      /finite/i,
    );
    expect(() => modByZero.evaluate({ index: 0, values: [] })).toThrow(
      /finite/i,
    );
  });

  it("throws on NaN operands across arithmetic operators", () => {
    for (const op of [
      "add",
      "subtract",
      "multiply",
      "divide",
      "mod",
    ] as const) {
      const expr = new BinaryExpression(
        new LiteralExpression(Number.NaN),
        op,
        new LiteralExpression(1),
      );

      expect(() => expr.evaluate({ index: 0, values: [] })).toThrow(/finite/i);
    }
  });

  it("preserves standard floating-point behavior for normal decimals", () => {
    const expr = new BinaryExpression(
      new LiteralExpression(0.1),
      "add",
      new LiteralExpression(0.2),
    );

    expect(expr.evaluate({ index: 0, values: [] })).toBe(0.30000000000000004);
  });
});

describe("BinaryAggregateAccumulator numeric guards", () => {
  it("throws when aggregate addition overflows to Infinity", () => {
    const accumulator = new BinaryAggregateAccumulator(
      {
        kind: "scalar",
        value: Number.MAX_VALUE,
      },
      "add",
      {
        kind: "scalar",
        value: Number.MAX_VALUE,
      },
    );

    accumulator.accumulate({ index: 0, values: [] });

    expect(() => accumulator.result()).toThrow(/finite/i);
  });

  it("throws on division by zero in aggregate arithmetic", () => {
    const accumulator = new BinaryAggregateAccumulator(
      {
        kind: "scalar",
        value: 10,
      },
      "divide",
      {
        kind: "scalar",
        value: 0,
      },
    );

    accumulator.accumulate({ index: 0, values: [] });

    expect(() => accumulator.result()).toThrow(/finite/i);
  });

  it("throws when an aggregate operand evaluates to NaN", () => {
    const accumulator = new BinaryAggregateAccumulator(
      {
        kind: "scalar",
        value: Number.NaN,
      },
      "multiply",
      {
        kind: "scalar",
        value: 2,
      },
    );

    accumulator.accumulate({ index: 0, values: [] });

    expect(() => accumulator.result()).toThrow(/finite/i);
  });

  it("preserves standard floating-point behavior for normal decimal aggregate arithmetic", () => {
    const accumulator = new BinaryAggregateAccumulator(
      {
        kind: "scalar",
        value: 0.1,
      },
      "add",
      {
        kind: "scalar",
        value: 0.2,
      },
    );

    accumulator.accumulate({ index: 0, values: [] });

    expect(accumulator.result()).toBe(0.30000000000000004);
  });
});
