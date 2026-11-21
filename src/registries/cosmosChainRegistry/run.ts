import { col } from "../../ast/dsl.js";
import { Dialect } from "../../dialect/Dialect.js";
import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import { runMappingOrchestration } from "./mapping.js";
import { runValidation } from "./validation.js";

export const chainRegistry_Mapping = () => {
  console.log("Running src/registries/cosmosChainRegsitry/run.ts:");

  const registry = EngineRegistry.getInstance();
  registry.newEngine("DEFAULT", Dialect.Postgres);

  runMappingOrchestration("DEFAULT", "Cosmos Chain Registry", "Discovery");

  // TEST QUERY
  const sql = registry.engine("DEFAULT").input() as PostgresInputBatch;

  // LIST OF DATABASE NAMES:
  //console.log(registry.engine("DEFAULT").databases.databases);

  sql.useDatabase("Discovery").execute();

  // LIST OF DISCOVERY TABLE NAMES:
  console.log("Discovery Table Names:");
  const discoveryDatabase = registry
    .engine("DEFAULT")
    .databases.databases.requireByName("Discovery");
  for (const table of discoveryDatabase.tables.values()) {
    console.log(table.name);
  }
  // const result = sql.select("*").from("assets").fetch();
  // for (const row of result.rows) {
  //   console.log(row.values);
  // }

  sql.useDatabase("Cosmos Chain Registry").execute();

  // LIST OF BUSINESS TABLE NAMES:
  console.log("Inferred Business Table Names:");
  const cosmosChainRegistryDatabase = registry
    .engine("DEFAULT")
    .databases.databases.requireByName("Cosmos chain Registry");
  for (const table of cosmosChainRegistryDatabase.tables.values()) {
    console.log(table.name);
  }

  // SHOW Chains columns
  const chains = sql
    .select("*")
    .from("Chains")
    .where(col("chainDirectoryName").eq("cosmoshub"))
    .fetch();
  console.log(chains!.columns);
  console.log(chains!.rows.map((r) => r.values));

  // SHOW ATOM
  // const assets = sql
  //   .select("*")
  //   .from("assetlistFile__assets")
  //   .where(col("base").eq("uatom"))
  //   .fetch();
  // console.log(assets!.columns);
  // console.log(assets!.rows.map((r) => r.values));

  // console.log("chains:");
  // const chainsQueryResult = sql.select("*").from("Chains").execute();
  // console.log(chainsQueryResult!.columns);
  // console.log(chainsQueryResult!.rows);

  // SHOW KEY ALGOS
  // console.log("key algos:");
  // const chainFile__key_algos = sql
  //   .select("*")
  //   .from("chainFile__key_algos")
  //   .execute();
  // console.log(chainFile__key_algos!.columns);
  //console.log(chainFile__key_algos!.rows.map(r => r.values));

  runValidation();
};
