import type { BinaryOperator } from "../../../ast/expression/BinaryExpressionNode.js";
import type { RowView } from "../../../relational/RowView.js";
import type { ColumnValue } from "../../../types/ColumnValue.js";
import { assertIsNumber } from "../../utility/assertIsNumber.js";
import type {
  AggregateAccumulator,
  AggregateExpression,
} from "./AggregateExpression.js";

export type AggregateBinaryOperand =
  | {
      kind: "aggregate";
      expression: NumericAggregateExpression;
    }
  | {
      kind: "scalar";
      value: number | null;
    };

export type NumericAggregateExpression =
  AggregateExpression<number> | AggregateExpression<number | null>;

export type AggregateAccumulatorOperand =
  | {
      kind: "aggregate";
      accumulator: AggregateAccumulator<number | null>;
    }
  | {
      kind: "scalar";
      value: number | null;
    };

export class AggregateBinaryExpression implements AggregateExpression<
  number | null
> {
  constructor(
    public readonly left: AggregateBinaryOperand,
    public readonly operator: BinaryOperator,
    public readonly right: AggregateBinaryOperand,
  ) {}

  createAccumulator(): AggregateAccumulator<number | null> {
    return new BinaryAggregateAccumulator(
      createRuntimeAccumulatorOperand(this.left),
      this.operator,
      createRuntimeAccumulatorOperand(this.right),
    );
  }
}

export class BinaryAggregateAccumulator implements AggregateAccumulator<
  number | null
> {
  constructor(
    public readonly left: AggregateAccumulatorOperand,
    public readonly operator: BinaryOperator,
    public readonly right: AggregateAccumulatorOperand,
  ) {}

  accumulate(row: RowView): void {
    if (this.left.kind === "aggregate") {
      this.left.accumulator.accumulate(row);
    }

    if (this.right.kind === "aggregate") {
      this.right.accumulator.accumulate(row);
    }
  }

  result(): number | null {
    const leftResult = this.getOperandResult(this.left);
    const rightResult = this.getOperandResult(this.right);

    if (leftResult === null || rightResult === null) {
      return null;
    }

    assertIsNumber(leftResult);
    assertIsNumber(rightResult);

    switch (this.operator) {
      case "add":
        return leftResult + rightResult;
      case "subtract":
        return leftResult - rightResult;
      case "multiply":
        return leftResult * rightResult;
      case "divide":
        return leftResult / rightResult;
      case "mod":
        return leftResult % rightResult;

      default:
        throw new Error(`Unsupported operator: ${this.operator}`);
    }
  }

  private getOperandResult(operand: AggregateAccumulatorOperand): ColumnValue {
    return operand.kind === "aggregate"
      ? operand.accumulator.result()
      : operand.value;
  }
}

function createRuntimeAccumulatorOperand(
  operand: AggregateBinaryOperand,
): AggregateAccumulatorOperand {
  if (operand.kind === "aggregate") {
    return {
      kind: "aggregate",
      accumulator: operand.expression.createAccumulator(),
    };
  }

  return operand;
}
