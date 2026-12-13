import { type ColumnValue } from "../../types/ColumnValue.js";
import { type Expression } from "./Expression.js";
import { assertIsNumber } from "../utility/numericAssertion.js";
import type { BinaryOperator } from "../../ast/expression/BinaryExpressionNode.js";
import {
  safeAdd,
  safeDivide,
  safeModulo,
  safeMultiply,
  safeSubtract,
} from "../utility/safeNumericOperations.js";

export class BinaryExpression<TContext> implements Expression<TContext> {
  constructor(
    public readonly left: Expression<TContext>,
    public readonly operator: BinaryOperator,
    public readonly right: Expression<TContext>,
  ) {}

  evaluate(context: TContext): ColumnValue {
    const leftResult = this.left.evaluate(context);
    const rightResult = this.right.evaluate(context);

    if (leftResult === null || rightResult === null) {
      return null;
    }

    assertIsNumber(leftResult);
    assertIsNumber(rightResult);

    switch (this.operator) {
      case "add":
        return safeAdd(leftResult, rightResult);
      case "subtract":
        return safeSubtract(leftResult, rightResult);
      case "multiply":
        return safeMultiply(leftResult, rightResult);
      case "divide":
        return safeDivide(leftResult, rightResult);
      case "mod":
        return safeModulo(leftResult, rightResult);

      default:
        throw new Error(`Unsupported operator: ${this.operator}`);
    }
  }
}
