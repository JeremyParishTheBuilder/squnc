import { col, json_value, table } from "../../ast/dsl.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import type { InlineColumnSpec } from "../../relational/Column.js";
import { SQL_BOOLEAN, SQL_VARCHAR } from "../../types/SqlType.js";
import { ImportEngine } from "../../mapping/import/ImportEngine.js";
import { ImportRuleset } from "../../mapping/import/ImportRuleset.js";
import { IMPORT_INSTRUCTION_TYPE } from "../../mapping/import/ImportInstruction.js";
import type { DiscoveryResults } from "../../mapping/discovery/DiscoveryResults.js";

export const chainRegistry_ImportRuleset = (sql: PostgresInputBatch) => {
  return ImportRuleset.create({
    name: "Chain Registry Import",
  })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.INFER,
      name: "Chain Directory Table",
      description: "A table of chain directories.",
      nodeType: "chainDirectory",
      options: {
        prefixColumns: "chainDirectory__",
      },
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.INFER,
      name: "Chain File Table",
      description: "A table of chain json files.",
      nodeType: "chainFile",
      options: {
        prefixColumns: "chainFile__",
      },
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.INFER,
      name: "Assetlist File Table",
      description: "A table of assetlist json files.",
      nodeType: "assetlistFile",
      options: {
        prefixColumns: "assetlistFile__",
        exclude: ["assets"],
      },
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.SQL,
      name: "Chain Directory Name",
      description: "Add Directory Name (basename) to ChainDirectory.",
      statements: [
        sql
          .alterTable("chainDirectory")
          .addColumn({
            name: "chainDirectory__basename",
            type: SQL_VARCHAR,
            nullable: true,
          })
          .asStatement(),

        sql
          .update(table("chainDirectory").as("cd"))
          .set({
            chainDirectory__basename: json_value(
              col("dcd.metadata"),
              "$.source.basename",
            ),
          })
          .from(table("discovery.chainDirectory").as("dcd"))
          .where(col("cd.chainDirectory__resultId").eq(col("dcd.resultId")))
          .asStatement(),
      ],
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.SQL,
      name: "Create Chains Table",
      description:
        "A table of Chains: each chain directory, with the associated files' data where available.",
      statements: [
        sql
          .createTable("Chains")
          .as(
            sql
              .select("*")
              .from(table("chainDirectory").as("cd"))
              .leftJoin(table("chainFile").as("cf"))
              .on(
                col("cf.chainFile__parentResultId").eq(
                  col("cd.chainDirectory__resultId"),
                ),
              )
              .leftJoin(table("assetlistFile").as("af"))
              .on(
                col("af.assetlistFile__parentResultId").eq(
                  col("cd.chainDirectory__resultId"),
                ),
              ),
          )
          .asStatement(),
      ],
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.SQL,
      name: "Skip Chain Semantic Validation Indicator",
      description:
        "Indicate to skip chain semantic validation on dummy tables.",
      statements: [
        sql
          .alterTable("Chains")
          .addColumn({
            name: "skipChainSemanticValidation",
            type: SQL_BOOLEAN,
            nullable: true,
            defaultValue: false,
          } as InlineColumnSpec)
          .asStatement(),

        sql
          .update("Chains")
          .set({ skipChainSemanticValidation: true })
          .where(col("chainDirectory__basename").eq("_template"))
          .asStatement(),
      ],
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.INFER,
      name: "Assets table",
      description: "Use inference to create the Assets table",
      nodeType: "asset",
    })

    .withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.SQL,
      name: "Add chain name to assets",
      description:
        "Assets will need to be able to reference their chain name for multiple validation rules",
      statements: [
        sql
          .alterTable("asset")
          .addColumn({
            name: "chain_name",
            type: SQL_VARCHAR,
            nullable: true,
          })
          .asStatement(),

        sql
          .update(table("asset").as("A"))
          .set({
            chain_name: col("af.assetlistFile__chain_name"),
          })
          .from(table("discovery.assetsArray").as("daa"))
          .join(table("assetlistFile").as("af"))
          .on(col("af.assetlistFile__resultId").eq(col("daa.parentResultId")))
          .where(col("daa.resultId").eq(col("A.parentResultId")))
          .asStatement(),
      ],
    });
};

export function runImport(
  engineName: string = "DEFAULT",
  discoveryResults: DiscoveryResults,
  discoveryDatabaseName: string = "Discovery",
  businessDatabaseName: string = "Cosmos Chain Registry",
) {
  const report = ImportEngine.import({
    engine: EngineRegistry.getInstance().engine(engineName),
    discoveryResults,
    discoveryDatabaseName,
    businessDatabaseName,
    ruleset: chainRegistry_ImportRuleset,
  });

  console.log(JSON.stringify(report, null, 2));
}
