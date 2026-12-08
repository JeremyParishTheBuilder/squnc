import { DiscoveryIdentity } from "../../src/mapping/discovery/DiscoveryIdentity.ts";
import type { DiscoveryResultId } from "../../src/mapping/discovery/DiscoveryResult.ts";
import { DiscoveryResults } from "../../src/mapping/discovery/DiscoveryResults.ts";
import type { InferOptions } from "../../src/mapping/instruction/inferOptions.ts";
import { DatabaseBuilder } from "../../src/mapping/inference/DatabaseBuilder.ts";
import { SchemaBuilder } from "../../src/mapping/inference/SchemaBuilder.ts";
import type { StructuredValue } from "../../src/mapping/value/StructuredValue.ts";
import { Databases } from "../../src/relational/Databases.ts";
import type { Statement } from "../../src/statements/Statement.ts";
import { createTestPostgresSql, freshEngine } from "./engineHelpers.ts";

export const ROOT_NODE_TYPE = "chainFile";
export const IMPORT_DATABASE_NAME = "Test Registry";

export interface TestDiscoveryResult {
  readonly identity?: DiscoveryIdentity;
  readonly parentResultId?: number | null;
  readonly value?: StructuredValue;
  readonly nodeType?: string;
  readonly captures?: ReadonlyMap<string, StructuredValue>;
}

export function createTestDiscoveryResults(
  results: readonly TestDiscoveryResult[],
  nodeType = ROOT_NODE_TYPE,
): DiscoveryResults {
  const discoveryResults = new DiscoveryResults();

  for (const result of results) {
    discoveryResults.createDiscoveryResult(
      result.parentResultId as DiscoveryResultId,
      result.nodeType ?? nodeType,
      result.identity ?? new DiscoveryIdentity([0]),
      result.value ?? {},
      {},
      new Map(result.captures ?? []),
    );
  }

  return discoveryResults;
}

export function buildImportDatabase(
  results: readonly TestDiscoveryResult[],
  options?: InferOptions,
) {
  const { builder, schemaBuilder } = createDatabaseBuilder(results, options);

  const databases = builder.buildDatabase(new Databases());

  return {
    database: databases.requireByName(IMPORT_DATABASE_NAME),
    schema: schemaBuilder.schema,
  };
}

export function createDatabaseBuilder(
  results: readonly TestDiscoveryResult[],
  options?: InferOptions,
) {
  const discoveryResults = createTestDiscoveryResults(results);

  const schemaBuilder = new SchemaBuilder();
  schemaBuilder.observeDiscoveryResults(discoveryResults, undefined, options);

  const builder = new DatabaseBuilder(
    IMPORT_DATABASE_NAME,
    schemaBuilder.schema,
    discoveryResults,
  );

  return { builder, schemaBuilder };
}

export function readCell(
  database: ReturnType<typeof buildImportDatabase>["database"],
  tableName: string,
  rowIndex: number,
  columnName: string,
): unknown {
  const table = database.tables.requireByName(tableName);
  const column = table.columns.requireByName(columnName);
  const row = table.requireRow(rowIndex);

  return row[column.position];
}

export function createTestStatement(): Statement {
  const sql = createTestPostgresSql(freshEngine());

  return sql.createTable("abc").asStatement();
}
