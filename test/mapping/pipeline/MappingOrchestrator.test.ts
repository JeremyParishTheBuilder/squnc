import { describe, expect, it } from "vitest";
import type { PostgresInputBatch } from "../../../src/input/PostgresInputBatch.js";
import { EngineRegistry } from "../../../src/engine/EngineRegistry.js";
import { Dialect } from "../../../src/dialect/Dialect.js";
import { MappingOrchestrator } from "../../../src/mapping/pipeline/MappingOrchestrator.js";
import { exampleChainRegistry_DiscoveryDefinition } from "../../../src/mapping/discovery/example.js";
import { exampleChainRegistry_ImportRuleset } from "../../../src/mapping/import/example.js";
import { SQL_VARCHAR } from "../../../src/types/SqlType.ts";
import type { InlineColumnSpec } from "../../../src/relational/Column.js";
import { Ruleset } from "../../../src/mapping/instruction/Ruleset.ts";
import { col } from "../../../src/ast/dsl.ts";
import { INSTRUCTION_TYPE } from "../../../src/mapping/instruction/Instruction.ts";

describe("MappingOrchestrator", () => {
  it("discovers the test registry and imports chain directory names", () => {
    const engineName = "MAPPING_ORCHESTRATOR_TEST";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const mapping = new MappingOrchestrator();

    const discoveryRoot = exampleChainRegistry_DiscoveryDefinition();

    const discoveryResults = mapping.discovery(discoveryRoot);

    const report = mapping.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: "Test Registry",
      ruleset: exampleChainRegistry_ImportRuleset,
    });

    expect(report.completed).toBe(true);
    expect(report.committed).toBe(true);
    expect(report.instructionResults.map((result) => result.status)).toEqual([
      "executed",
      "executed",
      "executed",
      "executed",
    ]);

    const sql = engine.input() as PostgresInputBatch;

    sql.useDatabase("test registry").execute();

    const result = sql.select("*").from("Chains").execute();

    const chainNames = result!.rows
      .map((row) => row.values[0] as string)
      .sort();

    expect(chainNames).toEqual([
      "akash",
      "cosmoshub",
      "ethereum",
      "ethereumtestnet",
      "osmosis",
      "osmosistestnet",
    ]);
  });

  it("reports an import instruction failure", () => {
    const engineName = "MAPPING_IMPORT_FAILURE_TEST";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const sql = engine.input() as PostgresInputBatch;

    sql.createDatabase("Test Registry").execute();
    sql.useDatabase("test registry").execute();

    sql
      .createTable("Existing", [
        {
          name: "name",
          type: SQL_VARCHAR,
          nullable: false,
        } as InlineColumnSpec,
      ])
      .execute();

    const mapping = new MappingOrchestrator();
    mapping.discovery(exampleChainRegistry_DiscoveryDefinition());

    const report = mapping.import<PostgresInputBatch>({
      engine,
      businessDatabaseName: "Test Registry",
      ruleset: (sql) =>
        Ruleset.create({
          name: "Intentional Import Failure",
        }).withInstruction({
          type: INSTRUCTION_TYPE.SQL,
          name: "Create Existing Table",
          statements: [
            sql
              .createTable("Existing", [
                {
                  name: "name",
                  type: SQL_VARCHAR,
                  nullable: false,
                } as InlineColumnSpec,
              ])
              .asStatement(),
          ],
        }),
    });

    expect(report.completed).toBe(false);
    expect(report.committed).toBe(false);
    expect(report.instructionResults).toHaveLength(1);
    expect(report.instructionResults[0].status).toBe("executed");
    expect(report.instructionResults[0].failedStatementIndex).toBe(0);
  });

  it("rolls back changes made by earlier successful instructions", () => {
    const engineName = "MAPPING_IMPORT_ROLLBACK_TEST";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const sql = engine.input() as PostgresInputBatch;

    sql.createDatabase("Test Registry").execute();
    sql.useDatabase("test registry").execute();

    sql
      .createTable("Existing", [
        {
          name: "name",
          type: SQL_VARCHAR,
          nullable: false,
        } as InlineColumnSpec,
      ])
      .execute();

    const mapping = new MappingOrchestrator();
    mapping.discovery(exampleChainRegistry_DiscoveryDefinition());

    const report = mapping.import<PostgresInputBatch>({
      engine,
      businessDatabaseName: "Test Registry",
      ruleset: (sql) =>
        Ruleset.create({
          name: "Import Rollback Test",
        })
          .withInstruction({
            type: INSTRUCTION_TYPE.SQL,
            name: "Create Temporary Table",
            statements: [
              sql
                .createTable("Temporary", [
                  {
                    name: "name",
                    type: SQL_VARCHAR,
                    nullable: false,
                  } as InlineColumnSpec,
                ])
                .asStatement(),
            ],
          })
          .withInstruction({
            type: INSTRUCTION_TYPE.SQL,
            name: "Fail On Existing Table",
            statements: [
              sql
                .createTable("Existing", [
                  {
                    name: "name",
                    type: SQL_VARCHAR,
                    nullable: false,
                  } as InlineColumnSpec,
                ])
                .asStatement(),
            ],
          }),
    });

    expect(report.completed).toBe(false);
    expect(report.committed).toBe(false);
    expect(report.instructionResults.map((result) => result.status)).toEqual([
      "executed",
      "executed",
    ]);

    const query = engine.input() as PostgresInputBatch;
    query.useDatabase("test registry").execute();

    expect(() => query.select("*").from("Temporary").execute()).toThrow();
  });

  it("infers and builds a business database from discovery results", () => {
    const engineName = "MAPPING_INFERRED_DATABASE_TEST";
    const databaseName = "Inferred Registry";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const mapping = new MappingOrchestrator();

    mapping.discovery(exampleChainRegistry_DiscoveryDefinition());

    const result = mapping.buildBusinessDatabase(engine, databaseName);

    expect(result).toBe(databaseName);

    const database = engine.databases.requireByName(databaseName);
    const rootTable = database.tables.requireByName("chainFile");

    // six discovered chain files should become rows. (4 are empty chain.json files)
    expect(rootTable.numRows).toBe(6);

    // Verify that inferred data is queryable through the engine.
    const sql = engine.input() as PostgresInputBatch;
    sql.useDatabase(databaseName).execute();

    const queryResult = sql
      .select([col("chain_name")])
      .from("chainFile")
      .execute();

    const chainNames = queryResult!.rows.map((row) => row.values[0] as string);

    expect(chainNames).toContain("cosmoshub");
  });

  it("requires discovery before building a business database", () => {
    const engineName = "MAPPING_BUILD_WITHOUT_DISCOVERY_TEST";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const mapping = new MappingOrchestrator();

    expect(() =>
      mapping.buildBusinessDatabase(engine, "Inferred Registry"),
    ).toThrow("Discovery must run before building the business database.");
  });

  it("infers image child tables and preserves array indices", () => {
    const engineName = "MAPPING_INFERRED_IMAGES_TEST";
    const databaseName = "Inferred Images";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const mapping = new MappingOrchestrator();

    const discoveryResults = mapping.discovery(
      exampleChainRegistry_DiscoveryDefinition(),
    );

    const report = mapping.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: databaseName,
      ruleset: exampleChainRegistry_ImportRuleset,
    });

    expect(report.completed).toBe(true);
    expect(report.committed).toBe(true);

    const database = engine.databases.requireByName(databaseName);

    // Inference should create the parent tables and their image child tables.
    expect(database.tables.requireByName("chainFile")).toBeDefined();
    expect(database.tables.requireByName("asset")).toBeDefined();

    const chainImages = database.tables.requireByName("chainFile__images");
    const assetImages = database.tables.requireByName("asset__images");

    expect(chainImages.numRows).toBeGreaterThan(0);
    expect(assetImages.numRows).toBeGreaterThan(0);

    const sql = engine.input() as PostgresInputBatch;
    sql.useDatabase(databaseName).execute();

    const expectMultipleImageIndices = (tableName: string) => {
      const result = sql
        .select([col("parentIdentity"), col("arrayIndex")])
        .from(tableName)
        .execute();

      const indicesByParent = new Map<string, number[]>();

      for (const row of result!.rows) {
        const parentIdentity = row.values[0];
        const arrayIndex = row.values[1] as number;

        const key = JSON.stringify(parentIdentity);
        const indices = indicesByParent.get(key) ?? [];

        indices.push(arrayIndex);
        indicesByParent.set(key, indices);
      }

      // At least one parent should have multiple image entries, indexed 0 and 1.
      const hasMultipleImages = [...indicesByParent.values()].some(
        (indices) => indices.includes(0) && indices.includes(1),
      );

      expect(hasMultipleImages).toBe(true);
    };

    expectMultipleImageIndices("chainFile__images");
    expectMultipleImageIndices("asset__images");
  });

  it("matches only the first asset image array element", () => {
    const engineName = "MAPPING_DEFAULT_ASSET_IMAGE_TEST";
    const databaseName = "Default Asset Image";

    const registry = EngineRegistry.getInstance();
    registry.newEngine(engineName, Dialect.Postgres);

    const engine = registry.engine(engineName);
    const mapping = new MappingOrchestrator();

    const discoveryResults = mapping.discovery(
      exampleChainRegistry_DiscoveryDefinition(),
    );

    const report = mapping.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: databaseName,
      ruleset: exampleChainRegistry_ImportRuleset,
    });

    expect(report.completed).toBe(true);
    expect(report.committed).toBe(true);

    const sql = engine.input() as PostgresInputBatch;
    sql.useDatabase(databaseName).execute();

    const result = sql
      .select([col("png"), col("svg")])
      .from("defaultAssetImage")
      .fetch();

    expect(result).toBeDefined();
    expect(result!.rows.length).toBeGreaterThan(0);

    const pngs = result!.rows.map((row) => row.values[0]);

    expect(pngs).toContain(
      "https://raw.githubusercontent.com/cosmos/chain-registry/master/akash/images/akt.png",
    );
    expect(pngs).not.toContain(
      "https://raw.githubusercontent.com/cosmos/chain-registry/master/akash/images/akt2.png",
    );
  });
});
