import type { Instruction } from "./Instruction.js";

export type InstructionStatus = "executed" | "notExecuted";

export interface InstructionResultSpec {
  readonly instruction: Instruction;
  readonly status: InstructionStatus;
  readonly error?: string;
  readonly failedStatementIndex?: number;
}

export class InstructionResult {
  readonly instruction: Instruction;
  readonly status: InstructionStatus;
  readonly error?: string;
  readonly failedStatementIndex?: number;

  constructor(spec: InstructionResultSpec) {
    this.instruction = spec.instruction;
    this.status = spec.status;
    this.error = spec.error;
    this.failedStatementIndex = spec.failedStatementIndex;
  }

  get executed(): boolean {
    return this.status === "executed";
  }

  get notExecuted(): boolean {
    return this.status === "notExecuted";
  }

  toJSON() {
    return {
      instruction: this.instruction.name,
      description: this.instruction.description,
      status: this.status,
      error: this.error,
      failedStatementIndex: this.failedStatementIndex,
    };
  }
}
