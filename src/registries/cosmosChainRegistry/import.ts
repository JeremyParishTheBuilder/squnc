import { and, col, json_value, property, table } from "../../ast/dsl.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import type { InlineColumnSpec } from "../../relational/Column.js";
import { SQL_BOOLEAN, SQL_VARCHAR } from "../../types/SqlType.js";
import { ImportEngine } from "../../mapping/import/ImportEngine.js";
import { ImportRuleset } from "../../mapping/import/ImportRuleset.js";

export const chainRegistry_ImportRuleset = (sql: PostgresInputBatch) => {
  return ImportRuleset.create({
    name: "Chain Registry Import",
  })
    .withInstruction({
      name: "Chains Table",
      description: "A table of chain directories, with the associated files' data where available.",
      statements: [
        sql
          .createTable("Chains")
          .as(
            sql.select("*")
              .from(table("chainFile")),
          )
          .asStatement(),

        // sql
        //   .createTable("Chains")
        //   .as(sql
        //     .select([
        //       json_value(property("metadata"), "$.source.basename").as("chainDirectoryName")
        //     ])
        //     .from(table("discovery.chainDirectory").as("dcd"))
        //     .join(table("discovery.chainFile").as("dcf"))
        //     .on(col("dcd.resultId").eq(col("dcf.parentResultId")))
        //     .join(table("chainFile").as("cf"))
        //     .on(col("dcf.identity").eq("cf.identity")),
        //   )
        //   .asStatement(),

        sql.alterTable("Chains")
          .addColumn(
            {
              name: "chainDirectoryName",
              type: SQL_VARCHAR,
              nullable: true,
            } as InlineColumnSpec,
          )
          .asStatement(),

        sql 
          .update(table("Chains").as("C"))
          .set({
            "chainDirectoryName": json_value(col("dcd.metadata"), "$.source.basename")
          })
          .from(
            table("discovery.chainDirectory").as("dcd")
          )
          .join(
            table("discovery.chainFile").as("dcf"),
          )
          .on(
            col("dcd.resultId").eq(
              col("dcf.parentResultId"),
            ),
          )
          .where(
            col("C.identity").eq(col("dcf.identity")),
          )
          .asStatement(),

        sql.alterTable("Chains")
          .addColumn(
            {
              name: "assetlistFileChainName",
              type: SQL_VARCHAR,
              nullable: true,
            } as InlineColumnSpec,
          )
          .asStatement(),

        // TODO skipChainSemanticValidation
        sql.alterTable("Chains")
          .addColumn(
            {
              name: "skipChainSemanticValidation",
              type: SQL_BOOLEAN,
              nullable: false,
              defaultValue: false
            } as InlineColumnSpec,
          )
          .asStatement(),

         sql.update("Chains")
          .set({"skipChainSemanticValidation": true})
          .where(col("chainDirectoryName").eq("_template"))
          .asStatement(),
          //---

        sql 
          .update(table("Chains").as("C"))
          .set({
            "assetlistFileChainName": col("af.chain_name")
          })
          .from( table("assetlistFile").as("af") )
          .join( table("discovery.assetlistFile").as("daf") )
          .on(
            col("af.identity").eq(
              col("daf.identity"),
            )
          )
          .join( table("discovery.chainDirectory").as("dcd") )
          .on(
            col("daf.parentResultId").eq(
              col("dcd.resultId")
            )
          )
          .join( table("discovery.chainFile").as("dcf") )
          .on(
            col("dcf.parentResultId").eq(
              col("dcd.resultId")
            )
          )
          .where(
            col("C.identity").eq(col("dcf.identity")),
          )
          .asStatement(),
      ],
    })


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
          .set({ ChainName: col("af.chain_name") })
          .from(table("assetlistFile").as("af"))
          .where(
            and(
              col("af.identity").eq(col("A.parentIdentity")),
              col("A.parentNodeType").eq("assetlistFile"),
            ),
          )
          .asStatement(),
      ],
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
