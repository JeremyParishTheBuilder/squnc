import { type Predicate } from "./Predicate.js";
import { assertComparable } from "../utility/assertTypesComparable.js";
import { type Expression } from "../expression/Expression.js";
import { type ComparisonOperator } from "../../ast/predicate/ComparisonPredicateNode.js";

export class ComparisonPredicate<TContext> implements Predicate<TContext> {
  constructor(
    public left: Expression<TContext>,
    public operator: ComparisonOperator,
    public right: Expression<TContext>,
  ) {}

  evaluate(context: TContext): boolean {
    const leftResult = this.left.evaluate(context);
    const rightResult = this.right.evaluate(context);

    if (leftResult === null || rightResult === null) {
      return false;
    }

    switch (this.operator) {
      case "eq":
        return isJsonComposite(leftResult) || isJsonComposite(rightResult)
          ? isJsonComposite(leftResult) &&
              isJsonComposite(rightResult) &&
              jsonEquals(leftResult, rightResult)
          : leftResult === rightResult;

      case "ne":
        return isJsonComposite(leftResult) || isJsonComposite(rightResult)
          ? !(
              isJsonComposite(leftResult) &&
              isJsonComposite(rightResult) &&
              jsonEquals(leftResult, rightResult)
            )
          : leftResult !== rightResult;

      case "gt":
        assertComparable(leftResult, rightResult);
        return leftResult > rightResult;

      case "lt":
        assertComparable(leftResult, rightResult);
        return leftResult < rightResult;

      case "gte":
        assertComparable(leftResult, rightResult);
        return leftResult >= rightResult;

      case "lte":
        assertComparable(leftResult, rightResult);
        return leftResult <= rightResult;

      default:
        throw new Error(`Unsupported operator: ${this.operator}`);
    }
  }
}

export function jsonEquals(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }

  if (
    left === null ||
    right === null ||
    typeof left !== "object" ||
    typeof right !== "object"
  ) {
    return false;
  }

  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) {
      return false;
    }

    if (left.length !== right.length) {
      return false;
    }

    return left.every((value, index) => jsonEquals(value, right[index]));
  }

  const leftObject = left as Record<string, unknown>;
  const rightObject = right as Record<string, unknown>;

  const leftKeys = Object.keys(leftObject);
  const rightKeys = Object.keys(rightObject);

  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  return leftKeys.every(
    (key) =>
      Object.hasOwn(rightObject, key) &&
      jsonEquals(leftObject[key], rightObject[key]),
  );
}

export function isJsonComposite(value: unknown): boolean {
  if (Array.isArray(value)) {
    return true;
  }

  if (value === null || typeof value !== "object") {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}
