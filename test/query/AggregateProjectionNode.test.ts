import { describe, it, expect } from "vitest";
import { buildTable, createColumnTestSpec } from "../utils/buildSchema.js";
import { SQL_INTEGER } from "../../src/types/SqlType.js";
import { TableScanNode } from "../../src/evaluation/plan/TableScanNode.js";
import { AggregateProjectionNode } from "../../src/evaluation/plan/AggregateProjectionNode.js";
import {
  CountAccumulator,
  CountExpression,
} from "../../src/evaluation/expression/aggregate/CountExpression.js";
import { ColumnExpression } from "../../src/evaluation/expression/ColumnExpression.js";
import { LiteralExpression } from "../../src/evaluation/expression/LiteralExpression.js";

describe("Query::CountAccumulator", () => {
  it("starts at zero", () => {
    const accumulator = new CountAccumulator();

    expect(accumulator.result()).toBe(0);
  });

  it("increments once for each accumulated row", () => {
    const accumulator = new CountAccumulator();

    accumulator.accumulate({ index: 0, values: [1] });
    accumulator.accumulate({ index: 1, values: [2] });
    accumulator.accumulate({ index: 2, values: [3] });

    expect(accumulator.result()).toBe(3);
  });

  it("returns zero when no rows are accumulated", () => {
    const accumulator = new CountAccumulator();

    expect(accumulator.result()).toBe(0);
  });

  it("counts non-null expression results", () => {
    const accumulator = new CountAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [20] });
    accumulator.accumulate({ index: 2, values: [30] });

    expect(accumulator.result()).toBe(3);
  });

  it("does not count null expression results", () => {
    const accumulator = new CountAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [null] });
    accumulator.accumulate({ index: 2, values: [30] });

    expect(accumulator.result()).toBe(2);
  });

  it("returns zero when all expression results are null", () => {
    const accumulator = new CountAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [null] });
    accumulator.accumulate({ index: 1, values: [null] });

    expect(accumulator.result()).toBe(0);
  });

  it("counts a non-null literal expression for every row", () => {
    const accumulator = new CountAccumulator(new LiteralExpression("hello"));

    accumulator.accumulate({ index: 0, values: [] });
    accumulator.accumulate({ index: 1, values: [] });
    accumulator.accumulate({ index: 2, values: [] });

    expect(accumulator.result()).toBe(3);
  });

  it("does not count a null literal expression", () => {
    const accumulator = new CountAccumulator(new LiteralExpression(null));

    accumulator.accumulate({ index: 0, values: [] });
    accumulator.accumulate({ index: 1, values: [] });

    expect(accumulator.result()).toBe(0);
  });

  it("returns zero for an expression over an empty input", () => {
    const accumulator = new CountAccumulator(new ColumnExpression(0));

    expect(accumulator.result()).toBe(0);
  });
});

describe("Query::AggregateProjectionNode", () => {
  function createTable() {
    return buildTable()
      .createColumn(
        createColumnTestSpec({
          name: "Id",
          type: SQL_INTEGER,
          nullable: false,
        }),
      )
      .addRows([[1], [2], [3]]);
  }

  it("evaluates aggregates over all input rows", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [3],
      },
    ]);
  });

  it("returns one row when the source is empty", () => {
    const table = buildTable().createColumn(
      createColumnTestSpec({
        name: "Id",
        type: SQL_INTEGER,
        nullable: false,
      }),
    );

    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [0],
      },
    ]);
  });

  it("evaluates multiple aggregates over the same input", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(),
      new CountExpression(),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [3, 3],
      },
    ]);
  });

  it("does not mutate source rows", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(),
    ]);

    const _result = [...aggregate.execute()];

    expect([...table.iterateAliveRows()]).toEqual([
      { index: 0, values: [1] },
      { index: 1, values: [2] },
      { index: 2, values: [3] },
    ]);
  });

  it("evaluates deterministically", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(),
    ]);

    const first = [...aggregate.execute()];
    const second = [...aggregate.execute()];

    expect(first).toEqual(second);
  });

  it("returns one empty row when no aggregates are provided", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, []);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [],
      },
    ]);
  });

  it("counts non-null column values", () => {
    const table = buildTable()
      .createColumn(
        createColumnTestSpec({
          name: "Value",
          type: SQL_INTEGER,
          nullable: true,
        }),
      )
      .addRows([[10], [null], [30]]);

    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(new ColumnExpression(0)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [2],
      },
    ]);
  });

  it("returns zero when all column values are null", () => {
    const table = buildTable()
      .createColumn(
        createColumnTestSpec({
          name: "Value",
          type: SQL_INTEGER,
          nullable: true,
        }),
      )
      .addRows([[null], [null]]);

    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(new ColumnExpression(0)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [0],
      },
    ]);
  });

  it("counts a non-null literal expression for every input row", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(new LiteralExpression("hello")),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [3],
      },
    ]);
  });

  it("returns zero when the expression evaluates to null for every row", () => {
    const table = createTable();
    const scan = new TableScanNode(table);

    const aggregate = new AggregateProjectionNode(scan, [
      new CountExpression(new LiteralExpression(null)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [0],
      },
    ]);
  });
});
