import { describe, expect, it } from "vitest";
import { SchemaBuilder } from "../../../src/mapping/inference/SchemaBuilder.js";
import { DiscoveryIdentity } from "../../../src/mapping/discovery/DiscoveryIdentity.ts";
import { Databases } from "../../../src/relational/Databases.js";
import { DatabaseBuilder } from "../../../src/mapping/inference/DatabaseBuilder.js";
import type { InferOptions } from "../../../src/mapping/instruction/inferOptions.ts";
import { SQL_VARCHAR } from "../../../src/types/SqlType.ts";
import type { ColumnId } from "../../../src/relational/Column.ts";
import {
  buildImportDatabase,
  createDatabaseBuilder,
  createTestDiscoveryResults,
  IMPORT_DATABASE_NAME,
  readCell,
  ROOT_NODE_TYPE,
} from "../../utils/importHelpers.ts";
import type { StructuredValue } from "../../../src/mapping/value/StructuredValue.ts";

describe("Mapping::Inference::DatabaseBuilder", () => {
  describe("buildDatabase()", () => {
    it("creates root rows with flattened scalar properties and identities", () => {
      const { database } = buildImportDatabase([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            codebase: {
              git_repo: "https://example.com/alpha",
            },
          },
        },
        {
          identity: new DiscoveryIdentity(["beta"]),
          value: {
            chain_name: "Beta",
            codebase: {
              git_repo: "https://example.com/beta",
            },
          },
        },
      ]);

      const table = database.tables.requireByName(ROOT_NODE_TYPE);

      expect(table.numRows).toBe(2);

      expect(readCell(database, ROOT_NODE_TYPE, 0, "chain_name")).toBe("Alpha");
      expect(readCell(database, ROOT_NODE_TYPE, 0, "codebase__git_repo")).toBe(
        "https://example.com/alpha",
      );
      expect(readCell(database, ROOT_NODE_TYPE, 0, "identity")).toEqual([
        "alpha",
      ]);

      expect(readCell(database, ROOT_NODE_TYPE, 1, "chain_name")).toBe("Beta");
      expect(readCell(database, ROOT_NODE_TYPE, 1, "identity")).toEqual([
        "beta",
      ]);
    });

    it("creates array rows with identities and parent associations", () => {
      const { database } = buildImportDatabase([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            key_algos: ["secp256k1", "ed25519"],
          },
        },
      ]);

      const tableName = "chainFile__key_algos";
      const table = database.tables.requireByName(tableName);

      expect(table.numRows).toBe(2);

      expect(readCell(database, tableName, 0, "value")).toBe("secp256k1");
      expect(readCell(database, tableName, 0, "identity")).toEqual([
        "alpha",
        0,
      ]);
      expect(readCell(database, tableName, 0, "parentNodeType")).toBe(
        ROOT_NODE_TYPE,
      );
      expect(readCell(database, tableName, 0, "parentIdentity")).toEqual([
        "alpha",
      ]);

      expect(readCell(database, tableName, 1, "value")).toBe("ed25519");
      expect(readCell(database, tableName, 1, "identity")).toEqual([
        "alpha",
        1,
      ]);
      expect(readCell(database, tableName, 1, "parentIdentity")).toEqual([
        "alpha",
      ]);

      expect(readCell(database, tableName, 0, "arrayIndex")).toBe(0);
      expect(readCell(database, tableName, 1, "arrayIndex")).toBe(1);
    });

    it("derives nested array identities from the immediate parent row", () => {
      const { database } = buildImportDatabase([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            groups: [
              {
                name: "first",
                items: ["x", "y"],
              },
            ],
          },
        },
      ]);

      const parentTable = "chainFile__groups";
      const childTable = "chainFile__groups__items";

      expect(database.tables.requireByName(parentTable).numRows).toBe(1);
      expect(database.tables.requireByName(childTable).numRows).toBe(2);

      expect(readCell(database, parentTable, 0, "identity")).toEqual([
        "alpha",
        0,
      ]);
      expect(readCell(database, parentTable, 0, "parentIdentity")).toEqual([
        "alpha",
      ]);

      expect(readCell(database, childTable, 0, "value")).toBe("x");
      expect(readCell(database, childTable, 0, "identity")).toEqual([
        "alpha",
        0,
        0,
      ]);
      expect(readCell(database, childTable, 0, "parentNodeType")).toBe(
        parentTable,
      );
      expect(readCell(database, childTable, 0, "parentIdentity")).toEqual([
        "alpha",
        0,
      ]);

      expect(readCell(database, childTable, 1, "value")).toBe("y");
      expect(readCell(database, childTable, 1, "identity")).toEqual([
        "alpha",
        0,
        1,
      ]);

      expect(readCell(database, childTable, 0, "arrayIndex")).toBe(0);
      expect(readCell(database, childTable, 1, "arrayIndex")).toBe(1);
    });

    it("inserts null for a property missing from a root row", () => {
      const { database, schema } = buildImportDatabase([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            website: "https://alpha.example",
          },
        },
        {
          identity: new DiscoveryIdentity(["beta"]),
          value: {
            chain_name: "Beta",
          },
        },
      ]);

      const tableSchema = schema.tables.get(ROOT_NODE_TYPE)!;
      const websiteSchema = tableSchema.columns.get("website")!;

      expect(websiteSchema.nullable).toBe(true);
      expect(readCell(database, ROOT_NODE_TYPE, 1, "website")).toBeNull();
    });

    it("creates an empty child table for an empty array", () => {
      const { database } = buildImportDatabase([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            key_algos: [],
          },
        },
      ]);

      const tableName = "chainFile__key_algos";
      const table = database.tables.requireByName(tableName);

      expect(table.numRows).toBe(0);
      expect(table.columns.hasName("identity")).toBe(true);
      expect(table.columns.hasName("parentNodeType")).toBe(true);
      expect(table.columns.hasName("parentIdentity")).toBe(true);
      expect(table.columns.hasName("arrayIndex")).toBe(true);
      expect(table.columns.requireByName("arrayIndex").nullable).toBe(true);
    });

    it("does not modify the input databases when construction fails", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: null,
          },
        },
      ]);

      const schemaBuilder = new SchemaBuilder();
      schemaBuilder.observeDiscoveryResults(discoveryResults);

      const initialDatabases = new Databases();

      expect(() => {
        new DatabaseBuilder(
          IMPORT_DATABASE_NAME,
          schemaBuilder.schema,
          discoveryResults,
        ).buildDatabase(initialDatabases);
      }).toThrow(/no inferred type/i);

      expect(initialDatabases.getByName(IMPORT_DATABASE_NAME)).toBeUndefined();
    });

    it("rejects an existing target database", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
          },
        },
      ]);

      const schemaBuilder = new SchemaBuilder();
      schemaBuilder.observeDiscoveryResults(discoveryResults);

      const initialDatabases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      expect(() => {
        new DatabaseBuilder(
          IMPORT_DATABASE_NAME,
          schemaBuilder.schema,
          discoveryResults,
        ).buildDatabase(initialDatabases);
      }).toThrow(/already exists/i);

      expect(initialDatabases.getByName(IMPORT_DATABASE_NAME)).toBeDefined();
    });

    it("adds arrayIndex to rows expanded from object arrays", () => {
      const { database } = buildImportDatabase([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            images: [
              {
                png: "https://example.com/first.png",
                svg: "https://example.com/first.svg",
              },
              {
                png: "https://example.com/second.png",
                svg: "https://example.com/second.svg",
              },
            ],
          },
        },
      ]);

      const tableName = "chainFile__images";
      const table = database.tables.requireByName(tableName);

      expect(table.numRows).toBe(2);
      expect(table.columns.hasName("arrayIndex")).toBe(true);

      expect(readCell(database, tableName, 0, "png")).toBe(
        "https://example.com/first.png",
      );
      expect(readCell(database, tableName, 0, "arrayIndex")).toBe(0);

      expect(readCell(database, tableName, 1, "png")).toBe(
        "https://example.com/second.png",
      );
      expect(readCell(database, tableName, 1, "arrayIndex")).toBe(1);
    });
  });

  describe("buildTable()", () => {
    it("materializes the requested node type", () => {
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            status: "live",
          },
        },
      ];

      const { builder } = createDatabaseBuilder(results);
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      databases = builder.buildTable(databases, ROOT_NODE_TYPE);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);
      const table = database.tables.requireByName(ROOT_NODE_TYPE);

      expect(table.numRows).toBe(1);
      expect(readCell(database, ROOT_NODE_TYPE, 0, "chain_name")).toBe("Alpha");
      expect(readCell(database, ROOT_NODE_TYPE, 0, "status")).toBe("live");
      expect(readCell(database, ROOT_NODE_TYPE, 0, "identity")).toEqual([
        "alpha",
      ]);
    });

    it("materializes array-derived descendants of the requested node type", () => {
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            codebase: {
              compatible_versions: ["v1", "v2"],
            },
          },
        },
      ];

      const { builder } = createDatabaseBuilder(results);
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      databases = builder.buildTable(databases, ROOT_NODE_TYPE);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);
      const tableName = "chainFile__codebase__compatible_versions";
      const table = database.tables.requireByName(tableName);

      expect(table.numRows).toBe(2);

      expect(readCell(database, tableName, 0, "value")).toBe("v1");
      expect(readCell(database, tableName, 1, "value")).toBe("v2");

      expect(readCell(database, tableName, 0, "identity")).toEqual([
        "alpha",
        0,
      ]);

      expect(readCell(database, tableName, 1, "identity")).toEqual([
        "alpha",
        1,
      ]);

      expect(readCell(database, tableName, 0, "parentIdentity")).toEqual([
        "alpha",
      ]);
    });

    it("does not materialize excluded arrays", () => {
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            assets: [{ denom: "uatom" }, { denom: "uosmo" }],
          },
        },
      ];

      const { builder } = createDatabaseBuilder(results);
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      databases = builder.buildTable(databases, ROOT_NODE_TYPE);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);

      expect(database.tables.hasByName("chainFile__assets")).toBe(true);

      const table = database.tables.requireByName(ROOT_NODE_TYPE);
      expect(table.numRows).toBe(1);
      expect(readCell(database, ROOT_NODE_TYPE, 0, "chain_name")).toBe("Alpha");
    });

    it("does not materialize excluded scalar columns", () => {
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            status: "live",
            description: "A chain",
          },
        },
      ];

      const options: InferOptions = {
        exclude: ["status"],
      };

      const { builder } = createDatabaseBuilder(results, options);
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      databases = builder.buildTable(databases, ROOT_NODE_TYPE, options);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);
      const table = database.tables.requireByName(ROOT_NODE_TYPE);

      expect(table.columns.hasByName("status")).toBe(false);
      expect(table.columns.hasByName("chain_name")).toBe(true);
      expect(table.columns.hasByName("description")).toBe(true);

      expect(readCell(database, ROOT_NODE_TYPE, 0, "chain_name")).toBe("Alpha");
      expect(readCell(database, ROOT_NODE_TYPE, 0, "description")).toBe(
        "A chain",
      );
    });

    it("does not materialize arrays when expansion is disabled", () => {
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            keywords: ["cosmos", "hub"],
          },
        },
      ];

      const options: InferOptions = {
        expandArrays: false,
      };

      const { builder } = createDatabaseBuilder(results, options);
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      databases = builder.buildTable(databases, ROOT_NODE_TYPE, options);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);

      expect(database.tables.hasByName("chainFile__keywords")).toBe(false);
      expect(database.tables.hasByName(ROOT_NODE_TYPE)).toBe(true);

      expect(readCell(database, ROOT_NODE_TYPE, 0, "chain_name")).toBe("Alpha");
    });

    it("applies prefixes to inferred and structural columns", () => {
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            keywords: ["cosmos", "hub"],
          },
        },
      ];

      const options: InferOptions = {
        prefixColumns: "chainFile__",
      };

      const { builder } = createDatabaseBuilder(results);
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      databases = builder.buildTable(databases, ROOT_NODE_TYPE, options);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);
      const table = database.tables.requireByName(ROOT_NODE_TYPE);

      expect(table.columns.hasByName("chainFile__chain_name")).toBe(true);
      expect(table.columns.hasByName("chainFile__identity")).toBe(true);
      expect(table.columns.hasByName("chainFile__resultId")).toBe(true);
      expect(table.columns.hasByName("chainFile__parentResultId")).toBe(true);

      expect(table.columns.hasByName("chain_name")).toBe(false);
      expect(table.columns.hasByName("identity")).toBe(false);

      expect(
        readCell(database, ROOT_NODE_TYPE, 0, "chainFile__chain_name"),
      ).toBe("Alpha");
      expect(
        readCell(database, ROOT_NODE_TYPE, 0, "chainFile__identity"),
      ).toEqual(["alpha"]);
    });

    it("preserves unrelated tables in the existing database", () => {
      // Arrange:
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      let database = databases.requireByName(IMPORT_DATABASE_NAME);
      database = database.createTable({ name: "registry" });
      let table = database.tables.requireByName("registry");
      table = table.createColumn({
        name: "name",
        type: SQL_VARCHAR,
        nullable: true,
      });
      database = database.updateTable(table);
      database = database.addRows("registry", [
        new Map([[1 as ColumnId, "Bob"]]),
      ]);
      databases = databases.update(database);

      // 3. Infer and materialize "chainFile" into that same collection.
      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            keywords: ["cosmos", "hub"],
          },
        },
      ];

      const options: InferOptions = {
        prefixColumns: "chainFile__",
      };

      const { builder } = createDatabaseBuilder(results, options);

      const resultDatabases = builder.buildTable(
        databases,
        ROOT_NODE_TYPE,
        options,
      );

      const resultDatabase =
        resultDatabases.requireByName(IMPORT_DATABASE_NAME);

      expect(resultDatabase.tables.hasByName("registry")).toBe(true);
      expect(resultDatabase.tables.hasByName(ROOT_NODE_TYPE)).toBe(true);
    });

    it("preserves unrelated tables in the existing database", () => {
      // Arrange:
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      let database = databases.requireByName(IMPORT_DATABASE_NAME);
      database = database.createTable({ name: "registry" });

      let table = database.tables.requireByName("registry");
      table = table.createColumn({
        name: "name",
        type: SQL_VARCHAR,
        nullable: true,
      });

      database = database.updateTable(table);

      database = database.addRows("registry", [
        new Map([[1 as ColumnId, "Bob"]]),
        new Map([[1 as ColumnId, "Alice"]]),
      ]);

      databases = databases.update(database);

      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            chain_name: "Alpha",
            keywords: ["cosmos", "hub"],
          },
        },
      ];

      const options: InferOptions = {
        prefixColumns: "chainFile__",
      };

      const { builder } = createDatabaseBuilder(results, options);

      // Act:
      const resultDatabases = builder.buildTable(databases, ROOT_NODE_TYPE);

      // Assert:
      const resultDatabase =
        resultDatabases.requireByName(IMPORT_DATABASE_NAME);

      // Existing table and inferred table both exist.
      expect(resultDatabase.tables.hasByName("registry")).toBe(true);
      expect(resultDatabase.tables.hasByName(ROOT_NODE_TYPE)).toBe(true);

      // Existing table retains its original column.
      const registry = resultDatabase.tables.requireByName("registry");

      expect(registry.columns.hasByName("name")).toBe(true);
      expect(registry.numRows).toBe(2);

      // Existing row values remain unchanged.
      expect(readCell(resultDatabase, "registry", 0, "name")).toBe("Bob");
      expect(readCell(resultDatabase, "registry", 1, "name")).toBe("Alice");
    });
  });

  describe("captures", () => {
    it("does not materialize captures by default", () => {
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: { chain_name: "cosmoshub" },
          captures: new Map<string, StructuredValue>([
            ["source_name", "cosmoshub.json"],
          ]),
        },
      ];

      const { builder } = createDatabaseBuilder(results);

      databases = builder.buildTable(databases, ROOT_NODE_TYPE);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);
      const table = database.tables.requireByName(ROOT_NODE_TYPE);

      expect(table.columns.hasByName("source_name")).toBe(false);
      expect(readCell(database, ROOT_NODE_TYPE, 0, "chain_name")).toBe(
        "cosmoshub",
      );
    });

    it("materializes scalar captures when enabled", () => {
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: { chain_name: "cosmoshub" },
          captures: new Map<string, StructuredValue>([
            ["source_name", "cosmoshub.json"],
            ["is_valid", true],
          ]),
        },
      ];

      const options: InferOptions = {
        includeCaptures: true,
      };

      const { builder } = createDatabaseBuilder(results, options);

      databases = builder.buildTable(databases, ROOT_NODE_TYPE, options);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);

      expect(readCell(database, ROOT_NODE_TYPE, 0, "source_name")).toBe(
        "cosmoshub.json",
      );

      expect(readCell(database, ROOT_NODE_TYPE, 0, "is_valid")).toBe(true);
    });

    it("materializes structured captures as JSON values", () => {
      let databases = new Databases().create({
        name: IMPORT_DATABASE_NAME,
      });

      const config = { enabled: true, version: 2 };
      const supportedAssets = ["uatom", "uosmo"];

      const results = [
        {
          identity: new DiscoveryIdentity(["alpha"]),
          captures: new Map<string, StructuredValue>([
            ["config", config],
            ["supported_assets", supportedAssets],
          ]),
        },
      ];

      const options: InferOptions = {
        includeCaptures: true,
      };

      const { builder } = createDatabaseBuilder(results, options);

      databases = builder.buildTable(databases, ROOT_NODE_TYPE, options);

      const database = databases.requireByName(IMPORT_DATABASE_NAME);

      expect(readCell(database, ROOT_NODE_TYPE, 0, "config")).toEqual(config);

      expect(readCell(database, ROOT_NODE_TYPE, 0, "supported_assets")).toEqual(
        supportedAssets,
      );
    });
  });
});
