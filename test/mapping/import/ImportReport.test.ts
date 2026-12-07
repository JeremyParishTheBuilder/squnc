import { describe, it, expect } from "vitest";
import {
  createTestPostgresSql,
  freshEngine,
} from "../../utils/engineHelpers.js";
import { SQL_INTEGER } from "../../../src/types/SqlType.js";
import { createTableTestSpec } from "../../utils/buildSchema.js";
import { Instruction } from "../../../src/mapping/instruction/Instruction.js";
import {
  InstructionResult,
  type InstructionStatus,
} from "../../../src/mapping/instruction/InstructionResult.js";
import { Ruleset } from "../../../src/mapping/instruction/Ruleset.js";
import { SqlInstruction } from "../../../src/mapping/instruction/SqlInstruction.js";
import { ImportReport } from "../../../src/mapping/import/ImportReport.js";

function createTestInstruction(name = "Test Instruction"): Instruction {
  const sql = createTestPostgresSql(freshEngine());

  return new SqlInstruction({
    name,
    statements: [
      sql
        .createTable(
          ...createTableTestSpec("Test", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .asStatement(),
    ],
  });
}

function createInstructionResult(
  instruction: Instruction,
  status: InstructionStatus = "executed",
): InstructionResult {
  return new InstructionResult({
    instruction,
    status,
  });
}

describe("Report", () => {
  it("passes when all instructions succeed and the import commits", () => {
    const first = createTestInstruction("First Instruction");
    const second = createTestInstruction("Second Instruction");

    const ruleset = Ruleset.create({ name: "Test Import" })
      .withInstruction(first)
      .withInstruction(second);

    const report = new ImportReport({
      ruleset,
      instructionResults: [
        createInstructionResult(first),
        createInstructionResult(second),
      ],
      committed: true,
    });

    expect(report.completed).toBe(true);
    expect(report.committed).toBe(true);
    expect(report.notExecutedInstructions).toEqual([]);
    expect(report.notExecutedInstructions.length).toBe(0);
  });

  it("fails when an instruction fails", () => {
    const instruction = createTestInstruction();

    const ruleset = Ruleset.create({
      name: "Test Import",
    }).withInstruction(instruction);

    const failedResult = new InstructionResult({
      instruction,
      status: "notExecuted",
      failedStatementIndex: 0,
      error: "Error: Test failure",
    });

    const report = new ImportReport({
      ruleset,
      instructionResults: [failedResult],
      committed: false,
    });

    expect(report.completed).toBe(false);
    expect(report.committed).toBe(false);
    expect(report.notExecutedInstructions).toEqual([failedResult]);
    expect(report.notExecutedInstructions.length).toBe(1);
  });

  it("does not count instructions that were not executed as failed", () => {
    const first = createTestInstruction("First Instruction");
    const second = createTestInstruction("Second Instruction");
    const third = createTestInstruction("Third Instruction");

    const ruleset = Ruleset.create({ name: "Test Import" })
      .withInstruction(first)
      .withInstruction(second)
      .withInstruction(third);

    const results = [
      createInstructionResult(first),
      new InstructionResult({
        instruction: second,
        status: "notExecuted",
        failedStatementIndex: 0,
        error: "Error: Test failure",
      }),
      createInstructionResult(third, "notExecuted"),
    ];

    const report = new ImportReport({
      ruleset,
      instructionResults: results,
      committed: false,
    });

    expect(report.notExecutedInstructions).toHaveLength(2);
    expect(report.notExecutedInstructions[0].instruction).toBe(second);
    expect(report.notExecutedInstructions.length).toBe(2);
    expect(report.instructionResults[2].status).toBe("notExecuted");
  });

  it("fails if the transaction was not committed", () => {
    const instruction = createTestInstruction();

    const ruleset = Ruleset.create({
      name: "Test Import",
    }).withInstruction(instruction);

    const report = new ImportReport({
      ruleset,
      instructionResults: [createInstructionResult(instruction)],
      committed: false,
    });

    expect(report.completed).toBe(true);
    expect(report.committed).toBe(false);
    expect(report.succeeded).toBe(false);
  });

  it("serializes the ruleset and instruction results", () => {
    const instruction = createTestInstruction("Create Test Table");

    const ruleset = Ruleset.create({
      name: "Test Import",
    }).withInstruction(instruction);

    const report = new ImportReport({
      ruleset,
      instructionResults: [createInstructionResult(instruction)],
      committed: true,
    });

    const json = report.toJSON();

    expect(json.ruleset).toBe("Test Import");
    expect(json.completed).toBe(true);
    expect(json.committed).toBe(true);
    expect(json.instructionResults).toHaveLength(1);
    expect(json.instructionResults[0].instruction).toBe("Create Test Table");
    expect(json.instructionResults[0].status).toBe("executed");
  });

  it("passes when an empty ruleset commits", () => {
    const ruleset = Ruleset.create({
      name: "Empty Import",
    });

    const report = new ImportReport({
      ruleset,
      instructionResults: [],
      committed: true,
    });

    expect(report.completed).toBe(true);
    expect(report.committed).toBe(true);
    expect(report.instructionResults).toEqual([]);
    expect(report.notExecutedInstructions).toEqual([]);
    expect(report.notExecutedInstructions.length).toBe(0);
  });

  it("counts multiple failed instructions", () => {
    const first = createTestInstruction("First Instruction");
    const second = createTestInstruction("Second Instruction");
    const third = createTestInstruction("Third Instruction");

    const ruleset = Ruleset.create({ name: "Test Import" })
      .withInstruction(first)
      .withInstruction(second)
      .withInstruction(third);

    const results = [
      new InstructionResult({
        instruction: first,
        status: "notExecuted",
        error: "Error: First failure",
      }),
      createInstructionResult(second),
      new InstructionResult({
        instruction: third,
        status: "notExecuted",
        error: "Error: Third failure",
      }),
    ];

    const report = new ImportReport({
      ruleset,
      instructionResults: results,
      committed: false,
    });

    expect(report.completed).toBe(false);
    expect(report.notExecutedInstructions).toEqual([results[0], results[2]]);
    expect(report.notExecutedInstructions.length).toBe(2);
  });

  it("preserves an immutable snapshot of instruction results", () => {
    const instruction = createTestInstruction();
    const ruleset = Ruleset.create({
      name: "Test Import",
    }).withInstruction(instruction);

    const results = [createInstructionResult(instruction)];

    const report = new ImportReport({
      ruleset,
      instructionResults: results,
      committed: true,
    });

    results.push(
      new InstructionResult({
        instruction,
        status: "notExecuted",
      }),
    );

    expect(report.instructionResults).toHaveLength(1);
  });
});
