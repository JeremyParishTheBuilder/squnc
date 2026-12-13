import { type ColumnValue } from "../../types/ColumnValue.js";

export function assertIsNumber(result: ColumnValue): asserts result is number {
  if (typeof result !== "number") {
    throw new Error("Expected number");
  }
}

export function assertFiniteNumber(value: number): void {
  if (!Number.isFinite(value)) {
    throw new Error("Numeric operations require finite values.");
  }
}

export function assertSafeInteger(value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new Error("Integer result exceeds the supported range.");
  }
}
