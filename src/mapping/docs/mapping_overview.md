
# Mapping Overview

## Purpose

The Mapping module transforms external structured data into relational data through Discovery, schema inference, database construction, and custom Import.

Its responsibilities are:

1. **Discovery** — locate and describe data from external sources.
2. **Schema Inference** — infer relational tables and columns from selected discovered payloads.
3. **Database Construction** — construct and populate relational databases using inferred schemas and discovery results.
4. **Import** — execute ordered SQL and inference instructions to populate or transform a target database.
5. **Orchestration** — coordinate these operations and retain their latest results.

Mapping constructs and transforms relational data. It does not enforce business rules or perform business validation.

## High-Level Architecture

The broader ETL pipeline supports two distinct paths from discovered data into relational databases:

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
- **Custom Import** executes caller-defined rulesets to materialize selected discovery structures and perform explicit relational transformations.

These operations are distinct. `MappingOrchestrator.import()` does not automatically infer a complete schema or invoke database construction.

## Discovery

Discovery locates and describes data without imposing a relational schema.

A `DiscoveryRoot` combines a `DiscoverySource` with a root `DiscoveryNode`. The source determines where discovery begins; the discovery graph determines how values are navigated, matched, decoded, and described.

Discovery nodes can define:

- Navigation through source structures.
- Matching rules.
- Optional decoding.
- Captured values.
- Metadata associated with discovered objects.
- Child nodes that continue discovery within matched structures.

Matchers can inspect the current structured context. For example, property-name matchers can select named object properties, while element-index matchers can select particular positions within arrays.

Executing `DiscoveryRoot.discover()` produces `DiscoveryResults`, a collection of `DiscoveryResult` records.

Each result contains:

- `resultId` — an identifier within the result collection.
- `parentResultId` — the parent result identifier, or `null` for a root result.
- `nodeType` — the logical type assigned by the discovery graph.
- `identity` — the physical identity of the discovered object.
- `value` — the discovered payload.
- `metadata` — descriptive information about the result.
- `captures` — values explicitly captured during discovery.

Results are related through `resultId` and `parentResultId`, not nested child collections. Result identifiers and physical identities serve different purposes.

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

The staging interface allows SQL-based Import instructions to consume discovery data without depending directly on the discovery graph's navigation implementation.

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

### Capture Materialization

Discovery results may contain named captures in addition to their discovered payloads. By default, schema inference uses the payload to determine inferred columns and does not materialize captures as relational columns.

`InferOptions.includeCaptures` enables capture materialization when set to `true`. When enabled, captured values are added as columns to the inferred table for the corresponding discovery node type.

Capture values are materialized independently of payload property selection. The `include` and `exclude` options apply to payload properties and do not filter capture columns.

Captured scalar values are inferred using their corresponding SQL types. Structured capture values are stored as a single JSON column rather than being flattened into multiple relational columns.

Captures inherited from parent discovery contexts are available to child results. When a child result defines a capture with the same name as an inherited capture, the child's value takes precedence.

Capture names are used as column names; they are not automatically prefixed with the discovery node type. A capture name that conflicts with an inferred payload column or a reserved structural column causes inference to fail.

When a capture is absent or null in some observed results, the corresponding inferred column must be nullable.

## Database Construction

`DatabaseBuilder` constructs and populates a relational database from an inferred schema and the corresponding discovery results.

`DatabaseBuilder` uses the same `InferOptions` when materializing rows. When `includeCaptures` is enabled, it writes each result's captured values into the corresponding inferred capture columns. Missing capture values are represented as `null`, subject to the inferred column's nullability.

Construction includes:

- Creating inferred tables and columns.
- Adding structural identity columns.
- Recording parent-node information for child tables.
- Recording array-element positions where applicable.
- Populating rows from discovered payloads.
- Preserving identities as structured values rather than serialized identity strings.

### Structural Columns

Structural columns describe the relationship between relational rows and the discovered source structure. They are distinct from columns inferred from payload properties.

The structural metadata includes:

- `identity` — the physical identity associated with a relational row.
- `parentNodeType` — the discovery node type of the parent represented by a child row.
- `parentIdentity` — the physical identity of the parent.
- `arrayIndex` — the position of an element when a row represents an array element.

`arrayIndex` is populated for rows derived from array elements. It is nullable for rows that do not represent array elements, including synthetic rows subsequently introduced through custom Import transformations.

A DiscoveryResult identity and a relational row identity should not be assumed to represent the same concept in every case. In particular, rows created through custom Import do not necessarily originate from individual DiscoveryResults.

The builder rejects an existing target database and validates structural requirements before completing construction. The database is installed into the engine only after construction succeeds, so a failed build does not partially install the new database.

