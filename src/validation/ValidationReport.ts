import { Report } from "../mapping/instruction/Report.js";
import type { ValidationInstructionResult } from "./ValidationInstructionResult.js";
import type { ValidationViolation } from "./ValidationViolation.js";

export class ValidationReport extends Report<ValidationInstructionResult> {
  get passed(): boolean {
    return this.completed && this.violations.length === 0;
  }

  get failed(): boolean {
    return !this.passed;
  }

  get violationCount(): number {
    return this.violations.length;
  }

  get violations(): readonly ValidationViolation[] {
    return this.instructionResults.flatMap((result) => result.violations);
  }

  get failedInstructions(): readonly ValidationInstructionResult[] {
    return this.instructionResults.filter((result) => !result.passed);
  }

  override toJSON() {
    return {
      ...super.toJSON(),
      passed: this.passed,
      failed: this.failed,
      violationCount: this.violationCount,
      violations: this.violations.map((violation) => violation.toJSON()),
    };
  }
}
