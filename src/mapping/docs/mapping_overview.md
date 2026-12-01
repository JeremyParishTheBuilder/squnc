# Mapping Overview

## Purpose

The Mapping module transforms external structured data into relational data through Discovery, schema inference, database construction, and custom Import.

Its current responsibilities are:

1. **Discovery** — locate and describe data from external sources.
2. **Schema Inference** — infer relational tables and columns from discovered payloads.
3. **Database Construction** — construct and populate a relational database using inferred schema and discovery results.
4. **Import** — execute SQL-based rulesets to transform discovery data into relational data.
5. **Orchestration** — coordinate these operations and retain their latest results.

Mapping does not enforce business rules or perform validation. Those responsibilities belong to downstream components.

## High-Level Architecture

The broader ETL pipeline supports the following operations:

```text
External Source
      |
      v
DiscoveryRoot
      |
      v
DiscoveryResults
      |
      +--------------------------+
      |                          |
      v                          v
Discovery Staging Source    Schema Inference
      |                          |
      v                          v
ImportRuleset              Inferred Schema
      |                          |
      v                          v
ImportEngine               Database Construction
      |                          |
      v                          v
Relational Database        Populated Business Database
```

The two paths serve different purposes:

- **Inferred construction** derives a schema from discovered payloads and populates a database directly.
- **Custom Import** executes caller-defined SQL rulesets against discovery staging data to populate or transform a target database.

These operations are distinct. `MappingOrchestrator.import()` does not automatically infer a schema or invoke database construction.

## Discovery

Discovery locates and describes data without imposing a relational schema.

A `DiscoveryRoot` combines a `DiscoverySource` with a root `DiscoveryNode`. The source determines where discovery begins; the discovery graph determines how values are navigated, matched, decoded, and described.

Discovery nodes can define:

- Navigation through source structures.
- Matching rules.
- Optional decoding.
- Captured values.
- Metadata associated with discovered objects.

Executing `DiscoveryRoot.discover()` produces `DiscoveryResults`, a collection of `DiscoveryResult` records.

Each result contains:

- `resultId` — an identifier within the result collection.
- `parentResultId` — the parent result identifier, or `null` for a root result.
- `nodeType` — the logical type assigned by the discovery graph.
- `identity` — the physical identity of the discovered object.
- `value` — the discovered payload.
- `metadata` — descriptive information about the result.
- `captures` — values explicitly captured during discovery.

Results are related through `resultId` and `parentResultId`, not nested child arrays. Result identifiers and physical identities serve different purposes.

Discovery describes discovered data and exposes its structure to downstream operations. It does not determine the final relational schema.

### Discovery Sources

`DiscoverySource` abstracts the origin of discovered data. Discovery depends on this abstraction rather than a particular storage medium.

Sources can represent filesystem objects, structured documents, or other supported external data. Available source implementations determine which origins can be used.

A source provides the root value from which discovery proceeds.

### Discovery Staging Interface

`DiscoveryResults` can be exposed as a relational staging source named `discovery`.

The staging representation makes discovery records available to SQL queries. Consumers can filter by `nodeType`, inspect `value`, `metadata`, and `captures`, and relate records through their result identifiers.

The staging contract includes:

- `resultId`
- `parentResultId`
- `nodeType`
- `identity`
- `value`
- `metadata`
- `captures`

Structured fields are represented as JSON values. SQL expressions can extract scalar or structured values where supported by the expression implementation.

The staging interface allows Import to consume discovery data without depending directly on the discovery graph's navigation implementation.

## Schema Inference

`SchemaBuilder` infers a relational schema by observing structured payloads in `DiscoveryResults`.

Inference can be restricted to a particular `nodeType`, allowing the caller to select which discovered records define the schema.

The current inference behavior includes:

- Mapping object properties to relational columns.
- Flattening nested objects into columns with path-based names.
- Representing arrays as child tables.
- Flattening object elements into columns in child tables.
- Representing scalar array elements through a `value` column.
- Tracking nullable columns when properties are absent or null.
- Creating child-table definitions even when observed arrays are empty.
- Combining compatible observed scalar types into a common SQL type where possible, such as integer and decimal observations producing a decimal column.

Incompatible scalar types cause inference to fail. A column whose observations are exclusively null cannot have its type inferred and also causes failure.

Schema inference describes the relational structure implied by observed payloads. It does not enforce business rules or guarantee that the inferred schema represents every possible source value.

## Database Construction

`DatabaseBuilder` constructs and populates a relational database from an inferred schema and the corresponding discovery results.

Construction includes:

- Creating inferred tables and columns.
- Adding structural identity columns.
- Recording parent-node information for child tables.
- Populating rows from discovered payloads.
- Preserving discovery identities as structured values rather than serialized identity strings.

The builder rejects an existing target database and validates structural requirements before completing construction. The database is installed into the engine only after the build succeeds, so a failed build does not partially install the new database.

The current implementation rejects nested arrays when they would need to be represented as scalar values.

### Building a Business Database

