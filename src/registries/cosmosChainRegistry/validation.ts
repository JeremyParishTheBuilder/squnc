import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import { col, and, or } from "../../ast/dsl.js";
import { ValidationEngine } from "../../validation/ValidationEngine.js";
import { INSTRUCTION_TYPE } from "../../mapping/instruction/Instruction.js";
import { Ruleset } from "../../mapping/instruction/Ruleset.js";

export const chainRegistry_ValidationRuleset = (sql: PostgresInputBatch) => {
  return (
    Ruleset.create({
      name: "Chain Registry Validation",
    })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "ChainName Uniqueness",
        description: "Each chain_name must be unique",
        statements: [
          sql
            .alterTable("Chains")
            .addConstraint("ChainNameUnique")
            .unique(["chainDirectory__basename"])
            .asConstraintStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Prepare Structural and Semantic Chains",
        description:
          "Create a new table StructuralChains for validating non-semantic Chains like examples and templates, as well as filter Chains for semantic chains only",
        statements: [
          // leave all chain directories as 'structural chains'
          sql
            .createTable("StructuralChains")
            .as(sql.select("*").from("Chains"))
            .asStatement(),

          // then filter the original 'Chains' table to semantic Chains only
          sql
            .deleteFrom("Chains")
            .where(col("chainDirectory__basename").eq("_template"))
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "ChainName Consistency",
        description:
          "Chain Name must be consistent throughout associated files",
        statements: [
          sql
            .alterTable("Chains")
            .addConstraint("ChainDirectoryNameMatchesChainFile")
            .check(
              and(
                or(
                  col("chainFile__chain_name").isNull(),
                  col("chainFile__chain_name").eq(
                    col("chainDirectory__basename"),
                  ),
                ),
                or(
                  col("assetlistFile__chain_name").isNull(),
                  col("assetlistFile__chain_name").eq(
                    col("chainDirectory__basename"),
                  ),
                ),
              ),
            )
            .asConstraintStatement(),
        ],
      })

      // assets (should I have a separate ruleset page for focusing on assets?)
      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Asset Base denom Uniqueness",
        description:
          "Asset base denoms must be unique within its chain's assetlist",
        statements: [
          sql
            .alterTable("Asset")
            .addConstraint("BaseDenomUnique")
            .unique(["base", "chain_name"])
            .asConstraintStatement(),
        ],
      })
  );
};

export function runValidation(engineName?: string, databaseName?: string) {
  const report = ValidationEngine.validate({
    engine: EngineRegistry.getInstance().engine(engineName),
    databaseName: databaseName ?? "Cosmos Chain Registry",
    ruleset: chainRegistry_ValidationRuleset,
  });

  console.log(`${report.failedInstructions.length} validation rules failed`);

  console.log(JSON.stringify(report, null, 2));
}
