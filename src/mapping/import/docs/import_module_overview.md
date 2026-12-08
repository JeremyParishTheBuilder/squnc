# Import Module Overview

## Purpose

The Import module transforms discovered data into relational data by executing ordered import instructions. It supports both explicit SQL transformations and schema inference-based materialization of selected discovery node types.

Import is responsible for:

- Defining reusable import rulesets and ordered instructions.
- Expressing relational transformations through the shared SQL DSL.
- Materializing selected discovery node types through inference instructions.
- Executing instructions against an engine and target business database.
- Validating import configuration and execution prerequisites.
- Managing transaction success and failure.
- Reporting instruction-level execution results.

Import operates within the Mapping pipeline but does not perform physical Discovery traversal or business validation. Inference-based materialization is performed only when explicitly defined through inference instructions, rather than automatically constructing the entire inferred business database.

## High-Level Architecture

```text
                 DiscoveryResults
                  /           \
                 /             \
                v               v
       Inference Instructions   Relational Staging
                |                    |
                |                    v
                |              SQL Instructions
                |                    |
                +---------+----------+
                          |
                          v
                    Import Ruleset
                          |
                          v
                    ImportEngine
                          |
                          v
                Target Business Database
                          |
                          v
                    ImportReport
```

The main components are:

- **ImportRuleset** defines an ordered collection of import instructions.
- **ImportInstruction** represents an individual import operation, either SQL-based or inference-based.
- **InputBatch** provides the SQL DSL used to construct SQL statements.
- **InferOptions** configures schema inference and database materialization for inference instructions.
- **ImportEngine** coordinates validation, instruction execution and transaction handling.
- **ImportReport** records the outcome of an import attempt.
- **MappingOrchestrator** coordinates Discovery and Import within the Mapping workflow.

## Import Rulesets

An `ImportRuleset` defines an ordered collection of import instructions. It has a required name, optional descriptive metadata, and an ordered sequence of instructions.

Rulesets provide the declarative definition of an import procedure. Instructions can be added to derive updated ruleset definitions, and rulesets support retrieval and validation.

A ruleset describes what to execute, not the execution state of a particular import run.

Rulesets may combine SQL and inference instructions. Instruction order is significant: later instructions may depend on tables or data materialized or transformed by earlier instructions.

## Import Instructions

An `ImportInstruction` represents a named import operation with optional descriptive metadata. Import instructions are discriminated by their `type` property and support two instruction types:

- **SQL instructions** contain an ordered collection of SQL statements constructed through the shared SQL DSL. They execute explicit relational operations against the databases available to the import execution context.
- **Inference instructions** identify a discovery node type to materialize into the target business database. They use `SchemaBuilder` and `DatabaseBuilder` to infer and construct relational structures from in-memory `DiscoveryResults`, optionally applying `InferOptions`.

SQL instructions provide explicit control over relational transformations, while inference instructions materialize selected discovery structures without requiring every table and column to be defined manually.

Inference instructions may provide `InferOptions` to configure schema inference and database materialization.

The `includeCaptures` option controls whether named Discovery captures are materialized as columns. It defaults to `false`, preserving the default behavior of inferring columns from discovered payloads only.

When enabled, captures are included in both schema inference and row materialization. Capture columns are independent of the payload-property `include` and `exclude` filters. Structured captures are represented as JSON columns rather than flattened relational properties.

Capture names are used directly as column names. A conflict between a capture name and a payload or reserved structural column causes inference to fail.

The same options must be applied consistently during schema inference and database construction so that the constructed rows match the inferred table definition.

Instructions execute in their defined order. They are not independent transactions: all instructions execute within the transaction managed by `ImportEngine`.

If an instruction fails during execution, the engine records the execution error in that instruction's result, rolls back the import transaction, and marks subsequent instructions as not executed. The instruction result does not use a separate `failed` status; failure is represented by the presence of an `error`.

## SQL DSL and Dialect Support

SQL instructions are constructed through an `InputBatch` implementation. This provides the shared SQL DSL for creating tables, inserting rows, selecting data, and composing expressions.

A ruleset factory receives the input batch used to construct its SQL statements. Its TypeScript type can be specific to a dialect, such as `PostgresInputBatch`.

`ImportEngine` obtains the configured input batch from the supplied `Engine` and passes it to the ruleset factory. The generic type used by the caller is a compile-time contract; it does not independently verify at runtime that the engine's configured dialect matches that type.

Import reuses the relational query and statement infrastructure rather than implementing a separate transformation language.

SQL instructions execute against the databases available to the SQL execution context. When SQL instructions require access to Discovery staging data, the discovery staging database must be available to the import execution.

## Discovery Staging Integration

SQL instructions can access Discovery results through the relational staging database constructed from `DiscoveryResults`.

The staging source exposes discovery data through relational tables, including fields representing:

- `resultId`
- `parentResultId`
- `nodeType`
- `identity`
- `value`
- `metadata`
- `captures`

SQL instructions can filter by `nodeType`, select and transform structured values using the shared expression system, and use result IDs to relate discovered records where the query facilities support the required relationships.

