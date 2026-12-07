import type { Engine } from "../engine/Engine.js";
import type { PublicInputBatch } from "../input/PublicInputBatch.js";
import {
  INSTRUCTION_TYPE,
  type Instruction,
} from "../mapping/instruction/Instruction.js";
import type { Ruleset } from "../mapping/instruction/Ruleset.js";
import {
  ConstraintViolationError,
  type ConstraintViolationParticipant,
} from "../relational/ConstraintViolationError.js";
import type { Database } from "../relational/Database.js";
import { ValidationReport } from "./ValidationReport.js";
import { ValidationInstructionResult } from "./ValidationInstructionResult.js";
import { ValidationViolation } from "./ValidationViolation.js";
import type { ValidationViolationParticipant } from "./ValidationViolationParticipant.js";
import type { InstructionStatus } from "../mapping/instruction/InstructionResult.js";
import { toErrorMessage } from "../mapping/instruction/InstructionFailure.js";

export interface ValidationEngineSpec<
  TInputBatch extends PublicInputBatch = PublicInputBatch,
> {
  engine: Engine;
  databaseName: string;
  ruleset: (sql: TInputBatch) => Ruleset;
}

export class ValidationEngine {
  static validate<TInputBatch extends PublicInputBatch>(
    spec: ValidationEngineSpec<TInputBatch>,
  ): ValidationReport {
    const ruleset = spec.ruleset(spec.engine.input() as TInputBatch);

    preflightValidation(spec, ruleset);

    const { engine, databaseName } = spec;

    const database = engine.databases.requireByName(databaseName);
    engine.setCurrentDatabase(databaseName);

    // const results: ValidationInstructionResult[] = ruleset.instructions.map(
    //   (instruction) => evaluateInstruction(engine, database, instruction),
    // );
    const results = evaluateInstructions(engine, database, ruleset);

    return new ValidationReport({
      ruleset,
      instructionResults: results,
    });
  }
}

function evaluateInstructions(
  engine: Engine,
  database: Database,
  ruleset: Ruleset,
): ValidationInstructionResult[] {
  const results: ValidationInstructionResult[] = [];

  engine.beginTx();

  try {
    for (const instruction of ruleset.instructions) {
      results.push(evaluateInstruction(engine, database, instruction));
    }
  } finally {
    engine.rollbackTx();
  }

  return results;
}

function evaluateInstruction(
  engine: Engine,
  database: Database,
  instruction: Instruction,
): ValidationInstructionResult {
  const violations: ValidationViolation[] = [];

  let status: InstructionStatus = "notExecuted";
  let error: string | undefined;

  try {
    if (instruction.type !== INSTRUCTION_TYPE.SQL) {
      throw new Error(`Infer Instructions not allowed in Validation`);
    }

    status = "executed";

    for (const statement of instruction.statements) {
      try {
        engine.executeStatement(statement);
      } catch (error) {
        if (!(error instanceof ConstraintViolationError)) {
          throw error;
        }

        violations.push(
          new ValidationViolation({
            participants: error.participants.map((participant) =>
              resolveViolationParticipant(participant, database),
            ),
          }),
        );

        break;
      }
    }
  } catch (caught) {
    error = toErrorMessage(caught);
  }

  return new ValidationInstructionResult({
    instruction,
    status,
    error,
    violations,
  });
}

function resolveViolationParticipant(
  participant: ConstraintViolationParticipant,
  database: Database,
): ValidationViolationParticipant {
  const table = database.tables.require(participant.table);

  return {
    table: participant.table,
    tableName: table.name,

    rowId: participant.rowId,

    columns: participant.columns,
    columnNames: participant.columns.map(
      (columnId) => table.columns.require(columnId).name,
    ),
    columnValues: participant.columnValues,

    referencedTable: participant.referencedTable,
    referencedTableName:
      participant.referencedTable !== undefined
        ? database.tables.require(participant.referencedTable).name
        : undefined,

    referencedColumns: participant.referencedColumns,
    referencedColumnNames:
      participant.referencedTable !== undefined &&
      participant.referencedColumns !== undefined
        ? participant.referencedColumns.map(
            (columnId) =>
              database.tables
                .require(participant.referencedTable!)
                .columns.require(columnId).name,
          )
        : undefined,
  };
}

function preflightValidation<TInputBatch extends PublicInputBatch>(
  spec: ValidationEngineSpec<TInputBatch>,
  ruleset: Ruleset,
): void {
  const { engine, databaseName } = spec;

  if (!engine.databases.databases.hasByName(databaseName)) {
    throw new Error(`Validation database "${databaseName}" does not exist.`);
  }

  for (const instruction of ruleset.instructions) {
    if (instruction.type !== INSTRUCTION_TYPE.SQL) {
      throw new Error(
        `Validation instruction "${instruction.name}" must be a SQL instruction.`,
      );
    }

    for (const statement of instruction.statements) {
      switch (statement.kind) {
        case "begin":
        case "commit":
        case "rollback":
        case "use_database":
        case "create_database":
          throw new Error(
            `Validation instruction "${instruction.name}" ` +
              `cannot contain "${statement.kind}" statements.`,
          );
      }
    }
  }
}
