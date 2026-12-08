import { col, concat, json_value, or, table, val } from "../../ast/dsl.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import { SQL_BOOLEAN, SQL_VARCHAR } from "../../types/SqlType.js";
import { ImportEngine } from "../../mapping/import/ImportEngine.js";
import { Ruleset } from "../../mapping/instruction/Ruleset.js";
import { INSTRUCTION_TYPE } from "../../mapping/instruction/Instruction.js";
import type { DiscoveryResults } from "../../mapping/discovery/DiscoveryResults.js";

export const chainRegistry_ImportRuleset = (sql: PostgresInputBatch) => {
  return (
    Ruleset.create({
      name: "Chain Registry Import",
    })

      .withInstruction({
        type: INSTRUCTION_TYPE.INFER,
        name: "Chain Directory Table",
        description: "A table of chain directories.",
        nodeType: "chainDirectory",
        options: {
          prefixColumns: "chainDirectory__",
        },
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.INFER,
        name: "Chain File Table",
        description: "A table of chain json files.",
        nodeType: "chainFile",
        options: {
          prefixColumns: "chainFile__",
          includeCaptures: true,
        },
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.INFER,
        name: "Assetlist File Table",
        description: "A table of assetlist json files.",
        nodeType: "assetlistFile",
        options: {
          prefixColumns: "assetlistFile__",
          exclude: ["assets"],
        },
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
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
        type: INSTRUCTION_TYPE.SQL,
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
        type: INSTRUCTION_TYPE.INFER,
        name: "Assets table",
        description: "Use inference to create the Assets table",
        nodeType: "asset",
        options: {
          includeCaptures: true,
        },
      })

      // TODO, don't need this anymore since capture 'chain' alreadt has the chain name
      // .withInstruction({
      //   type: INSTRUCTION_TYPE.SQL,
      //   name: "Add chain name to assets",
      //   description:
      //     "Assets will need to be able to reference their chain name for multiple validation rules",
      //   statements: [
      //     sql
      //       .alterTable("asset")
      //       .addColumn({
      //         name: "chain_name",
      //         type: SQL_VARCHAR,
      //         nullable: true,
      //       })
      //       .asStatement(),

      //     sql
      //       .update(table("asset").as("A"))
      //       .set({
      //         chain_name: col("af.assetlistFile__chain_name"),
      //       })
      //       .from(table("discovery.assetsArray").as("daa"))
      //       .join(table("assetlistFile").as("af"))
      //       .on(col("af.assetlistFile__resultId").eq(col("daa.parentResultId")))
      //       .where(col("daa.resultId").eq(col("A.parentResultId")))
      //       .asStatement(),
      //   ],
      // })

      // TODO, don't need this anymore since owner is a capture
      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Add owner column to asset images",
        description: "Asset images should have an owner column",
        statements: [
          sql
            .alterTable("asset__images")
            .addColumn({
              name: "owner",
              type: SQL_VARCHAR,
              nullable: true,
            })
            .asStatement(),

          // sql
          //   .update(table("asset__images").as("ai"))
          //   .set({
          //     owner: concat(
          //       val("Asset:"),
          //       col("A.chain_name"),
          //       val(":"),
          //       col("A.base"),
          //     ),
          //   })
          //   .from(table("asset").as("A"))
          //   .where(col("A.identity").eq(col("ai.parentIdentity")))
          //   .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Add logo URIs to asset images",
        description:
          "The images specifed as logo_URIs should be identified as the logo",
        statements: [
          sql
            .alterTable("asset__images")
            .addColumn({
              name: "logo",
              type: SQL_BOOLEAN,
              nullable: true,
            })
            .asStatement(),

          sql
            .update("asset__images")
            .set({
              logo: false,
            })
            .asStatement(),

          sql
            .alterTable("asset__images")
            .alterColumn("identity")
            .dropNotNull()
            .asStatement(),

          sql
            .insertInto(table("asset__images"), [
              "parentIdentity",
              "parentNodeType",
              "png",
              "svg",
              "owner",
              "logo",
            ])
            .select(
              sql
                .select([
                  col("A.identity"),
                  val("asset"),
                  col("A.logo_URIs__png"),
                  col("A.logo_URIs__svg"),
                  col("A.owner"),
                  // concat(
                  //   val("Asset:"),
                  //   col("A.chain_name"),
                  //   val(":"),
                  //   col("A.base"),
                  // ), // TODO
                  val(true),
                ])
                .from(table("asset").as("A"))
                .where(
                  or(
                    col("A.logo_URIs__png").isNotNull(),
                    col("A.logo_URIs__svg").isNotNull(),
                  ),
                ),
            )
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Specify default asset image",
        description: "Asset images should have an owner column",
        statements: [
          sql
            .alterTable("asset__images")
            .addColumn({
              name: "isDefault",
              type: SQL_BOOLEAN,
              nullable: true,
            })
            .asStatement(),

          sql
            .update("asset__images")
            .set({
              isDefault: false,
            })
            .asStatement(),

          sql
            .update(table("asset__images"))
            .set({
              isDefault: true,
            })
            .where(col("arrayIndex").eq(0))
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Add owner to chain file",
        description:
          "Chain images will need an owner column, so we define it in the chainFile table",
        statements: [
          sql
            .alterTable("chainFile")
            .addColumn({
              name: "chainFile__owner",
              type: SQL_VARCHAR,
              nullable: true,
            })
            .asStatement(),

          sql
            .update(table("chainFile"))
            .set({
              chainFile__owner: concat(
                val("Chain:"),
                col("chainFile__chain_name"),
              ),
            })
            .asStatement(),

          sql
            .alterTable("chainFile")
            .alterColumn("chainFile__owner")
            .setNotNull()
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Add owner to chain images",
        description: "Chain images should have an owner column",
        statements: [
          sql
            .alterTable("chainFile__images")
            .addColumn({
              name: "owner",
              type: SQL_VARCHAR,
              nullable: true,
            })
            .asStatement(),

          sql
            .update(table("chainFile__images").as("cfi"))
            .set({
              owner: col("cf.chainFile__owner"),
            })
            .from(table("chainFile").as("cf"))
            .where(
              col("cf.chainFile__identity").eq(
                col("cfi.chainFile__parentIdentity"),
              ),
            )
            .asStatement(),

          sql
            .alterTable("chainFile__images")
            .alterColumn("owner")
            .setNotNull()
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Add logo URIs to chain images",
        description:
          "The images specifed as logo_URIs should be identified as the logo",
        statements: [
          sql
            .alterTable("chainFile__images")
            .addColumn({
              name: "logo",
              type: SQL_BOOLEAN,
              nullable: true,
            })
            .asStatement(),

          sql
            .update("chainFile__images")
            .set({
              logo: false,
            })
            .asStatement(),

          sql
            .alterTable("chainFile__images")
            .alterColumn("chainFile__identity")
            .dropNotNull()
            .asStatement(),

          sql
            .insertInto(table("chainFile__images"), [
              "chainFile__parentIdentity",
              "chainFile__parentNodeType",
              "chainFile__png",
              "chainFile__svg",
              "owner",
              "logo",
            ])
            .select(
              sql
                .select([
                  col("cf.chainFile__identity"),
                  val("chainFile"),
                  col("cf.chainFile__logo_URIs__png"),
                  col("cf.chainFile__logo_URIs__svg"),
                  col("cf.chainFile__owner"),
                  val(true),
                ])
                .from(table("chainFile").as("cf"))
                .where(
                  or(
                    col("cf.chainFile__logo_URIs__png").isNotNull(),
                    col("cf.chainFile__logo_URIs__svg").isNotNull(),
                  ),
                ),
            )
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Specify default chain image",
        description: "Chain images should have an owner column",
        statements: [
          sql
            .alterTable("chainFile__images")
            .addColumn({
              name: "isDefault",
              type: SQL_BOOLEAN,
              nullable: true,
            })
            .asStatement(),

          sql
            .update("chainFile__images")
            .set({
              isDefault: false,
            })
            .asStatement(),

          sql
            .update(table("chainFile__images"))
            .set({
              isDefault: true,
            })
            .where(col("chainFile__arrayIndex").eq(0))
            .asStatement(),
        ],
      })

      .withInstruction({
        type: INSTRUCTION_TYPE.SQL,
        name: "Images table",
        description:
          "Create a combined images table from chain images and asset images",
        statements: [
          sql
            .createTable("Images")
            .as(
              sql
                .select([
                  col("owner"),
                  col("png"),
                  col("svg"),
                  col("logo"),
                  col("isDefault"),
                  col("arrayIndex"),
                ])
                .from(table("asset__images"))
                .unionAll(
                  sql
                    .select([
                      col("owner"),
                      col("chainFile__png"),
                      col("chainFile__svg"),
                      col("logo"),
                      col("isDefault"),
                      col("chainFile__arrayIndex"),
                    ])
                    .from(table("chainFile__images")),
                ),
            )
            .asStatement(),
        ],
      })
  );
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
