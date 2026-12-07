import type { Engine } from "../../engine/Engine.js";
import { ExecutionContext } from "../../engine/ExecutionContext.js";
import type { PublicInputBatch } from "../../input/PublicInputBatch.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import {
  INSTRUCTION_TYPE,
  type Instruction,
} from "../instruction/Instruction.js";
import { inferNodeType } from "./inferNodeType.js";
import { InstructionResult } from "../instruction/InstructionResult.js";
import {
  InstructionFailure,
  toErrorMessage,
} from "../instruction/InstructionFailure.js";
import type { Ruleset } from "../instruction/Ruleset.js";
import { ImportReport } from "./ImportReport.js";
import type { SqlInstruction } from "../instruction/SqlInstruction.js";
import type { InferInstruction } from "../instruction/InferInstruction.js";

export interface ImportEngineSpec<
  TInputBatch extends PublicInputBatch = PublicInputBatch,
> {
  readonly engine: Engine;
  readonly discoveryResults?: DiscoveryResults;
  readonly discoveryDatabaseName: string;
  readonly businessDatabaseName: string;
  readonly ruleset: (sql: TInputBatch) => Ruleset;
}

export class ImportEngine {
  static import<TInputBatch extends PublicInputBatch>(
    spec: ImportEngineSpec<TInputBatch>,
  ): ImportReport {
    const ruleset = spec.ruleset(spec.engine.input() as TInputBatch);

    preflightValidation(spec, ruleset);

    const instructionResults: InstructionResult[] = [];

    try {
      executeInstructions(spec, ruleset, instructionResults);

      return new ImportReport({
        ruleset,
        instructionResults,
        committed: true,
      });
    } catch (error) {
      return createFailureReport(ruleset, instructionResults, error);
    }
  }
}

function executeSqlInstruction(
  instruction: SqlInstruction,
  engine: Engine,
): InstructionResult {
  for (
    let statementIndex = 0;
    statementIndex < instruction.statements.length;
    statementIndex++
  ) {
    try {
      engine.executeStatement(instruction.statements[statementIndex]);
    } catch (error) {
      return new InstructionResult({
        instruction,
        status: "executed",
        failedStatementIndex: statementIndex,
        error: toErrorMessage(error),
      });
    }
  }

  return new InstructionResult({
    instruction,
    status: "executed",
  });
}

function executeInferInstruction<
  TInputBatch extends PublicInputBatch = PublicInputBatch,
>(
  ctx: ExecutionContext,
  spec: ImportEngineSpec<TInputBatch>,
  instruction: InferInstruction,
): InstructionResult {
  try {
    inferNodeType(
      ctx,
      spec.discoveryResults!,
      spec.businessDatabaseName,
      instruction.nodeType,
      instruction.options,
    );
  } catch (error) {
    return new InstructionResult({
      instruction,
      status: "executed",
      error: toErrorMessage(error),
    });
  }

  return new InstructionResult({
    instruction,
    status: "executed",
  });
}

function executeInstruction<
  TInputBatch extends PublicInputBatch = PublicInputBatch,
>(
  ctx: ExecutionContext,
  spec: ImportEngineSpec<TInputBatch>,
  instruction: Instruction,
): InstructionResult {
  switch (instruction.type) {
    case INSTRUCTION_TYPE.SQL: {
      return executeSqlInstruction(instruction, spec.engine);
    }

    case INSTRUCTION_TYPE.INFER: {
      return executeInferInstruction(ctx, spec, instruction);
    }

    default:
      throw new Error(`Invalid instruction: ${instruction}`);
  }
}

function executeInstructions<
  TInputBatch extends PublicInputBatch = PublicInputBatch,
>(
  spec: ImportEngineSpec<TInputBatch>,
  ruleset: Ruleset,
  instructionResults: InstructionResult[],
): void {
  const { engine } = spec;

  engine.withTransaction(() => {
    const ctx = new ExecutionContext(engine.getTx()!, engine.rules);

    for (let index = 0; index < ruleset.instructions.length; index++) {
      const instruction = ruleset.instructions[index];
      const result = executeInstruction(ctx, spec, instruction);

      instructionResults.push(result);

      if (result.error !== undefined) {
        for (
          let remainingIndex = index + 1;
          remainingIndex < ruleset.instructions.length;
          remainingIndex++
        ) {
          instructionResults.push(
            new InstructionResult({
              instruction: ruleset.instructions[remainingIndex],
              status: "notExecuted",
            }),
          );
        }

        throw new InstructionFailure();
      }
    }
  }, spec.businessDatabaseName);
}

function createFailureReport(
  ruleset: Ruleset,
  instructionResults: InstructionResult[],
  error: unknown,
): ImportReport {
  if (error instanceof InstructionFailure) {
    return new ImportReport({
      ruleset,
      instructionResults,
      committed: false,
    });
  }

  return new ImportReport({
    ruleset,
    instructionResults,
    committed: false,
    transactionError: toErrorMessage(error),
  });
}

function preflightValidation<TInputBatch extends PublicInputBatch>(
  spec: ImportEngineSpec<TInputBatch>,
  ruleset: Ruleset,
): void {
  const {
    engine,
    businessDatabaseName,
    discoveryDatabaseName,
    discoveryResults,
  } = spec;

  const hasInferenceInstructions = ruleset.instructions.some(
    (instruction) => instruction.type === INSTRUCTION_TYPE.INFER,
  );

  if (hasInferenceInstructions && !discoveryResults) {
    throw new Error(
      "DiscoveryResults are required for inference Instructions.",
    );
  }

  const hasSqlInstructions = ruleset.instructions.some(
    (instruction) => instruction.type === INSTRUCTION_TYPE.SQL,
  );

  if (!engine.databases.databases.hasByName(businessDatabaseName)) {
    throw new Error(
      `Business database "${businessDatabaseName}" does not exist.`,
    );
  }

  if (
    hasSqlInstructions &&
    !engine.databases.databases.hasByName(discoveryDatabaseName)
  ) {
    throw new Error(
      `Discovery database "${discoveryDatabaseName}" does not exist.`,
    );
  }

  // Transaction control and database selection belong to ImportEngine.
  for (const instruction of ruleset.instructions) {
    switch (instruction.type) {
      case INSTRUCTION_TYPE.SQL:
        for (const statement of instruction.statements) {
          switch (statement.kind) {
            case "begin":
            case "commit":
            case "rollback":
            case "use_database":
            case "create_database":
              throw new Error(
                `Import instruction "${instruction.name}" ` +
                  `cannot contain "${statement.kind}" statements.`,
              );
          }
        }

        break;

      case INSTRUCTION_TYPE.INFER:
        // No additional validation required here.
        break;
    }
  }
}
