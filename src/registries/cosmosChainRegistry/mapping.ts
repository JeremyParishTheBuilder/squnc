import { EngineRegistry } from "../../engine/EngineRegistry.js";
import type { PostgresInputBatch } from "../../input/PostgresInputBatch.js";
import { DEFAULT_DISCOVERY_DATABASE_NAME } from "../../mapping/discovery/DiscoveryDatabaseBuilder.js";
import { MappingOrchestrator } from "../../mapping/pipeline/MappingOrchestrator.js";
import { chainRegistry_DiscoveryDefinition } from "./discovery.js";
import { chainRegistry_ImportRuleset } from "./import.js";

export function runMappingOrchestration(
  engineName: string = "DEFAULT",
  businessDatabaseName: string = "Cosmos Chain Registry",
  discoveryDatabaseName: string = DEFAULT_DISCOVERY_DATABASE_NAME,
) {
  const mapping = new MappingOrchestrator();

  const discoveryRoot = chainRegistry_DiscoveryDefinition();
  const discoveryResults = mapping.discovery(discoveryRoot);

  const engine = EngineRegistry.getInstance().engine(engineName);

  //mapping.buildBusinessDatabase(engine, businessDatabaseName); // TODO

  mapping.import<PostgresInputBatch>({
    engine,
    discoveryResults,
    businessDatabaseName,
    discoveryDatabaseName,
    ruleset: chainRegistry_ImportRuleset,
  });

  console.log(JSON.stringify(mapping.importReport, null, 2));
}
