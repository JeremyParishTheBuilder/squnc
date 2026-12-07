import { describe, expect, it } from "vitest";
import { ValidationReport } from "../../src/validation/ValidationReport.js";
import { ValidationViolation } from "../../src/validation/ValidationViolation.js";
import { ValidationInstructionResult } from "../../src/validation/ValidationInstructionResult.js";
import { createTestInstruction } from "./helpers.js";
import { Ruleset } from "../../src/mapping/instruction/Ruleset.js";

function createPassingResult(name = "Test Rule"): ValidationInstructionResult {
  return new ValidationInstructionResult({
    instruction: createTestInstruction(name),
    status: "executed",
    violations: [],
  });
}

function createViolation(): ValidationViolation {
  return new ValidationViolation({
    participants: [],
  });
}

function createFailingResult(
  name = "Test Rule",
  violationCount = 1,
): ValidationInstructionResult {
  return new ValidationInstructionResult({
    instruction: createTestInstruction(name),
    status: "executed",
    violations: Array.from({ length: violationCount }, () => createViolation()),
  });
}

function createTestRuleset(): Ruleset {
  return Ruleset.create({
    name: "Test Ruleset",
  });
}

describe("ValidationReport", () => {
  it("passes when all instructions pass", () => {
    const first = createPassingResult("First Rule");
    const second = createPassingResult("Second Rule");

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [first, second],
    });

    expect(report.passed).toBe(true);
    expect(report.failed).toBe(false);
  });

  it("fails when any instruction fails", () => {
    const passing = createPassingResult("Passing Rule");
    const failing = createFailingResult("Failing Rule");

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [passing, failing],
    });

    expect(report.passed).toBe(false);
    expect(report.failed).toBe(true);
  });

  it("counts violations across instructions", () => {
    const first = createFailingResult("First Rule", 2);
    const second = createFailingResult("Second Rule", 3);

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [first, second],
    });

    expect(report.violationCount).toBe(5);
  });

  it("returns all violations", () => {
    const firstViolation = createViolation();
    const secondViolation = createViolation();
    const thirdViolation = createViolation();

    const firstResult = new ValidationInstructionResult({
      instruction: createTestInstruction("First Rule"),
      violations: [firstViolation, secondViolation],
      status: "executed",
    });

    const secondResult = new ValidationInstructionResult({
      instruction: createTestInstruction("Second Rule"),
      violations: [thirdViolation],
      status: "executed",
    });

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [firstResult, secondResult],
    });

    expect(report.violations).toEqual([
      firstViolation,
      secondViolation,
      thirdViolation,
    ]);
  });

  it("returns only failed instructions", () => {
    const passing = createPassingResult("Passing Rule");
    const failing = createFailingResult("Failing Rule");

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [passing, failing],
    });

    expect(report.failedInstructions).toEqual([failing]);
  });

  it("preserves instruction result order", () => {
    const first = createPassingResult("First Rule");
    const second = createFailingResult("Second Rule");
    const third = createPassingResult("Third Rule");

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [first, second, third],
    });

    expect(report.instructionResults).toEqual([first, second, third]);
  });

  it("serializes to JSON", () => {
    const passing = createPassingResult("Passing Rule");
    const failing = createFailingResult("Failing Rule");

    const report = new ValidationReport({
      ruleset: createTestRuleset(),
      instructionResults: [passing, failing],
    });

    expect(report.toJSON()).toEqual({
      completed: true,
      description: undefined,
      failed: true,
      passed: false,
      instructionResults: [
        {
          instruction: "Passing Rule",
          description: undefined,
          status: "executed",
          passed: true,
          error: undefined,
          failedStatementIndex: undefined,
          violations: [],
        },
        {
          instruction: "Failing Rule",
          description: undefined,
          status: "executed",
          passed: false,
          error: undefined,
          failedStatementIndex: undefined,
          violations: [
            {
              participants: [],
            },
          ],
        },
      ],
      ruleset: "Test Ruleset",
      transactionError: undefined,
      violationCount: 1,
      violations: [
        {
          participants: [],
        },
      ],
    });
  });
});

describe("ValidationInstructionResult", () => {
  it("passes when there are no violations", () => {
    const result = createPassingResult();

    expect(result.passed).toBe(true);
    expect(result.failed).toBe(false);
  });

  it("fails when there are violations", () => {
    const result = createFailingResult();

    expect(result.passed).toBe(false);
    expect(result.failed).toBe(true);
  });

  it("serializes to JSON", () => {
    const result = createFailingResult("Test Rule");

    expect(result.toJSON()).toEqual({
      instruction: "Test Rule",
      error: undefined,
      failedStatementIndex: undefined,
      description: undefined,
      passed: false,
      status: "executed",
      violations: [
        {
          participants: [],
        },
      ],
    });
  });
});
