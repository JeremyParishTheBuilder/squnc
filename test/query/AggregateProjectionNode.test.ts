import { describe, it, expect } from "vitest";
import { buildTable, createColumnTestSpec } from "../utils/buildSchema.js";
import { SQL_INTEGER } from "../../src/types/SqlType.js";
import { TableScanNode } from "../../src/evaluation/plan/TableScanNode.js";
import { AggregateProjectionNode } from "../../src/evaluation/plan/AggregateProjectionNode.js";
import { CountExpression } from "../../src/evaluation/expression/aggregate/CountExpression.js";
import { ColumnExpression } from "../../src/evaluation/expression/ColumnExpression.js";
import { LiteralExpression } from "../../src/evaluation/expression/LiteralExpression.js";
import { SumExpression } from "../../src/evaluation/expression/aggregate/SumExpression.js";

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

  it("sums non-null column values", () => {
    const table = buildTable()
      .createColumn(
        createColumnTestSpec({
          name: "Value",
          type: SQL_INTEGER,
          nullable: true,
        }),
      )
      .addRows([[10], [null], [20]]);

    const scan = new TableScanNode(table);
    const aggregate = new AggregateProjectionNode(scan, [
      new SumExpression(new ColumnExpression(0)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [30],
      },
    ]);
  });

  it("returns null when all column values are null", () => {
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
      new SumExpression(new ColumnExpression(0)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [null],
      },
    ]);
  });

  it("returns null when input is empty", () => {
    const table = buildTable().createColumn(
      createColumnTestSpec({
        name: "Value",
        type: SQL_INTEGER,
        nullable: false,
      }),
    );

    const scan = new TableScanNode(table);
    const aggregate = new AggregateProjectionNode(scan, [
      new SumExpression(new ColumnExpression(0)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [null],
      },
    ]);
  });

  it("evaluates multiple sum and count aggregates independently", () => {
    const table = buildTable()
      .createColumn(
        createColumnTestSpec({
          name: "A",
          type: SQL_INTEGER,
          nullable: true,
        }),
      )
      .createColumn(
        createColumnTestSpec({
          name: "B",
          type: SQL_INTEGER,
          nullable: true,
        }),
      )
      .addRows([
        [10, 1],
        [null, 2],
        [20, null],
      ]);

    const scan = new TableScanNode(table);
    const aggregate = new AggregateProjectionNode(scan, [
      new SumExpression(new ColumnExpression(0)),
      new SumExpression(new ColumnExpression(1)),
      new CountExpression(new ColumnExpression(0)),
    ]);

    expect([...aggregate.execute()]).toEqual([
      {
        index: 0,
        values: [30, 3, 2],
      },
    ]);
  });
});
