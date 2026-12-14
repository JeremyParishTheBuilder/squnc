import { assertFiniteNumber, assertSafeInteger } from "./numericAssertion.js";

export function safeAdd(a: number, b: number): number {
  assertFiniteNumber(a);
  assertFiniteNumber(b);

  const result = a + b;

  assertFiniteNumber(result);

  return result;
}

export function safeSubtract(a: number, b: number): number {
  assertFiniteNumber(a);
  assertFiniteNumber(b);

  const result = a - b;

  assertFiniteNumber(result);

  return result;
}

export function safeMultiply(a: number, b: number): number {
  assertFiniteNumber(a);
  assertFiniteNumber(b);

  const result = a * b;

  assertFiniteNumber(result);

  return result;
}

export function safeDivide(a: number, b: number): number {
  assertFiniteNumber(a);
  assertFiniteNumber(b);

  const result = a / b;

  assertFiniteNumber(result);

  return result;
}

export function safeModulo(a: number, b: number): number {
  assertFiniteNumber(a);
  assertFiniteNumber(b);

  const result = a % b;

  assertFiniteNumber(result);

  return result;
}

export function safeIncrement(a: number): number {
  assertFiniteNumber(a);

  const next = a + 1;
  assertSafeInteger(next);

  return next;
}

export function safeDecrement(a: number): number {
  assertFiniteNumber(a);

  const next = a - 1;
  assertSafeInteger(next);

  return next;
}