`MappingOrchestrator.buildBusinessDatabase(engine, databaseName, nodeType)` provides the explicit operation for schema inference and database construction.

Discovery must run first. The method infers a schema from results matching the requested `nodeType`, builds and populates the database, and installs the completed database into the engine.

The default `nodeType` is `chainFile`.

This operation is separate from custom Import. Callers decide when to build an inferred database and which discovered node type should define it.

## Import

Import transforms discovery data into relational tables using SQL statements.

Import is defined by an `ImportRuleset`, which contains an ordered sequence of `ImportInstruction` objects. Each instruction groups statements under a name and optional description.

The ruleset factory receives the configured `InputBatch`, allowing statements to be constructed using the appropriate SQL API.

An import can create tables, select and transform discovery data, and insert resulting rows. Import rulesets can also perform custom transformations against an existing inferred business database, including updates using values from other tables or joined source relations through `UPDATE ... FROM`.

Import does not perform Discovery or schema inference itself. It consumes discovery data made available through the relational staging interface.

### Import Rulesets

`ImportRuleset` defines the work to execute. Instructions and their statements execute in declared order.

Rulesets contain import operations, not database lifecycle management. The target database must exist before import begins; creating it is not an instruction within the import transaction.

Custom Import rulesets may query and transform the inferred business database, provided it has been constructed before Import executes and the Import operation targets that database.

## Import

Import transforms discovered data into relational structures. It operates on `DiscoveryResults` and supports two types of import instructions: SQL instructions and inference instructions.

Import instructions are discriminated by their `type` property:

- **SQL instructions** contain an ordered sequence of SQL statements. They perform explicit relational operations against the databases available to the import execution context.
- **Inference instructions** identify a discovery node type to materialize into the business database. They use `SchemaBuilder` and `DatabaseBuilder` to infer and construct relational structures from in-memory `DiscoveryResults`, optionally applying inference configuration through `InferOptions`.

Both instruction types are part of the same Import execution model. SQL provides explicit control over relational transformations, while inference provides a means of materializing discovered structures without requiring every table and column to be defined manually.

Import does not perform physical discovery or business validation.

### Import Rulesets

An `ImportRuleset` defines an ordered collection of named import instructions.

Each instruction represents a distinct import operation. Instructions may execute SQL statements or materialize a discovery node type through inference. The order of instructions is significant: later instructions may depend on tables or data produced by earlier instructions.

Rulesets provide the declarative definition of an import operation, while the Import Engine is responsible for validating and executing that definition.

Rulesets may combine SQL and inference instructions. This allows inferred relational structures to be materialized and subsequently transformed through SQL within the same import transaction.

### Import Engine

The `ImportEngine` coordinates the execution of an `ImportRuleset` against a target business database.

Before execution, the Import Engine performs preflight validation. This includes validating the instruction configuration, ensuring that the target business database exists, requiring the discovery database when SQL instructions are present, requiring `DiscoveryResults` when inference instructions are present, and rejecting SQL statements that attempt to control transaction boundaries or database selection.

Inference instructions operate directly on in-memory `DiscoveryResults`. SQL instructions execute against the databases available to the SQL execution context, including the discovery staging database when required.

After preflight validation, instructions execute in declared order within a transaction against the target business database. The Import Engine controls the transaction lifecycle. Individual instructions cannot independently begin, commit, or select databases.

If all instructions succeed, the transaction commits. If an instruction fails, the transaction is rolled back, preventing earlier successful instructions from leaving partial changes in the target database.

Execution outcomes are represented by an `ImportReport`, which records instruction results, failures and whether the import committed. Preflight errors are raised before transactional execution, while instruction execution failures are represented in the report.

## Orchestration

`MappingOrchestrator` coordinates the Mapping pipeline, including Discovery and Import.

The orchestrator ensures that the target business database exists before invoking `ImportEngine.import()`. Import execution is driven by the supplied `ImportRuleset`; inference is not automatically invoked to build the entire business database.

Inference is performed only when explicitly defined through inference instructions. This allows the orchestrator to coordinate a controlled import process in which selected discovery node types are materialized and subsequently transformed through SQL instructions, rather than implicitly constructing every inferred structure.

## Downstream Responsibilities

The broader ETL pipeline continues beyond Mapping:

- **Relational Engine** — manages relational state, queries, mutations, and structural integrity.
- **Validation** — checks business rules and reports violations.
- **Export** — produces external representations of relational data.

Mapping constructs and transforms data but does not replace these responsibilities.

## Design Principles

- Discovery locates and describes data; it does not determine the final relational schema.
- Discovery results are related by result identifiers rather than nested child collections.
- Physical identity and discovery-result identity are distinct.
- Schema inference and database construction can operate directly on discovery results.
- Custom Import remains a separate, explicitly invoked workflow.
- The staging interface separates discovery structure from Import logic.
- SQL expressions provide the transformation mechanism for Import.
- Database construction is separate from transactional Import execution.
- The orchestrator coordinates stages without duplicating their responsibilities.
- Validation and business semantics remain outside Mapping.