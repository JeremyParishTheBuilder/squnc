import { describe, expect, it } from "vitest";
import {
  assertFiniteNumber,
  assertIsNumber,
  assertSafeInteger,
} from "../../src/evaluation/utility/numericAssertion.ts";
import {
  safeAdd,
  safeDivide,
  safeIncrement,
  safeModulo,
  safeMultiply,
  safeSubtract,
} from "../../src/evaluation/utility/safeNumericOperations.ts";

describe("safeNumericOperations", () => {
  describe("assertIsNumber", () => {
    it("accepts numeric values", () => {
      expect(() => assertIsNumber(0)).not.toThrow();
      expect(() => assertIsNumber(-42.5)).not.toThrow();
    });

    it("throws for non-numeric values", () => {
      expect(() => assertIsNumber(null)).toThrow(/expected number/i);
      expect(() => assertIsNumber("123")).toThrow(/expected number/i);
      expect(() => assertIsNumber(true)).toThrow(/expected number/i);
    });
  });

  describe("assertFiniteNumber", () => {
    it("accepts finite numbers", () => {
      expect(() => assertFiniteNumber(0)).not.toThrow();
      expect(() => assertFiniteNumber(-123.45)).not.toThrow();
    });

    it("throws on NaN", () => {
      expect(() => assertFiniteNumber(Number.NaN)).toThrow(/finite/i);
    });

    it("throws on Infinity and -Infinity", () => {
      expect(() => assertFiniteNumber(Number.POSITIVE_INFINITY)).toThrow(
        /finite/i,
      );
      expect(() => assertFiniteNumber(Number.NEGATIVE_INFINITY)).toThrow(
        /finite/i,
      );
    });
  });

  describe("assertSafeInteger", () => {
    it("accepts Number.MAX_SAFE_INTEGER and Number.MIN_SAFE_INTEGER", () => {
      expect(() => assertSafeInteger(Number.MAX_SAFE_INTEGER)).not.toThrow();
      expect(() => assertSafeInteger(Number.MIN_SAFE_INTEGER)).not.toThrow();
    });

    it("rejects Number.MAX_SAFE_INTEGER + 1 and Number.MIN_SAFE_INTEGER - 1", () => {
      expect(() => assertSafeInteger(Number.MAX_SAFE_INTEGER + 1)).toThrow(
        /exceeds the supported range/i,
      );
      expect(() => assertSafeInteger(Number.MIN_SAFE_INTEGER - 1)).toThrow(
        /exceeds the supported range/i,
      );
    });

    it("rejects non-integer numbers", () => {
      expect(() => assertSafeInteger(1.5)).toThrow(
        /exceeds the supported range/i,
      );
    });
  });

  describe("safeAdd", () => {
    it("returns the sum for normal integers and decimals", () => {
      expect(safeAdd(10, 25)).toBe(35);
      expect(safeAdd(-10, 4)).toBe(-6);
    });

    it("preserves standard IEEE-754 floating-point addition behavior", () => {
      expect(safeAdd(0.1, 0.2)).toBe(0.30000000000000004);
    });

    it("throws when result becomes Infinity", () => {
      expect(() => safeAdd(Number.MAX_VALUE, Number.MAX_VALUE)).toThrow(
        /finite/i,
      );
    });

    it("throws when an operand is NaN", () => {
      expect(() => safeAdd(Number.NaN, 1)).toThrow(/finite/i);
      expect(() => safeAdd(1, Number.NaN)).toThrow(/finite/i);
    });
  });

  describe("safeSubtract", () => {
    it("returns the difference for normal numbers", () => {
      expect(safeSubtract(20, 8)).toBe(12);
      expect(safeSubtract(5, 12)).toBe(-7);
    });

    it("throws when result becomes non-finite", () => {
      expect(() => safeSubtract(-Number.MAX_VALUE, Number.MAX_VALUE)).toThrow(
        /finite/i,
      );
    });

    it("throws when an operand is NaN", () => {
      expect(() => safeSubtract(Number.NaN, 1)).toThrow(/finite/i);
    });
  });

  describe("safeMultiply", () => {
    it("returns the product for normal numbers", () => {
      expect(safeMultiply(6, 7)).toBe(42);
      expect(safeMultiply(-3, 4)).toBe(-12);
    });

    it("throws when result becomes Infinity", () => {
      expect(() => safeMultiply(Number.MAX_VALUE, 2)).toThrow(/finite/i);
    });

    it("throws when an operand is NaN", () => {
      expect(() => safeMultiply(Number.NaN, 2)).toThrow(/finite/i);
    });
  });

  describe("safeDivide", () => {
    it("returns the quotient for normal numbers", () => {
      expect(safeDivide(20, 4)).toBe(5);
      expect(safeDivide(7, 2)).toBe(3.5);
    });

    it("throws on division by zero", () => {
      expect(() => safeDivide(10, 0)).toThrow(/finite/i);
      expect(() => safeDivide(-10, 0)).toThrow(/finite/i);
    });

    it("throws when an operand is NaN", () => {
      expect(() => safeDivide(Number.NaN, 2)).toThrow(/finite/i);
    });
  });

  describe("safeModulo", () => {
    it("returns the remainder for normal numbers", () => {
      expect(safeModulo(10, 3)).toBe(1);
      expect(safeModulo(-10, 3)).toBe(-1);
    });

    it("throws when result is non-finite (such as modulo by zero yielding NaN)", () => {
      expect(() => safeModulo(10, 0)).toThrow(/finite/i);
      expect(() => safeModulo(Number.NaN, 3)).toThrow(/finite/i);
    });
  });

  describe("safeIncrement", () => {
    it("increments safe integers within bounds", () => {
      expect(safeIncrement(0)).toBe(1);
      expect(safeIncrement(4)).toBe(5);
    });

    it("throws when value exceeds safe integer range", () => {
      expect(() => safeIncrement(Number.MAX_SAFE_INTEGER)).toThrow(
        /Integer result exceeds the supported range/i,
      );
    });
  });
});
