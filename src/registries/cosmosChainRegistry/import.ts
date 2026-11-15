import { json_value, property } from "../../ast/dsl.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import type { InlineColumnSpec } from "../../relational/Column.js";
import { SQL_VARCHAR } from "../../types/SqlType.js";
import { ImportEngine } from "../../mapping/import/ImportEngine.js";
import { ImportRuleset } from "../../mapping/import/ImportRuleset.js";

export const chainRegistry_ImportRuleset = (sql: PostgresInputBatch) => {
  return ImportRuleset.create({
    name: "Chain Registry Import",
  })
    .withInstruction({
      name: "Chains Table",
      description: "Create the Chains Table.",
      statements: [
        sql
          .createTable("Chains", [
            {
              name: "chainDirectoryName",
              type: SQL_VARCHAR,
              nullable: false,
            } as InlineColumnSpec,
          ])
          // .as(
          //   sql.select("*")
          //     .from(table("discovery.chainDirectory").as("cd"))
          //     .join(
          //       sql.select("*")
          //         .from(table("discovery.chainFile").as("cf")),
          //     )
          //     .on(col("cd.resultId").eq("cf.parentResultId"))
          // ) // TODO
          .asStatement(),

        sql
          .insertInto("Chains", ["chainDirectoryName"])
          .select(
            sql
              .select([json_value(property("metadata"), "$.source.basename")])
              .from("discovery.chainDirectory"),
          )
          .asStatement(),
      ],
    })
    .withInstruction({
      name: "Delete assetlistFile__assets table",
      description:
        "Remove duplicate inferred assets table, since an explicit DiscoveryNode brings assets",
      statements: [sql.dropTable("assetlistFile__assets").asStatement()],
    });
};

export function runImport(
  engineName: string = "DEFAULT",
  discoveryDatabaseName: string = "Discovery",
  businessDatabaseName: string = "Cosmos Chain Registry",
) {
  const report = ImportEngine.import({
    engine: EngineRegistry.getInstance().engine(engineName),
    discoveryDatabaseName,
    businessDatabaseName,
    ruleset: chainRegistry_ImportRuleset,
  });

  console.log(JSON.stringify(report, null, 2));
}
