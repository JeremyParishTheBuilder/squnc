import { describe, expect, it } from "vitest";
import { CountAccumulator } from "../../src/evaluation/expression/aggregate/CountExpression.ts";
import { ColumnExpression } from "../../src/evaluation/expression/ColumnExpression.ts";
import { LiteralExpression } from "../../src/evaluation/expression/LiteralExpression.ts";
import { SumAccumulator } from "../../src/evaluation/expression/aggregate/SumExpression.ts";
import { AvgAccumulator } from "../../src/evaluation/expression/aggregate/AvgExpression";
import { MaxAccumulator } from "../../src/evaluation/expression/aggregate/MaxExpression";
import { MinAccumulator } from "../../src/evaluation/expression/aggregate/MinExpression";

describe("AggregateExpression::CountAccumulator", () => {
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

describe("AggregateExpression::SumAccumulator", () => {
  it("starts at null", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    expect(accumulator.result()).toBeNull();
  });

  it("returns null when no rows are accumulated", () => {
    const accumulator = new SumAccumulator(new LiteralExpression(10));

    expect(accumulator.result()).toBeNull();
  });

  it("accumulates positive and negative integers", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [10] });
    accumulator.accumulate({ index: 1, values: [-4] });
    accumulator.accumulate({ index: 2, values: [6] });

    expect(accumulator.result()).toBe(12);
  });

  it("accumulates decimal values", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [2.5] });
    accumulator.accumulate({ index: 1, values: [1.25] });

    expect(accumulator.result()).toBeCloseTo(3.75);
  });

  it("ignores null values while summing non-null values", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [5] });
    accumulator.accumulate({ index: 1, values: [null] });
    accumulator.accumulate({ index: 2, values: [15] });

    expect(accumulator.result()).toBe(20);
  });

  it("returns null when all expression results are null", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [null] });
    accumulator.accumulate({ index: 1, values: [null] });

    expect(accumulator.result()).toBeNull();
  });

  it("accumulates a literal expression for every row", () => {
    const accumulator = new SumAccumulator(new LiteralExpression(3));

    accumulator.accumulate({ index: 0, values: ["a"] });
    accumulator.accumulate({ index: 1, values: ["b"] });
    accumulator.accumulate({ index: 2, values: ["c"] });

    expect(accumulator.result()).toBe(9);
  });

  it("rejects NaN input", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    expect(() =>
      accumulator.accumulate({ index: 0, values: [Number.NaN] }),
    ).toThrow();
  });

  it("rejects Infinity input", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    expect(() =>
      accumulator.accumulate({ index: 0, values: [Number.POSITIVE_INFINITY] }),
    ).toThrow();
  });

  it("rejects -Infinity input", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    expect(() =>
      accumulator.accumulate({ index: 0, values: [Number.NEGATIVE_INFINITY] }),
    ).toThrow();
  });

  it("rejects a decimal accumulation that overflows to Infinity", () => {
    const accumulator = new SumAccumulator(new ColumnExpression(0));

    accumulator.accumulate({ index: 0, values: [Number.MAX_VALUE] });

    expect(() =>
      accumulator.accumulate({ index: 1, values: [Number.MAX_VALUE] }),
    ).toThrow();
  });
});

describe("Expression::MinAccumulator", () => {
  it("returns minimum across multiple, single, negative, and decimal numbers", () => {
    const intAcc = new MinAccumulator(new ColumnExpression(0));
    intAcc.accumulate({ index: 0, values: [15] });
    intAcc.accumulate({ index: 1, values: [-8] });
    intAcc.accumulate({ index: 2, values: [4] });
    expect(intAcc.result()).toBe(-8);

    const singleAcc = new MinAccumulator(new ColumnExpression(0));
    singleAcc.accumulate({ index: 0, values: [42] });
    expect(singleAcc.result()).toBe(42);

    const decAcc = new MinAccumulator(new ColumnExpression(0));
    decAcc.accumulate({ index: 0, values: [1.5] });
    decAcc.accumulate({ index: 1, values: [0.25] });
    decAcc.accumulate({ index: 2, values: [2.75] });
    expect(decAcc.result()).toBeCloseTo(0.25);
  });

  it("returns null for empty input or all NULL values", () => {
    const emptyAcc = new MinAccumulator(new ColumnExpression(0));
    expect(emptyAcc.result()).toBeNull();

    const allNullAcc = new MinAccumulator(new ColumnExpression(0));
    allNullAcc.accumulate({ index: 0, values: [null] });
    allNullAcc.accumulate({ index: 1, values: [null] });
    expect(allNullAcc.result()).toBeNull();
  });

  it("ignores NULL values mixed with numbers", () => {
    const acc = new MinAccumulator(new ColumnExpression(0));
    acc.accumulate({ index: 0, values: [null] });
    acc.accumulate({ index: 1, values: [12] });
    acc.accumulate({ index: 2, values: [null] });
    acc.accumulate({ index: 3, values: [7] });

    expect(acc.result()).toBe(7);
  });

  it("rejects non-finite and non-numeric runtime values", () => {
    for (const bad of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "10",
    ]) {
      const acc = new MinAccumulator(new ColumnExpression(0));
      expect(() => acc.accumulate({ index: 0, values: [bad] })).toThrow();
    }
  });

  it("supports repeated result() calls and accumulating after result()", () => {
    const acc = new MinAccumulator(new ColumnExpression(0));
    acc.accumulate({ index: 0, values: [20] });
    acc.accumulate({ index: 1, values: [10] });

    expect(acc.result()).toBe(10);
    expect(acc.result()).toBe(10);

    acc.accumulate({ index: 2, values: [3] });
    expect(acc.result()).toBe(3);
  });
});

