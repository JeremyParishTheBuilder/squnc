import { EngineRegistry } from "../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../input/PostgresInputBatch.js";
import { col, and, or } from "../ast/dsl.js";
import { ValidationEngine } from "./ValidationEngine.js";
import { Ruleset } from "../mapping/instruction/Ruleset.js";
import { INSTRUCTION_TYPE } from "../mapping/instruction/Instruction.js";

export const exampleChainRegistry_ValidationRuleset = (
  sql: PostgresInputBatch,
) => {
  return Ruleset.create({
    name: "Chain Registry Test Validation",
  })
    .withInstruction({
      type: INSTRUCTION_TYPE.SQL,
      name: "ChainName Uniqueness",
      description: "Each chain_name must be unique",
      statements: [
        sql
          .alterTable("Chains")
          .addConstraint("ChainNameUnique")
          .unique(["ChainDirectory.ChainDirectoryName"])
          .asConstraintStatement(),
      ],
    })
    .withInstruction({
      type: INSTRUCTION_TYPE.SQL,
      name: "ChainName Consistency",
      description: "Chain Name must be consistent throughout associated files",
      statements: [
        sql
          .alterTable("Chains")
          .addConstraint("ChainDirectoryNameMatchesChainFile")
          .check(
            and(
              or(
                col("ChainFile.ChainName").isNotNull(),
                col("ChainFile.ChainName").eq(
                  col("ChainDirectory.ChainDirectoryName"),
                ),
              ),
              or(
                col("AssetlistFile.ChainName").isNull(),
                col("AssetlistFile.ChainName").eq(
                  col("ChainDirectory.ChainDirectoryName"),
                ),
              ),
            ),
          )
          .asConstraintStatement(),
      ],
    });
};

export function runExampleValidation(
  engineName?: string,
  databaseName?: string,
) {
  const report = ValidationEngine.validate({
    engine: EngineRegistry.getInstance().engine(engineName),
    databaseName: databaseName ?? "Test Registry",
    ruleset: exampleChainRegistry_ValidationRuleset,
  });

  console.log(`${report.failedInstructions.length} validation rules failed`);

  console.log(JSON.stringify(report, null, 2));
}
