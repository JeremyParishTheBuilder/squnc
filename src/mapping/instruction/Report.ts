import type { InstructionResult } from "./InstructionResult.js";
import type { Ruleset } from "./Ruleset.js";

export interface ReportSpec<T extends InstructionResult = InstructionResult> {
  readonly ruleset: Ruleset;
  readonly instructionResults: readonly T[];
  readonly transactionError?: string;
}

export class Report<T extends InstructionResult = InstructionResult> {
  readonly ruleset: Ruleset;
  readonly instructionResults: readonly T[];
  readonly transactionError?: string;

  constructor(spec: ReportSpec<T>) {
    this.ruleset = spec.ruleset;
    this.instructionResults = Object.freeze([...spec.instructionResults]);
    this.transactionError = spec.transactionError;
  }

  get completed(): boolean {
    return (
      this.transactionError === undefined &&
      this.instructionResults.every(
        (result) => result.executed && result.error === undefined,
      )
    );
  }

  get notExecutedInstructions(): readonly T[] {
    return this.instructionResults.filter((result) => result.notExecuted);
  }

  toJSON() {
    return {
      ruleset: this.ruleset.name,
      description: this.ruleset.description,
      completed: this.completed,
      transactionError: this.transactionError,
      instructionResults: this.instructionResults.map((result) =>
        result.toJSON(),
      ),
    };
  }
}
