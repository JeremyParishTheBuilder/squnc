import { and, col, json_value, property, table } from "../../ast/dsl.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import type { InlineColumnSpec } from "../../relational/Column.js";
import { SQL_BOOLEAN, SQL_JSON, SQL_VARCHAR } from "../../types/SqlType.js";
import { ImportEngine } from "../../mapping/import/ImportEngine.js";
import { ImportRuleset } from "../../mapping/import/ImportRuleset.js";

export const chainRegistry_ImportRuleset = (sql: PostgresInputBatch) => {
  const engine = EngineRegistry.getInstance().engine();

  return (
    ImportRuleset.create({
      name: "Chain Registry Import",
    })

      .withInstruction({
        name: "Chain Directories Table",
        description: "A table of chain directories.",
        statements: [
          sql
            .createTable("ChainDirectories")
            .as(
              sql
                .select([
                  json_value(property("metadata"), "$.source.basename").as(
                    "chainDirectory__basename",
                  ),
                  property("identity"),
                ])
                .from(table("discovery.chainDirectory")),
            )
            .asStatement(),
        ],
      })

      .withInstruction({
        name: "assetlistFile parent IDs",
        description:
          "The assetlistFile table needs parentIdentity and parentNodeType for futurte join with it's chainDirectory.",
        statements: [
          sql
            .alterTable("assetlistFile")
            .addColumn({
              name: "assetlistFile__parentNodeType",
              type: SQL_VARCHAR,
              nullable: false,
              defaultValue: "chainDirectory",
            })
            .asStatement(),

          sql
            .alterTable("assetlistFile")
            .addColumn({
              name: "assetlistFile__parentIdentity",
              type: SQL_JSON,
              nullable: true,
              defaultValue: null,
            })
            .asStatement(),

          sql
            .update(table("assetlistFile").as("af"))
            .set({ parentIdentity: "dcd.identity" })
            .from(table("discovery.assetlistFile").as("daf"))
            .join(table("discovery.chainDirectory").as("dcd"))
            .on(col("dcd.resultId").eq(col("daf.parentResultId")))
            .where(col("af.identity").eq("daf.identity"))
            .asStatement(),

          // sql
          //   .update(table("assetlistFile").as("af"))
          //   .set({"parentIdentity": "dcd.identity"})
          //   .from(sql
          //     .select("*")
          //     .from(table("discovery.assetlistFile").as("daf"))
          //     .join(table("discovery.chainDirectory").as("dcd"))
          //     .on(col("dcd.resultId").eq(col("daf.parentResultId")))
          //   )
          //   .where(col("af.identity").eq("daf.identity"))
          //   .asStatement(),
        ],
        // .concat([
        //   ...engine.databases.requireByName("Cosmos Chain Registry")
        //     .tables.requireByName("assetlistFile")
        //     .columns.requireByName("identity").data
        //   ].flatMap((value) =>  //bad method--should be a single update statement with an expression
        //     sql.update("assetlistFile")
        //     .set({
        //       "assetlistFile__parentIdentity": Array.isArray(value)
        //         ? value.slice(0, -1)
        //         : value
        //     })
        //     .asStatement(),
        //   ),
        // )
      })

      .withInstruction({
        name: "chainFile parent IDs",
        description:
          "The chainFile table needs parentIdentity and parentNodeType for futurte join with it's chainDirectory.",
        statements: [
          sql
            .alterTable("chainFile")
            .addColumn({
              name: "chainFile__parentNodeType",
              type: SQL_VARCHAR,
              nullable: false,
              defaultValue: "chainDirectory",
            })
            .asStatement(),

          sql
            .alterTable("chainFile")
            .addColumn({
              name: "chainFile__parentIdentity",
              type: SQL_JSON,
              nullable: true,
              defaultValue: null, // allowing expression for default value would be very useful here.
              //defaultValue: col("identity").pop()?? don't have js array expressions, though
            })
            .asStatement(),
        ],
      })

      .withInstruction({
        name: "Prefix assetlistFile columns",
        description:
          "assetlistFile will be joined into Chains, and we want to keep the relation name as a prefix.",
        statements: [
          ...engine.databases
            .requireByName("Cosmos Chain Registry")
            .tables.requireByName("assetlistFile")
            .columns.values(),
        ].flatMap((column) =>
          sql
            .alterTable("assetlistFile")
            .renameColumn(column.name)
            .to("assetlistFile__" + column.name)
            .asStatement(),
        ),
      })

      .withInstruction({
        name: "Prefix chainFile columns",
        description:
          "chainFile will be joined into Chains, and we want to keep the relation name as a prefix.",
        statements: [
          ...engine.databases
            .requireByName("Cosmos Chain Registry")
            .tables.requireByName("chainFile")
            .columns.values(),
        ].flatMap((column) =>
          sql
            .alterTable("chainFile")
            .renameColumn(column.name)
            .to("chainFile__" + column.name)
            .asStatement(),
        ),
      })

      .withInstruction({
        name: "Create Chains Table",
        description:
          "A table of Chains: each chain directory, with the associated files' data where available.",
        statements: [
          sql
            .createTable("Chains")
            .as(
              sql
                .select("*")
                .from(table("ChainDirectories").as("cd"))
                .leftJoin(table("chainFile").as("cf"))
                .on(col("cf.chainFile__parentIdentity").eq(col("cd.identity"))),
              //.leftJoin(table("assetlistFile").as("af"))
              //.on( col("af.assetlistFile__parentIdentity").eq(col("cd.identity")) ),
            )
            .asStatement(),
        ],
      })

      .withInstruction({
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
      //---

      // sql
      //   .alterTable("Chains")
      //   .addColumn({
      //     name: "chainDirectoryName",
      //     type: SQL_VARCHAR,
      //     nullable: true,
      //   } as InlineColumnSpec)
      //   .asStatement(),

      // sql
      //   .update(table("Chains").as("C"))
      //   .set({
      //     chainDirectoryName: json_value(
      //       col("dcd.metadata"),
      //       "$.source.basename",
      //     ),
      //   })
      //   .from(table("discovery.chainDirectory").as("dcd"))
      //   .join(table("discovery.chainFile").as("dcf"))
      //   .on(col("dcd.resultId").eq(col("dcf.parentResultId")))
      //   .where(col("C.identity").eq(col("dcf.identity")))
      //   .asStatement(),

      // sql
      //   .alterTable("Chains")
      //   .addColumn({
      //     name: "assetlistFileChainName",
      //     type: SQL_VARCHAR,
      //     nullable: true,
      //   } as InlineColumnSpec)
      //   .asStatement(),

      // sql
      //   .update(table("Chains").as("C"))
      //   .set({
      //     assetlistFileChainName: col("af.chain_name"),
      //   })
      //   .from(table("assetlistFile").as("af"))
      //   .join(table("discovery.assetlistFile").as("daf"))
      //   .on(col("af.identity").eq(col("daf.identity")))
      //   .join(table("discovery.chainDirectory").as("dcd"))
      //   .on(col("daf.parentResultId").eq(col("dcd.resultId")))
      //   .join(table("discovery.chainFile").as("dcf"))
      //   .on(col("dcf.parentResultId").eq(col("dcd.resultId")))
      //   .where(col("C.identity").eq(col("dcf.identity")))
      //   .asStatement(),

      // .withInstruction({
      //   name: "Chains Table",
      //   description: "Create the Chains Table.",
      //   statements: [
      //     sql
      //       .createTable("Chains", [
      //         {
      //           name: "chainDirectoryName",
      //           type: SQL_VARCHAR,
      //           nullable: false,
      //         } as InlineColumnSpec,
      //       ])
      //       // .as(
      //       //   sql.select("*")
      //       //     .from(table("discovery.chainDirectory").as("cd"))
      //       //     .join(
      //       //       sql.select("*")
      //       //         .from(table("discovery.chainFile").as("cf")),
      //       //     )
      //       //     .on(col("cd.resultId").eq("cf.parentResultId"))
      //       // ) // TODO
      //       .asStatement(),

      //     sql
      //       .insertInto("Chains", ["chainDirectoryName"])
      //       .select(
      //         sql
      //           .select([json_value(property("metadata"), "$.source.basename")])
      //           .from("discovery.chainDirectory"),
      //       )
      //       .asStatement(),
      //   ],
      // })

      // .withInstruction({
      //   name: "Chains Table",
      //   description: "Create the Chains table from chainDirectory and chainFile discovery results.",
      //   statements: [
      //     sql
      //       .createTable("Chains", [
      //         {
      //           name: "chainDirectoryName",
      //           type: SQL_VARCHAR,
      //           nullable: false,
      //         } as InlineColumnSpec,
      //         {
      //           name: "chainName",
      //           type: SQL_VARCHAR,
      //           nullable: true,
      //         } as InlineColumnSpec,
      //       ])
      //       .asStatement(),

      //     sql
      //       .insertInto("Chains", [
      //         "chainDirectoryName",
      //         "chainName",
      //       ])
      //       .select(
      //         sql
      //           .select([
      //             json_value(
      //               col("cd.metadata"),
      //               "$.source.basename",
      //             ),
      //             json_value(
      //               col("cf.value"),
      //               "$.chain_name",
      //             ),
      //           ])
      //           .from(table("discovery.chainDirectory").as("cd"))
      //           .join(table("discovery.chainFile").as("cf"))
      //           .on(
      //             col("cf.parentResultId").eq(
      //               col("cd.resultId"),
      //             ),
      //           ),
      //       )
      //       .asStatement(),
      //   ],
      // })

      .withInstruction({
        name: "Add chain name to assets",
        description:
          "Assets will need to be able to reference their chain name for multiple validation rules",
        statements: [
          sql
            .alterTable("assetlistFile__assets")
            .addColumn({
              name: "ChainName",
              type: SQL_VARCHAR,
              nullable: true,
            })
            .asStatement(),

          sql
            .update(table("assetlistFile__assets").as("A"))
            .set({
              ChainName: col("af.assetlistFile__chain_name"),
            })
            .from(table("assetlistFile").as("af"))
            .where(
              and(
                col("af.assetlistFile__identity").eq(col("A.parentIdentity")),
                col("A.parentNodeType").eq("assetlistFile"),
              ),
            )
            .asStatement(),
        ],
      })
  );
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
