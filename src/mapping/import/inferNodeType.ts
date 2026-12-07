import type { ExecutionContext } from "../../engine/ExecutionContext.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import { DatabaseBuilder } from "../inference/DatabaseBuilder.js";
import { SchemaBuilder } from "../inference/SchemaBuilder.js";
import type { InferOptions } from "../instruction/inferOptions.js";

export function inferNodeType(
  ctx: ExecutionContext,
  discoveryResults: DiscoveryResults,
  databaseName: string,
  nodeType: string,
  options?: InferOptions,
): void {
  const schemaBuilder = new SchemaBuilder();

  schemaBuilder.observeDiscoveryResults(discoveryResults, nodeType, options);

  const databaseBuilder = new DatabaseBuilder(
    databaseName,
    schemaBuilder.schema,
    discoveryResults,
  );

  const databases = databaseBuilder.buildTable(
    ctx.tx.databases,
    nodeType,
    options,
  );

  ctx.tx.databases = databases;
}
