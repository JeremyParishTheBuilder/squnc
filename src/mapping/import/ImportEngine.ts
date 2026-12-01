import type { Engine } from "../../engine/Engine.js";
import { ExecutionContext } from "../../engine/ExecutionContext.js";
import type { PublicInputBatch } from "../../input/PublicInputBatch.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import { IMPORT_INSTRUCTION_TYPE } from "./ImportInstruction.js";
import { ImportInstructionFailure } from "./ImportInstructionFailure.js";
import { ImportInstructionResult } from "./ImportInstructionResult.js";
import { ImportReport } from "./ImportReport.js";
import type { ImportRuleset } from "./ImportRuleset.js";
import { inferNodeType } from "./inferNodeType.js";

export interface ImportEngineSpec<
  TInputBatch extends PublicInputBatch = PublicInputBatch,
> {
  readonly engine: Engine;
  readonly discoveryResults?: DiscoveryResults;
  readonly discoveryDatabaseName: string;
  readonly businessDatabaseName: string;
  readonly ruleset: (sql: TInputBatch) => ImportRuleset;
}

export class ImportEngine {
  private static validate<TInputBatch extends PublicInputBatch>(
    spec: ImportEngineSpec<TInputBatch>,
    importRuleset: ImportRuleset,
  ): void {
    const {
      engine,
      businessDatabaseName,
      discoveryDatabaseName,
      discoveryResults,
    } = spec;

    const hasInferenceInstructions = importRuleset.instructions.some(
      (instruction) => instruction.type === IMPORT_INSTRUCTION_TYPE.INFER,
    );

    if (hasInferenceInstructions && !discoveryResults) {
      throw new Error(
        "DiscoveryResults are required for inference ImportInstructions.",
      );
    }

    const hasSqlInstructions = importRuleset.instructions.some(
      (instruction) => instruction.type === IMPORT_INSTRUCTION_TYPE.SQL,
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
    for (const instruction of importRuleset.instructions) {
      switch (instruction.type) {
        case IMPORT_INSTRUCTION_TYPE.SQL:
          for (const statement of instruction.statements) {
            if (
              statement.kind === "begin" ||
              statement.kind === "commit" ||
              statement.kind === "use_database" ||
              statement.kind === "create_database"
            ) {
              throw new Error(
                `Import instruction "${instruction.name}" ` +
                  `cannot contain "${statement.kind}" statements.`,
              );
            }
          }

          break;

        case IMPORT_INSTRUCTION_TYPE.INFER:
          // No additional validation required here.
          break;
      }
    }
  }

  static import<TInputBatch extends PublicInputBatch>(
    spec: ImportEngineSpec<TInputBatch>,
  ): ImportReport {
    const { engine } = spec;

    const importRuleset = spec.ruleset(engine.input() as TInputBatch);

    this.validate(spec, importRuleset);

    const instructionResults: ImportInstructionResult[] = [];

    try {
      engine.withTransaction(() => {
        const ctx = new ExecutionContext(engine.getTx()!, engine.rules);

        for (
          let instructionIndex = 0;
          instructionIndex < importRuleset.instructions.length;
          instructionIndex++
        ) {
          const instruction = importRuleset.instructions[instructionIndex];

          switch (instruction.type) {
            case IMPORT_INSTRUCTION_TYPE.SQL: {
              for (
                let statementIndex = 0;
                statementIndex < instruction.statements.length;
                statementIndex++
              ) {
                try {
                  engine.executeStatement(
                    instruction.statements[statementIndex],
                  );
                } catch (error) {
                  instructionResults.push(
                    new ImportInstructionResult({
                      instruction,
                      status: "failed",
                      failedStatementIndex: statementIndex,
                      error:
                        error instanceof Error
                          ? `${error.name}: ${error.message}`
                          : String(error),
                    }),
                  );

                  for (
                    let remainingIndex = instructionIndex + 1;
                    remainingIndex < importRuleset.instructions.length;
                    remainingIndex++
                  ) {
                    instructionResults.push(
                      new ImportInstructionResult({
                        instruction: importRuleset.instructions[remainingIndex],
                        status: "notExecuted",
                      }),
                    );
                  }

                  throw new ImportInstructionFailure(instructionResults);
                }
              }

              break;
            }

            case IMPORT_INSTRUCTION_TYPE.INFER: {
              try {
                inferNodeType(
                  ctx,
                  spec.discoveryResults!,
                  spec.businessDatabaseName,
                  instruction.nodeType,
                  instruction.options,
                );
              } catch (error) {
                instructionResults.push(
                  new ImportInstructionResult({
                    instruction,
                    status: "failed",
                    error:
                      error instanceof Error
                        ? `${error.name}: ${error.message}`
                        : String(error),
                  }),
                );

                for (
                  let remainingIndex = instructionIndex + 1;
                  remainingIndex < importRuleset.instructions.length;
                  remainingIndex++
                ) {
                  instructionResults.push(
                    new ImportInstructionResult({
                      instruction: importRuleset.instructions[remainingIndex],
                      status: "notExecuted",
                    }),
                  );
                }

                throw new ImportInstructionFailure(instructionResults);
              }

              break;
            }
          }

          instructionResults.push(
            new ImportInstructionResult({
              instruction,
              status: "succeeded",
            }),
          );
        }
      }, spec.businessDatabaseName);

      return new ImportReport({
        ruleset: importRuleset,
        instructionResults,
        committed: true,
      });
    } catch (error) {
      if (error instanceof ImportInstructionFailure) {
        return new ImportReport({
          ruleset: importRuleset,
          instructionResults: error.instructionResults,
          committed: false,
        });
      }

      // Transaction-level failure, including a failed commit.
      // Add a transactionError field to ImportReport if it does not
      // already have an appropriate place to represent this error.
      return new ImportReport({
        ruleset: importRuleset,
        instructionResults,
        committed: false,
        transactionError:
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error),
      });
    }
  }
}