Structured values are accessed through shared SQL expressions such as `JSON_VALUE` and `JSON_QUERY`, rather than through an Import-specific JSON transformation language.

Discovery result identity, physical Discovery identity, and relational row identity are distinct concepts. SQL instructions determine how discovery data contributes to the target relational structures.

Inferred relational child tables can also contain structural columns that describe their relationship to parent records and their position in the source structure:

- `parentNodeType` identifies the discovery node type of the parent.
- `parentIdentity` identifies the physical identity of the parent.
- `arrayIndex` records the position of a row derived from an array element.

These columns are structural metadata rather than inferred payload properties. `arrayIndex` is nullable because rows introduced through SQL transformations, such as synthetic image rows, do not necessarily represent source array elements.

The staging interface does not imply that general-purpose ancestor or descendant navigation is available unless the relevant query expressions and execution paths implement it.

Inference instructions do not use the relational staging tables as their source. They operate directly on the in-memory `DiscoveryResults` collection. Consequently, inference-only rulesets do not require the discovery staging database.

## Import Execution

`ImportEngine.import()` accepts an import specification containing:

- The `Engine`.
- The `DiscoveryResults` collection when inference instructions are present.
- The discovery staging database name.
- The target business database name.
- A ruleset factory typed to the intended input batch.

The `ImportEngine` obtains the ruleset from the configured input batch and performs preflight validation before transactional execution.

Preflight validation checks the ruleset's execution prerequisites and constraints, including:

- The target business database exists.
- The discovery staging database exists when SQL instructions are present.
- `DiscoveryResults` are supplied when inference instructions are present.
- SQL instructions do not contain prohibited transaction-control or database-selection statements.

Inference instructions operate directly on in-memory `DiscoveryResults`. SQL instructions execute against the databases available to the SQL execution context, including the discovery staging database when required.

After preflight validation, instructions execute in declared order within a transaction against the target business database. The Import Engine controls the transaction lifecycle. Individual instructions cannot independently begin, commit, or select databases.

The engine coordinates execution in the following order:

1. Obtain the configured input batch and construct the ruleset.
2. Perform preflight validation of the ruleset and execution prerequisites.
3. Begin transactional execution against the target business database.
4. Execute instructions in declared order.
5. Commit if all instructions succeed; otherwise, roll back on an instruction failure.
6. Return an `ImportReport` describing the execution outcome.

If all instructions succeed, the transaction commits. If an instruction fails, the transaction is rolled back, preventing earlier successful instructions from leaving partial changes committed to the target database.

Preflight errors are raised before transactional execution and do not produce an execution report. Instruction execution failures are represented in the `ImportReport`.

## Import Reports

An `ImportReport` summarizes the outcome of an import attempt. It exposes overall success and commit status, along with instruction-level results.

Instruction results record the instruction and its execution status. Depending on the outcome, they can include an error and the index of the failing statement.

Instruction results expose an `executed` flag indicating whether the engine attempted the instruction:

- `executed`: the engine attempted the instruction, whether it completed successfully or encountered an execution error.
- `notExecuted`: the instruction was not attempted, typically because an earlier instruction failed.

An execution error is recorded in the instruction result's optional `error` field. A constraint violation in Validation is a separate concept and should not be confused with an Import instruction execution error.

On an Import instruction failure, the transaction is rolled back and subsequent instructions are marked as not executed. The report distinguishes instruction execution from successful transaction completion: an instruction may have been executed even though the overall import was rolled back.

Preflight errors that throw before transactional execution are not represented by these instruction statuses.

## Relationship to Discovery, Database Construction and Validation

Discovery locates external data and exposes its results through `DiscoveryResults`. Discovery staging database construction makes those results available to SQL instructions through a relational interface.

Schema inference and business database construction are separate Mapping operations. `DatabaseBuilder` materializes inferred relational structures from `DiscoveryResults`. Import can also perform selective inference-based materialization through explicit inference instructions, allowing selected node types and their inferred structures to be constructed as part of a custom import process.

`MappingOrchestrator` coordinates Discovery and Import. It retains the latest `DiscoveryResults` and `ImportReport`, ensures the target business database exists before invoking Import, and executes the supplied `ImportRuleset`.

`MappingOrchestrator.import()` does not automatically invoke full business database inference and construction. Inference is performed only when explicitly defined through inference instructions or through the separate business database construction operation.

Validation remains independent of Import execution. It evaluates business rules against relational data and produces validation results rather than import execution reports.

## Design Principles

- Define transformations declaratively through ordered import rulesets.
- Support explicit SQL transformations and selective inference-based materialization.
- Reuse the shared SQL DSL and relational query infrastructure.
- Keep instruction order explicit.
- Centralize transaction management in `ImportEngine`.
- Roll back failed imports rather than leave partial changes committed.
- Separate execution reports from validation reports.
- Keep physical Discovery, schema inference, database construction, Import and Validation as distinct responsibilities.
- Use the relational staging interface as the boundary between Discovery and SQL-based Import operations.
- Use in-memory `DiscoveryResults` as the source for inference instructions.