import { describe, expect, it } from "vitest";
import { SchemaBuilder } from "../../../src/mapping/inference/SchemaBuilder.js";
import { exampleChainRegistry_DiscoveryDefinition } from "../../../src/mapping/discovery/example.js";
import { DiscoveryResults } from "../../../src/mapping/discovery/DiscoveryResults.ts";
import { DiscoveryIdentity } from "../../../src/mapping/discovery/DiscoveryIdentity.ts";
import {
  createTestDiscoveryResults,
  ROOT_NODE_TYPE,
} from "../../utils/importHelpers.ts";
import type { StructuredValue } from "../../../src/mapping/value/StructuredValue.ts";
import {
  SQL_BOOLEAN,
  SQL_INTEGER,
  SQL_JSON,
  SQL_VARCHAR,
} from "../../../src/types/SqlType.ts";

describe("SchemaBuilder", () => {
  it("infers nested object properties as columns", () => {
    const builder = new SchemaBuilder();

    const discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["0"]),
        value: {
          chain_name: "cosmoshub",
          codebase: {
            git_repo: "https://example.com/repo",
          },
        },
      },
    ]);

    builder.observeDiscoveryResults(discoveryResults);

    const table = builder.schema.tables.get("chainFile");

    expect(table).toBeDefined();
    expect(table!.columns.has("chain_name")).toBe(true);
    expect(table!.columns.has("codebase__git_repo")).toBe(true);
    expect(builder.schema.tables.has("chainFile__codebase")).toBe(false);
  });

  it("infers arrays as child tables", () => {
    const builder = new SchemaBuilder();

    const discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["0"]),
        value: {
          codebase: {
            compatible_versions: ["v1", "v2"],
          },
        },
      },
    ]);

    builder.observeDiscoveryResults(discoveryResults);

    const table = builder.schema.tables.get(
      "chainFile__codebase__compatible_versions",
    );

    expect(table).toBeDefined();
    expect(table!.parentTableName).toBe("chainFile");
    expect(table!.sourcePath).toBe("codebase__compatible_versions");
    expect(table!.columns.has("value")).toBe(true);
  });

  it("marks columns nullable when properties are missing", () => {
    const builder = new SchemaBuilder();

    let discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["0"]),
        value: {
          chain_name: "alpha",
        },
      },
    ]);

    builder.observeDiscoveryResults(discoveryResults);

    discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["1"]),
        value: {
          chain_name: "beta",
          website: "https://example.com",
        },
      },
    ]);

    builder.observeDiscoveryResults(discoveryResults);

    const table = builder.schema.tables.get("chainFile");
    const website = table!.columns.get("website");

    expect(website).toBeDefined();
    expect(website!.nullable).toBe(true);
  });

  it("creates a child table for an empty array", () => {
    const builder = new SchemaBuilder();

    const discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["0"]),
        value: {
          codebase: {
            compatible_versions: [],
          },
        },
      },
    ]);

    builder.observeDiscoveryResults(discoveryResults);

    expect(
      builder.schema.tables.has("chainFile__codebase__compatible_versions"),
    ).toBe(true);
  });

  it("rejects inconsistent types for the same column", () => {
    const builder = new SchemaBuilder();

    let discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["0"]),
        value: {
          chain_id: "cosmoshub-4",
        },
      },
    ]);

    builder.observeDiscoveryResults(discoveryResults);

    discoveryResults = createTestDiscoveryResults([
      {
        identity: new DiscoveryIdentity(["1"]),
        value: {
          chain_id: 123,
        },
      },
    ]);

    expect(() => {
      builder.observeDiscoveryResults(discoveryResults);
    }).toThrow(/Incompatible types/i);
  });

  describe("DiscoveryResults", () => {
    it("merges properties across multiple discovery results", () => {
      const discoveryResults = new DiscoveryResults();

      discoveryResults.createDiscoveryResult(
        null,
        "chainFile",
        new DiscoveryIdentity([0]),
        {
          chain_name: "cosmoshub",
          chain_id: "cosmoshub-4",
        },
        {},
        new Map(),
      );

      discoveryResults.createDiscoveryResult(
        null,
        "chainFile",
        new DiscoveryIdentity([1]),
        {
          chain_name: "akash",
          chain_id: "akashnet-2",
          website: "https://example.com",
        },
        {},
        new Map(),
      );

      const builder = new SchemaBuilder();
      builder.observeDiscoveryResults(discoveryResults);

      const table = builder.schema.tables.get("chainFile");
      expect(table).toBeDefined();

      expect(table!.columns.has("chain_name")).toBe(true);
      expect(table!.columns.has("chain_id")).toBe(true);

      const website = table!.columns.get("website");
      expect(website).toBeDefined();
      expect(website!.nullable).toBe(true);
    });

    it("infers a schema from the example chain registry", () => {
      const discoveryRoot = exampleChainRegistry_DiscoveryDefinition();
      const discoveryResults = discoveryRoot.discover();

      const builder = new SchemaBuilder();
      builder.observeDiscoveryResults(discoveryResults);

      const table = builder.schema.tables.get("chainFile");

      expect(table).toBeDefined();
      expect(table!.columns.has("chain_name")).toBe(true);

      // At least one array-derived table should be inferred
      // if a discovered chainFile contains an array.
      expect(
        [...builder.schema.tables.keys()].some((name) =>
          name.startsWith("chainFile__"),
        ),
      ).toBe(true);
    });
  });

  describe("property selection", () => {
    it("omits excluded scalar properties", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
              status: "live",
            },
          },
        ]),
        undefined,
        { exclude: ["status"] },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("chain_name")).toBe(true);
      expect(table!.columns.has("status")).toBe(false);
    });

    it("omits an excluded nested subtree", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              metadata: {
                source: {
                  basename: "cosmoshub",
                  url: "https://example.com",
                },
                version: "1",
              },
              chain_name: "cosmoshub",
            },
          },
        ]),
        undefined,
        { exclude: ["metadata.source"] },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("chain_name")).toBe(true);
      expect(table!.columns.has("metadata__version")).toBe(true);
      expect(table!.columns.has("metadata__source__basename")).toBe(false);
      expect(table!.columns.has("metadata__source__url")).toBe(false);
    });

    it("includes only the selected property", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
              status: "live",
              network: "mainnet",
            },
          },
        ]),
        undefined,
        { include: ["chain_name"] },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("chain_name")).toBe(true);
      expect(table!.columns.has("status")).toBe(false);
      expect(table!.columns.has("network")).toBe(false);
    });

    it("traverses ancestors of an included property", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              metadata: {
                source: {
                  basename: "cosmoshub",
                  url: "https://example.com",
                },
                version: "1",
              },
              chain_name: "cosmoshub",
            },
          },
        ]),
        undefined,
        { include: ["metadata.source.basename"] },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("metadata__source__basename")).toBe(true);
      expect(table!.columns.has("metadata__source__url")).toBe(false);
      expect(table!.columns.has("metadata__version")).toBe(false);
      expect(table!.columns.has("chain_name")).toBe(false);
    });

    it("gives exclusion precedence over inclusion", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              metadata: {
                source: {
                  basename: "cosmoshub",
                  url: "https://example.com",
                },
              },
            },
          },
        ]),
        undefined,
        {
          include: ["metadata.source"],
          exclude: ["metadata.source.basename"],
        },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("metadata__source__basename")).toBe(false);
      expect(table!.columns.has("metadata__source__url")).toBe(true);
    });
  });

  describe("propertyDepth", () => {
    it("limits nested object flattening", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          identity: new DiscoveryIdentity([0]),
          value: {
            rootValue: "root",
            level1: {
              value: "level1",
              level2: {
                value: "level2",
                level3: {
                  value: "level3",
                },
              },
            },
          },
        },
      ]);

      const depth0 = new SchemaBuilder();
      depth0.observeDiscoveryResults(discoveryResults, undefined, {
        propertyDepth: 0,
      });

      const depth0Table = depth0.schema.tables.get("chainFile");

      expect(depth0Table!.columns.has("rootValue")).toBe(true);
      expect(depth0Table!.columns.has("level1__value")).toBe(false);

      const depth1 = new SchemaBuilder();
      depth1.observeDiscoveryResults(discoveryResults, undefined, {
        propertyDepth: 1,
      });

      const depth1Table = depth1.schema.tables.get("chainFile");

      expect(depth1Table!.columns.has("rootValue")).toBe(true);
      expect(depth1Table!.columns.has("level1__value")).toBe(true);
      expect(depth1Table!.columns.has("level1__level2__value")).toBe(false);

      const depth2 = new SchemaBuilder();
      depth2.observeDiscoveryResults(discoveryResults, undefined, {
        propertyDepth: 2,
      });

      const depth2Table = depth2.schema.tables.get("chainFile");

      expect(depth2Table!.columns.has("level1__value")).toBe(true);
      expect(depth2Table!.columns.has("level1__level2__value")).toBe(true);
      expect(depth2Table!.columns.has("level1__level2__level3__value")).toBe(
        false,
      );
    });
  });

  describe("array selection", () => {
    it("does not create array-derived tables when expansion is disabled", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
              keywords: ["cosmos", "hub"],
            },
          },
        ]),
        undefined,
        { expandArrays: false },
      );

      expect(builder.schema.tables.has("chainFile__keywords")).toBe(false);

      const table = builder.schema.tables.get("chainFile");
      expect(table!.columns.has("chain_name")).toBe(true);
    });

    it("does not create a child table for an excluded array", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
              assets: [{ denom: "uatom" }],
            },
          },
        ]),
        undefined,
        { exclude: ["assets"] },
      );

      expect(builder.schema.tables.has("chainFile__assets")).toBe(false);
    });

    it("creates a child table for an included array", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
              assets: [{ denom: "uatom" }],
            },
          },
        ]),
        undefined,
        { include: ["assets"] },
      );

      expect(builder.schema.tables.has("chainFile__assets")).toBe(true);
    });

    it("filters properties within array elements", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              assets: [
                {
                  denom: "uatom",
                  description: "Atom",
                },
              ],
            },
          },
        ]),
        undefined,
        { exclude: ["assets.description"] },
      );

      const table = builder.schema.tables.get("chainFile__assets");

      expect(table).toBeDefined();
      expect(table!.columns.has("denom")).toBe(true);
      expect(table!.columns.has("description")).toBe(false);
    });

    it("applies nested-object depth within array elements", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              assets: [
                {
                  denom: "uatom",
                  metadata: {
                    display: "ATOM",
                    symbol: "ATOM",
                  },
                },
              ],
            },
          },
        ]),
        undefined,
        { propertyDepth: 1 },
      );

      const table = builder.schema.tables.get("chainFile__assets");

      expect(table).toBeDefined();
      expect(table!.columns.has("denom")).toBe(true);
      expect(table!.columns.has("metadata__display")).toBe(true);
      expect(table!.columns.has("metadata__symbol")).toBe(true);
    });
  });

  describe("structural columns", () => {
    it("observes structural columns regardless of property selection", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
              status: "live",
            },
          },
        ]),
        undefined,
        {
          include: [],
          exclude: ["chain_name", "status"],
        },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("resultId")).toBe(true);
      expect(table!.columns.has("parentResultId")).toBe(true);
      expect(table!.columns.has("chain_name")).toBe(false);
      expect(table!.columns.has("status")).toBe(false);
    });

    it("keeps inferred column names unprefixed", () => {
      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(
        createTestDiscoveryResults([
          {
            identity: new DiscoveryIdentity([0]),
            value: {
              chain_name: "cosmoshub",
            },
          },
        ]),
        undefined,
        { prefixColumns: "chainFile__" },
      );

      const table = builder.schema.tables.get("chainFile");

      expect(table!.columns.has("chain_name")).toBe(true);
      expect(table!.columns.has("chainFile__chain_name")).toBe(false);
    });

    it("rejects an inferred arrayIndex column that conflicts with structural metadata", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          identity: new DiscoveryIdentity(["alpha"]),
          value: {
            images: [
              {
                arrayIndex: 10,
                url: "https://example.com/image.png",
              },
            ],
          },
        },
      ]);

      const schemaBuilder = new SchemaBuilder();

      expect(() => {
        schemaBuilder.observeDiscoveryResults(discoveryResults);
      }).toThrow(
        /Payload property 'arrayIndex'.*conflicts with a reserved inferred column/i,
      );
    });
  });

  describe("captures", () => {
    it("does not infer capture columns by default", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          value: { chain_name: "cosmoshub" },
          captures: new Map([["source_name", "cosmoshub.json"]]),
        },
      ]);

      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(discoveryResults);

      const table = builder.schema.tables.get(ROOT_NODE_TYPE);

      expect(table).toBeDefined();
      expect(table!.columns.has("source_name")).toBe(false);
      expect(table!.columns.has("chain_name")).toBe(true);
    });

    it("infers scalar capture columns when enabled", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          value: { chain_name: "cosmoshub" },
          captures: new Map<string, StructuredValue>([
            ["source_name", "cosmoshub.json"],
            ["is_valid", true],
            ["chain_id", 1],
          ]),
        },
      ]);

      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(discoveryResults, undefined, {
        includeCaptures: true,
      });

      const table = builder.schema.tables.get(ROOT_NODE_TYPE)!;

      expect(table.columns.get("source_name")?.requireType()).toEqual(
        SQL_VARCHAR,
      );
      expect(table.columns.get("is_valid")?.requireType()).toEqual(SQL_BOOLEAN);
      expect(table.columns.get("chain_id")?.requireType()).toEqual(SQL_INTEGER);
    });

    it("infers structured captures as JSON columns without flattening them", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          captures: new Map<string, StructuredValue>([
            ["config", { enabled: true, version: 2 }],
            ["supported_assets", ["uatom", "uosmo"]],
          ]),
        },
      ]);

      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(discoveryResults, undefined, {
        includeCaptures: true,
      });

      const table = builder.schema.tables.get(ROOT_NODE_TYPE)!;

      expect(table.columns.get("config")?.requireType()).toEqual(SQL_JSON);
      expect(table.columns.get("supported_assets")?.requireType()).toEqual(
        SQL_JSON,
      );

      expect(table.columns.has("config__enabled")).toBe(false);
      expect(table.columns.has("config__version")).toBe(false);
    });

    it("marks a capture column nullable when a result does not contain it", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          captures: new Map<string, StructuredValue>([
            ["source_name", "first.json"],
          ]),
        },
        {
          captures: new Map<string, StructuredValue>(),
        },
      ]);

      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(discoveryResults, undefined, {
        includeCaptures: true,
      });

      const table = builder.schema.tables.get(ROOT_NODE_TYPE)!;

      expect(table.columns.get("source_name")?.nullable).toBe(true);
    });

    it("marks a capture column nullable when a capture value is null", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          captures: new Map<string, StructuredValue>([["source_name", null]]),
        },
      ]);

      const builder = new SchemaBuilder();

      builder.observeDiscoveryResults(discoveryResults, undefined, {
        includeCaptures: true,
      });

      const table = builder.schema.tables.get(ROOT_NODE_TYPE)!;

      expect(table.columns.get("source_name")?.nullable).toBe(true);
    });

    it("rejects a capture column that conflicts with a payload column", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          value: { chain_name: "cosmoshub" },
          captures: new Map<string, StructuredValue>([
            ["chain_name", "another-value"],
          ]),
        },
      ]);

      const builder = new SchemaBuilder();

      expect(() => {
        builder.observeDiscoveryResults(discoveryResults, undefined, {
          includeCaptures: true,
        });
      }).toThrow(
        /Capture 'chain_name' in nodeType 'chainFile' conflicts with an existing inferred column\./,
      );
    });

    it("rejects a capture column that conflicts with a reserved column", () => {
      const discoveryResults = createTestDiscoveryResults([
        {
          captures: new Map<string, StructuredValue>([["resultId", 123]]),
        },
      ]);

      const builder = new SchemaBuilder();

      expect(() => {
        builder.observeDiscoveryResults(discoveryResults, undefined, {
          includeCaptures: true,
        });
      }).toThrow(/resultId.*reserved|reserved.*resultId/i);
    });
  });
});