describe("Expression::MaxAccumulator", () => {
  it("returns maximum across multiple, single, negative, and decimal numbers", () => {
    const intAcc = new MaxAccumulator(new ColumnExpression(0));
    intAcc.accumulate({ index: 0, values: [-15] });
    intAcc.accumulate({ index: 1, values: [-3] });
    intAcc.accumulate({ index: 2, values: [-9] });
    expect(intAcc.result()).toBe(-3);

    const singleAcc = new MaxAccumulator(new ColumnExpression(0));
    singleAcc.accumulate({ index: 0, values: [42] });
    expect(singleAcc.result()).toBe(42);

    const decAcc = new MaxAccumulator(new ColumnExpression(0));
    decAcc.accumulate({ index: 0, values: [1.5] });
    decAcc.accumulate({ index: 1, values: [4.75] });
    decAcc.accumulate({ index: 2, values: [2.25] });
    expect(decAcc.result()).toBeCloseTo(4.75);
  });

  it("returns null for empty input or all NULL values", () => {
    const emptyAcc = new MaxAccumulator(new ColumnExpression(0));
    expect(emptyAcc.result()).toBeNull();

    const allNullAcc = new MaxAccumulator(new ColumnExpression(0));
    allNullAcc.accumulate({ index: 0, values: [null] });
    allNullAcc.accumulate({ index: 1, values: [null] });
    expect(allNullAcc.result()).toBeNull();
  });

  it("ignores NULL values mixed with numbers", () => {
    const acc = new MaxAccumulator(new ColumnExpression(0));
    acc.accumulate({ index: 0, values: [null] });
    acc.accumulate({ index: 1, values: [12] });
    acc.accumulate({ index: 2, values: [null] });
    acc.accumulate({ index: 3, values: [25] });

    expect(acc.result()).toBe(25);
  });

  it("rejects non-finite and non-numeric runtime values", () => {
    for (const bad of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "10",
    ]) {
      const acc = new MaxAccumulator(new ColumnExpression(0));
      expect(() => acc.accumulate({ index: 0, values: [bad] })).toThrow();
    }
  });

  it("supports repeated result() calls and accumulating after result()", () => {
    const acc = new MaxAccumulator(new ColumnExpression(0));
    acc.accumulate({ index: 0, values: [10] });
    acc.accumulate({ index: 1, values: [20] });

    expect(acc.result()).toBe(20);
    expect(acc.result()).toBe(20);

    acc.accumulate({ index: 2, values: [35] });
    expect(acc.result()).toBe(35);
  });
});

describe("Expression::AvgAccumulator", () => {
  it("computes average across multiple, single, negative, and decimal numbers", () => {
    const intAcc = new AvgAccumulator(new ColumnExpression(0));
    intAcc.accumulate({ index: 0, values: [10] });
    intAcc.accumulate({ index: 1, values: [20] });
    intAcc.accumulate({ index: 2, values: [30] });
    expect(intAcc.result()).toBe(20);

    const singleAcc = new AvgAccumulator(new ColumnExpression(0));
    singleAcc.accumulate({ index: 0, values: [15] });
    expect(singleAcc.result()).toBe(15);

    const negAcc = new AvgAccumulator(new ColumnExpression(0));
    negAcc.accumulate({ index: 0, values: [-10] });
    negAcc.accumulate({ index: 1, values: [-20] });
    expect(negAcc.result()).toBe(-15);

    const decAcc = new AvgAccumulator(new ColumnExpression(0));
    decAcc.accumulate({ index: 0, values: [1.5] });
    decAcc.accumulate({ index: 1, values: [2.5] });
    expect(decAcc.result()).toBeCloseTo(2);
  });

  it("returns null for empty input or all NULL values", () => {
    const emptyAcc = new AvgAccumulator(new ColumnExpression(0));
    expect(emptyAcc.result()).toBeNull();

    const allNullAcc = new AvgAccumulator(new ColumnExpression(0));
    allNullAcc.accumulate({ index: 0, values: [null] });
    allNullAcc.accumulate({ index: 1, values: [null] });
    expect(allNullAcc.result()).toBeNull();
  });

  it("ignores NULL values when computing average and count", () => {
    const acc = new AvgAccumulator(new ColumnExpression(0));
    acc.accumulate({ index: 0, values: [10] });
    acc.accumulate({ index: 1, values: [null] });
    acc.accumulate({ index: 2, values: [20] });
    acc.accumulate({ index: 3, values: [null] });

    expect(acc.result()).toBe(15);
  });

  it("rejects non-finite and non-numeric runtime values", () => {
    for (const bad of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "10",
    ]) {
      const acc = new AvgAccumulator(new ColumnExpression(0));
      expect(() => acc.accumulate({ index: 0, values: [bad] })).toThrow();
    }
  });

  it("supports repeated result() calls and accumulating after result()", () => {
    const acc = new AvgAccumulator(new ColumnExpression(0));
    acc.accumulate({ index: 0, values: [10] });
    acc.accumulate({ index: 1, values: [20] });

    expect(acc.result()).toBe(15);
    expect(acc.result()).toBe(15);

    acc.accumulate({ index: 2, values: [30] });
    expect(acc.result()).toBe(20);
  });

  it("works with a literal expression", () => {
    const acc = new AvgAccumulator(new LiteralExpression(6));
    acc.accumulate({ index: 0, values: [] });
    acc.accumulate({ index: 1, values: [] });

    expect(acc.result()).toBe(6);
  });
});
