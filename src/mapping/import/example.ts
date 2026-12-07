import { json_value, property } from "../../ast/dsl.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import type { InlineColumnSpec } from "../../relational/Column.js";
import { SQL_VARCHAR } from "../../types/SqlType.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import { ImportEngine } from "./ImportEngine.js";
import { INSTRUCTION_TYPE } from "../instruction/Instruction.js";
import { Ruleset } from "../instruction/Ruleset.js";

export const exampleChainRegistry_ImportRuleset = (sql: PostgresInputBatch) => {
  return Ruleset.create({
    name: "Chain Registry Test Import",
  })
    .withInstruction({
      type: INSTRUCTION_TYPE.SQL,
      name: "Chain Directories",
      description:
        "Import all chain directories, which may be incomplete/stubs.",
      statements: [
        sql
          .createTable("Chains", [
            {
              name: "chainDirectoryName",
              type: SQL_VARCHAR,
              nullable: false,
            } as InlineColumnSpec,
          ])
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
      type: INSTRUCTION_TYPE.INFER,
      name: "Chain File Table",
      description: "A table of chain json files.",
      nodeType: "chainFile",
    })

    .withInstruction({
      type: INSTRUCTION_TYPE.INFER,
      name: "Assets table",
      description: "Use inference to create the Assets table",
      nodeType: "asset",
    })

    .withInstruction({
      type: INSTRUCTION_TYPE.INFER,
      name: "Default Asset Image table",
      description: "Use inference to create the Default Asset Image table",
      nodeType: "defaultAssetImage",
    });
};

export function runExampleImport(
  engineName: string = "DEFAULT",
  discoveryResults: DiscoveryResults,
  discoveryDatabaseName: string = "Discovery",
  businessDatabaseName: string = "Test Registry",
) {
  const report = ImportEngine.import({
    engine: EngineRegistry.getInstance().engine(engineName),
    discoveryResults,
    discoveryDatabaseName,
    businessDatabaseName,
    ruleset: exampleChainRegistry_ImportRuleset,
  });

  console.log(JSON.stringify(report, null, 2));
}
