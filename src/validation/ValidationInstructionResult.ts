import {
  InstructionResult,
  type InstructionResultSpec,
} from "../mapping/instruction/InstructionResult.js";
import type { ValidationViolation } from "./ValidationViolation.js";

export interface ValidationInstructionResultSpec extends InstructionResultSpec {
  readonly violations: readonly ValidationViolation[];
}

export class ValidationInstructionResult extends InstructionResult {
  readonly violations: readonly ValidationViolation[];

  constructor(spec: ValidationInstructionResultSpec) {
    super(spec);
    this.violations = Object.freeze([...spec.violations]);
  }

  get passed(): boolean {
    return (
      this.executed && this.error === undefined && this.violations.length === 0
    );
  }

  get failed(): boolean {
    return !this.passed;
  }

  toJSON() {
    return {
      ...super.toJSON(),
      passed: this.passed,
      violations: this.violations.map((violation) => violation.toJSON()),
    };
  }
}
