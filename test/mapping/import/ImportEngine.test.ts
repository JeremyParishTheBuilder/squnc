import { describe, it, expect } from "vitest";
import {
  createTestPostgresSql,
  freshEngine,
} from "../../utils/engineHelpers.js";
import { SQL_INTEGER, SQL_VARCHAR } from "../../../src/types/SqlType.js";
import {
  createTestDiscoveryResults,
  readCell,
} from "../../utils/importHelpers.js";
import { createTableTestSpec } from "../../utils/buildSchema.js";
import { col, property } from "../../../src/ast/dsl.ts";
import { ImportEngine } from "../../../src/mapping/import/ImportEngine.js";
import { ImportRuleset } from "../../../src/mapping/import/ImportRuleset.js";
import type { PostgresInputBatch } from "../../../src/input/PostgresInputBatch.ts";
import {
  DEFAULT_DISCOVERY_DATABASE_NAME,
  DiscoveryDatabaseBuilder,
} from "../../../src/mapping/discovery/DiscoveryDatabaseBuilder.js";
import { IMPORT_INSTRUCTION_TYPE } from "../../../src/mapping/import/ImportInstruction.ts";
import { DiscoveryIdentity } from "../../../src/mapping/discovery/DiscoveryIdentity.ts";

describe("ImportEngine::import", () => {
  it("imports rows from discovery database and commits", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    const discoveryResults = createTestDiscoveryResults([
      {
        parentResultId: null,
        nodeType: "registry",
      },
      {
        parentResultId: 1,
        nodeType: "chainDirectory",
      },
      {
        parentResultId: 1,
        nodeType: "file",
      },
    ]);

    const discoveryDatabaseName = DiscoveryDatabaseBuilder.build({
      engine,
      databaseName: "discovery",
      discoveryResults,
    });

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    const ruleset = (sql: PostgresInputBatch) => {
      return ImportRuleset.create({ name: "Test Import" }).withInstruction({
        type: IMPORT_INSTRUCTION_TYPE.SQL,
        name: "Import Chain Directories",
        statements: [
          sql
            .createTable(
              ...createTableTestSpec("Chains", {
                chainDirectory: {
                  type: SQL_VARCHAR,
                  nullable: false,
                },
              }),
            )
            .asStatement(),

          sql
            .insertInto("Chains", ["chainDirectory"])
            .select(
              sql
                .select([property("nodeType")])
                .from("discovery.chainDirectory"),
            )
            .asStatement(),
        ],
      });
    };

    const report = ImportEngine.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: "DB1",
      discoveryDatabaseName,
      ruleset,
    });

    expect(report.passed).toBe(true);
    expect(report.failed).toBe(false);
    expect(report.committed).toBe(true);
    expect(report.instructionResults).toHaveLength(1);
    expect(report.instructionResults[0].status).toBe("succeeded");

    const result = sql.select("*").from("Chains").execute();

    expect(result!.rows.map((row) => row.values)).toEqual([["chainDirectory"]]);
  });

  it("reports the failing instruction and rolls back the entire import", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql.createDatabase(DEFAULT_DISCOVERY_DATABASE_NAME).execute();

    const createTemporaryTable = sql
      .createTable(
        ...createTableTestSpec("Temporary", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
          },
        }),
      )
      .asStatement();

    const failingStatement = sql
      .alterTable("MissingTable")
      .addConstraint("MissingConstraint")
      .unique(["Id"])
      .asConstraintStatement();

    const createNeverCreatedTable = sql
      .createTable(
        ...createTableTestSpec("NeverCreated", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
          },
        }),
      )
      .asStatement();

    const ruleset = () => {
      return ImportRuleset.create({ name: "Failing Import" })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.SQL,
          name: "Create Temporary Table",
          statements: [createTemporaryTable],
        })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.SQL,
          name: "Fail on Missing Table",
          statements: [failingStatement],
        })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.SQL,
          name: "Must Not Execute",
          statements: [createNeverCreatedTable],
        });
    };

    const report = ImportEngine.import<PostgresInputBatch>({
      engine,
      businessDatabaseName: "DB1",
      discoveryDatabaseName: DEFAULT_DISCOVERY_DATABASE_NAME,
      ruleset: ruleset,
    });

    expect(report.passed).toBe(false);
    expect(report.failed).toBe(true);
    expect(report.committed).toBe(false);

    expect(report.instructionResults).toHaveLength(3);
    expect(report.instructionResults[0].status).toBe("succeeded");
    expect(report.instructionResults[1].status).toBe("failed");
    expect(report.instructionResults[2].status).toBe("notExecuted");

    const failedResult = report.instructionResults[1];

    expect(failedResult.instruction.name).toBe("Fail on Missing Table");
    expect(failedResult.failedStatementIndex).toBe(0);
    expect(failedResult.error).toBeDefined();
    expect(failedResult.error).toMatch(/MissingTable/i);

    const database = engine.databases.requireByName("DB1");

    expect(database.tables.getByName("Temporary")).toBeUndefined();
    expect(database.tables.getByName("NeverCreated")).toBeUndefined();
  });

  it("fails when an SQL instruction references a missing discovery database", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    const ruleset = ImportRuleset.create({
      name: "Missing Discovery Database",
    }).withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.SQL,
      name: "Read Discovery",
      statements: [
        sql
          .insertInto("Chains", ["NodeType"])
          .select(
            sql
              .select([property("nodeType")])
              .from("UnusedDiscovery.chainDirectory"),
          )
          .asStatement(),
      ],
    });

    expect(() => {
      ImportEngine.import({
        engine,
        businessDatabaseName: "DB1",
        discoveryDatabaseName: "UnusedDiscovery",
        ruleset: () => ruleset,
      });
    }).toThrow();
  });

  it("reports the failing statement index and rolls back the instruction", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql.createDatabase(DEFAULT_DISCOVERY_DATABASE_NAME).execute();

    const ruleset = (sql: PostgresInputBatch) =>
      ImportRuleset.create({ name: "Statement Failure Test" })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.SQL,
          name: "Two Statement Instruction",
          statements: [
            sql
              .createTable(
                ...createTableTestSpec("Temporary", {
                  Id: { type: SQL_INTEGER, nullable: false },
                }),
              )
              .asStatement(),

            sql
              .alterTable("MissingTable")
              .addConstraint("MissingConstraint")
              .unique(["Id"])
              .asConstraintStatement(),
          ],
        })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.SQL,
          name: "Should Not Execute",
          statements: [
            sql
              .createTable(
                ...createTableTestSpec("NeverCreated", {
                  Id: { type: SQL_INTEGER, nullable: false },
                }),
              )
              .asStatement(),
          ],
        });

    const report = ImportEngine.import<PostgresInputBatch>({
      engine,
      businessDatabaseName: "DB1",
      discoveryDatabaseName: DEFAULT_DISCOVERY_DATABASE_NAME,
      ruleset: ruleset,
    });

    expect(report.passed).toBe(false);
    expect(report.committed).toBe(false);

    expect(report.instructionResults).toHaveLength(2);
    expect(report.instructionResults[0].status).toBe("failed");
    expect(report.instructionResults[0].failedStatementIndex).toBe(1);
    expect(report.instructionResults[0].error).toMatch(/MissingTable/i);
    expect(report.instructionResults[1].status).toBe("notExecuted");

    const database = engine.databases.requireByName("DB1");

    expect(database.tables.getByName("Temporary")).toBeUndefined();
    expect(database.tables.getByName("NeverCreated")).toBeUndefined();
  });

  it("successfully imports zero rows when no discovery results match", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    const discoveryResults = createTestDiscoveryResults([]);
    discoveryResults.registerNodeTypes(["chainDirectory"]);

    const discoveryDatabaseName = DiscoveryDatabaseBuilder.build({
      engine,
      databaseName: DEFAULT_DISCOVERY_DATABASE_NAME,
      discoveryResults,
    });

    const ruleset = (sql: PostgresInputBatch) =>
      ImportRuleset.create({ name: "Empty Discovery Test" }).withInstruction({
        type: IMPORT_INSTRUCTION_TYPE.SQL,
        name: "Import Chain Directories",
        statements: [
          sql
            .createTable(
              ...createTableTestSpec("Chains", {
                chainDirectory: { type: SQL_VARCHAR, nullable: false },
              }),
            )
            .asStatement(),

          sql
            .insertInto("Chains", ["chainDirectory"])
            .select(
              sql
                .select([property("nodeType")])
                .from("discovery.chainDirectory"),
            )
            .asStatement(),
        ],
      });

    const report = ImportEngine.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: "DB1",
      discoveryDatabaseName,
      ruleset,
    });

    expect(report.passed).toBe(true);
    expect(report.failed).toBe(false);
    expect(report.committed).toBe(true);
    expect(report.instructionResults[0].status).toBe("succeeded");

    const result = sql.select("*").from("Chains").execute();

    expect(result!).toBeDefined();
    expect(result!.rows).toHaveLength(0);
  });

  it("successfully executes an INFER instruction and commits", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    const discoveryResults = createTestDiscoveryResults(
      [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            keywords: ["cosmos", "hub"],
          },
        },
      ],
      "chainDirectory",
    );

    const ruleset = ImportRuleset.create({
      name: "Inference Import",
    }).withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.INFER,
      name: "Infer Chain Directories",
      nodeType: "chainDirectory",
    });

    const report = ImportEngine.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: "DB1",
      discoveryDatabaseName: "discovery",
      ruleset: () => ruleset,
    });

    expect(report.passed).toBe(true);
    expect(report.failed).toBe(false);
    expect(report.committed).toBe(true);
    expect(report.instructionResults).toHaveLength(1);
    expect(report.instructionResults[0].status).toBe("succeeded");

    const database = engine.databases.requireByName("DB1");
    const table = database.tables.requireByName("chainDirectory");

    expect(table.columns.hasByName("chain_name")).toBe(true);
    expect(table.numRows).toBe(1);
    expect(readCell(database, "chainDirectory", 0, "chain_name")).toBe("Alpha");
  });

  it("executes mixed INFER and SQL instructions in order", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql.createDatabase(DEFAULT_DISCOVERY_DATABASE_NAME).execute();

    const discoveryResults = createTestDiscoveryResults(
      [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
          },
        },
        {
          identity: new DiscoveryIdentity(["beta"]),
          value: {
            chain_name: "Beta",
          },
        },
      ],
      "chainDirectory",
    );

    const ruleset = (sql: PostgresInputBatch) =>
      ImportRuleset.create({ name: "Mixed Import" })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.INFER,
          name: "Infer Chain Directories",
          nodeType: "chainDirectory",
        })
        .withInstruction({
          type: IMPORT_INSTRUCTION_TYPE.SQL,
          name: "Create Chains",
          statements: [
            sql
              .createTable(
                ...createTableTestSpec("Chains", {
                  chain_name: {
                    type: SQL_VARCHAR,
                    nullable: false,
                  },
                }),
              )
              .asStatement(),

            sql
              .insertInto("Chains", ["chain_name"])
              .select(sql.select([col("chain_name")]).from("chainDirectory"))
              .asStatement(),
          ],
        });

    const report = ImportEngine.import<PostgresInputBatch>({
      engine,
      discoveryResults,
      businessDatabaseName: "DB1",
      discoveryDatabaseName: "discovery",
      ruleset,
    });

    expect(report.passed).toBe(true);
    expect(report.failed).toBe(false);
    expect(report.committed).toBe(true);

    expect(report.instructionResults).toHaveLength(2);
    expect(report.instructionResults[0].status).toBe("succeeded");
    expect(report.instructionResults[1].status).toBe("succeeded");

    const result = sql.select("*").from("Chains").execute();

    expect(result!.rows.map((row) => row.values)).toEqual([
      ["Alpha"],
      ["Beta"],
    ]);
  });

  it("throws when an INFER instruction requires missing DiscoveryResults", () => {
    const engine = freshEngine();
    const sql = createTestPostgresSql(engine);

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    const ruleset = ImportRuleset.create({
      name: "Missing DiscoveryResults",
    }).withInstruction({
      type: IMPORT_INSTRUCTION_TYPE.INFER,
      name: "Infer Chain Directories",
      nodeType: "chainDirectory",
    });

    expect(() =>
      ImportEngine.import<PostgresInputBatch>({
        engine,
        businessDatabaseName: "DB1",
        discoveryDatabaseName: DEFAULT_DISCOVERY_DATABASE_NAME,
        ruleset: () => ruleset,
      }),
    ).toThrow(/DiscoveryResults are required/i);

    const database = engine.databases.requireByName("DB1");

    expect(database.tables.hasByName("chainDirectory")).toBe(false);
  });
});