The current implementation rejects nested arrays when they would need to be represented as scalar values.

### Building a Business Database

`MappingOrchestrator.buildBusinessDatabase(engine, databaseName, nodeType)` provides the explicit operation for schema inference and database construction.

Discovery must run first. The method infers a schema from results matching the requested `nodeType`, builds and populates the database, and installs the completed database into the engine.

The default `nodeType` is `chainFile`.

This operation is separate from custom Import. Callers decide when to build an inferred database and which discovered node type should define it.

## Import

Import transforms discovered data into relational structures using an ordered collection of SQL and inference instructions.

Import is defined by an `ImportRuleset`, which contains an ordered sequence of `ImportInstruction` objects. Each instruction groups an import operation under a name and optional description.

The ruleset factory receives the configured `InputBatch`, allowing statements to be constructed using the appropriate SQL API.

Import supports two instruction types:

- **SQL instructions** contain an ordered sequence of SQL statements. They perform explicit relational operations against the databases available to the Import execution context.
- **Inference instructions** identify a discovery node type to materialize into the target business database. They use `SchemaBuilder` and `DatabaseBuilder` to infer and construct relational structures directly from in-memory `DiscoveryResults`.

Both instruction types belong to the same Import execution model. SQL provides explicit control over relational transformations, while inference materializes selected discovered structures without requiring every table and column to be defined manually.

Import does not perform physical discovery or business validation.

### Import Rulesets

An `ImportRuleset` defines an ordered collection of named import instructions.

Instructions execute in declared order. Later instructions may depend on tables or data produced by earlier instructions.

Rulesets may combine SQL and inference instructions. For example, an inference instruction can materialize an asset node type and its child tables, after which SQL instructions can add derived columns, calculate ownership values, or insert synthetic image rows.

Rulesets contain import operations, not database lifecycle management. The target database must exist before Import begins; creating it is not an instruction within the import transaction.

Custom Import rulesets may query and transform an existing inferred business database, provided it has been constructed before Import executes and the Import operation targets that database.

### Import Engine

The `ImportEngine` coordinates the execution of an `ImportRuleset` against a target business database.

Before execution, the Import Engine performs preflight validation. This includes:

- Validating the instruction configuration.
- Ensuring that the target business database exists.
- Requiring the discovery staging database when SQL instructions need it.
- Requiring `DiscoveryResults` when inference instructions are present.
- Rejecting SQL statements that attempt to control transaction boundaries or database selection.

SQL instructions execute against the databases available to the SQL execution context, including the discovery staging database when required.

Inference instructions operate directly on in-memory `DiscoveryResults`. They do not infer their source data from the relational staging database.

After preflight validation, instructions execute in declared order within a transaction against the target business database. The Import Engine controls the transaction lifecycle. Individual instructions cannot independently begin, commit, or select databases.

If all instructions succeed, the transaction commits. If an instruction fails, the transaction is rolled back, preventing earlier successful instructions from leaving partial changes in the target database.

Execution outcomes are represented by an `ImportReport`, which records instruction results, failures, and whether the import committed. Preflight errors are raised before transactional execution, while instruction execution failures are represented in the report.

## Orchestration

`MappingOrchestrator` coordinates the Mapping pipeline, including Discovery, staging database creation, inferred database construction, and custom Import.

Its principal operations are:

- `discovery()` — execute discovery and retain the resulting records.
- `buildDiscoveryDatabase()` — expose discovery results through a relational staging database.
- `buildBusinessDatabase()` — infer a schema and construct a populated business database.
- `import()` — execute a custom Import ruleset against a target database.

Discovery must run before operations that depend on its results.

The orchestrator ensures that the target business database exists before invoking `ImportEngine.import()`. Import execution is driven by the supplied `ImportRuleset`; inference is not automatically invoked to build the entire business database.

Inference is performed only when explicitly defined through inference instructions. This allows the orchestrator to coordinate a controlled import process in which selected discovery node types are materialized and subsequently transformed through SQL instructions.

Orchestration delegates schema inference, database construction, SQL execution, and transaction management to their respective components.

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
- SQL and inference instructions provide distinct mechanisms within the same Import execution model.
- Inference instructions materialize selected discovery node types directly from `DiscoveryResults`.
- Structural metadata describes relational identity and hierarchy independently of inferred payload properties.
- The staging interface separates discovery structure from SQL-based Import logic.
- SQL expressions provide the transformation mechanism for SQL Import instructions.
- Database construction is separate from transactional Import execution.
- The orchestrator coordinates stages without duplicating their responsibilities.
- Validation and business semantics remain outside Mapping.
