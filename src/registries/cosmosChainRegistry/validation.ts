import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import { col, and, or } from "../../ast/dsl.js";
import { ValidationEngine } from "../../validation/ValidationEngine.js";
import { ValidationRuleset } from "../../validation/ValidationRuleset.js";

export const chainRegistry_ValidationRuleset = (sql: PostgresInputBatch) => {
  return (
    ValidationRuleset.create({
      name: "Chain Registry Validation",
    })
      // .withRule({
      //   name: "Setup ChainSemanticValidation table",
      //   description: "Only some chains qualify for semantic validation",
      //   statements: [
      //     sql
      //       .createTable("ChainSemanticValidation")
      //       .as(sql
      //         .select("*")
      //         .from("Chains")
      //         .where(col("skipChainSemanticValidation").eq(true))
      //       )
      //       .asConstraintStatement(),
      //   ],
      // })
      //TODO investigate adding a setup step.

      .withRule({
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

      .withRule({
        name: "ChainName Consistency",
        description:
          "Chain Name must be consistent throughout associated files",
        statements: [
          sql
            .alterTable("Chains")
            .addConstraint("ChainDirectoryNameMatchesChainFile")
            .check(
              or(
                col("skipChainSemanticValidation").eq(true), // TODO, temp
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
              ),
            )
            .asConstraintStatement(),
        ],
      })

    //assets
    // .withRule({
    //   name: "Asset Base denom Uniqueness",
    //   description:
    //     "Asset base denoms must be unique within its chain's assetlist",
    //   statements: [
    //     sql
    //       .alterTable("Asset")
    //       .addConstraint("BaseDenomUnique")
    //       .unique(["base", "Chain.ChainName"])
    //       .asConstraintStatement(),
    //   ],
    // })
  );
};

export function runValidation(engineName?: string, databaseName?: string) {
  const report = ValidationEngine.validate({
    engine: EngineRegistry.getInstance().engine(engineName),
    databaseName: databaseName ?? "Cosmos Chain Registry",
    ruleset: chainRegistry_ValidationRuleset,
  });

  console.log(`${report.failedRules.length} validation rules failed`);

  console.log(JSON.stringify(report, null, 2));
}
