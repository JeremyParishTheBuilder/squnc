import type { ColumnId } from "../../relational/Column.js";
import type { Databases } from "../../relational/Databases.js";
import type { ColumnInput } from "../../types/ColumnInput.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import type { DiscoveryIdentity } from "../discovery/DiscoveryIdentity.js";
import type { DatabaseSchema } from "./DatabaseSchema.js";
import type { StructuredValue } from "../value/StructuredValue.js";
import { SQL_INTEGER, SQL_JSON, SQL_VARCHAR } from "../../types/SqlType.js";
import type { DiscoveryResultId } from "../discovery/DiscoveryResult.js";
import type { TableSchema } from "./TableSchema.js";
import type { Database } from "../../relational/Database.js";
import type { InferOptions } from "../instruction/inferOptions.js";

const IDENTITY_COLUMN = "identity";
const PARENT_NODE_TYPE_COLUMN = "parentNodeType";
const PARENT_IDENTITY_COLUMN = "parentIdentity";
export const ARRAY_INDEX_COLUMN = "arrayIndex";

type RowValues = Map<string, ColumnInput>;

interface ParentRow {
  nodeType: string;
  identity: DiscoveryIdentity;
}

export class DatabaseBuilder {
  constructor(
    private readonly databaseName: string,
    private readonly schema: DatabaseSchema,
    private readonly discoveryResults: DiscoveryResults,
  ) {}

  buildTable(
    databases: Databases,
    nodeType: string,
    options?: InferOptions,
  ): Databases {
    let database = databases.requireByName(this.databaseName);
    const selectedTables = this.selectTablesForNodeType(nodeType);

    // Fail before making changes if any selected table already exists.
    for (const tableSchema of selectedTables) {
      if (database.tables.getByName(tableSchema.name)) {
        throw new Error(
          `Table '${tableSchema.name}' already exists in ` +
            `database '${this.databaseName}'.`,
        );
      }
    }

    // Validate only the selected schema.
    this.validateStructuralColumns(selectedTables);

    // Create the selected tables and their columns.
    database = this.createTables(database, selectedTables, options);

    // Materialize only the DiscoveryResults for this nodeType.
    const rowsByTable = this.materializeRows(selectedTables, nodeType, options);

    // Insert the resulting rows.
    database = this.insertRows(database, rowsByTable, options);

    // Return the updated database collection.
    return databases.update(database);
  }

  private selectTablesForNodeType(nodeType: string): TableSchema[] {
    const root = this.schema.tables.get(nodeType);

    if (!root) {
      throw new Error(`No inferred schema exists for nodeType '${nodeType}'.`);
    }

    const selected = new Set<string>([nodeType]);

    let changed = true;

    while (changed) {
      changed = false;

      for (const table of this.schema.tables.values()) {
        if (
          table.parentTableName !== undefined &&
          selected.has(table.parentTableName) &&
          !selected.has(table.name)
        ) {
          selected.add(table.name);
          changed = true;
        }
      }
    }

    return [...this.schema.tables.values()].filter((table) =>
      selected.has(table.name),
    );
  }

  private materializeRows(
    selectedTables: readonly TableSchema[],
    nodeType: string,
    options?: InferOptions,
  ): Map<string, RowValues[]> {
    const selectedTableNames = new Set(
      selectedTables.map((table) => table.name),
    );

    const rowsByTable = new Map<string, RowValues[]>();

    for (const result of this.discoveryResults.getAll()) {
      if (result.nodeType !== nodeType) {
        continue;
      }

      const value = result.value;

      const payload =
        value !== null && typeof value === "object" && !Array.isArray(value)
          ? (value as Record<string, unknown>)
          : {};

      this.appendObjectRow(
        result.nodeType,
        payload,
        result.identity,
        undefined,
        rowsByTable,
        result.resultId,
        result.parentResultId ?? null,
        undefined,
        options?.includeCaptures ? result.captures : undefined,
      );
    }

    for (const tableName of rowsByTable.keys()) {
      if (!selectedTableNames.has(tableName)) {
        throw new Error(
          `Materialized table '${tableName}' is outside the selected schema.`,
        );
      }
    }

    return rowsByTable;
  }

  private createTables(
    database: Database,
    selectedTables: readonly TableSchema[],
    options?: InferOptions,
  ): Database {
    for (const tableSchema of selectedTables) {
      database = database.createTable({
        name: tableSchema.name,
      });

      let table = database.tables.requireByName(tableSchema.name);

      for (const columnSchema of tableSchema.columns.values()) {
        table = table.createColumn({
          name: this.columnName(columnSchema.name, options),
          type: columnSchema.requireType(),
          nullable: columnSchema.nullable,
        });
      }

      table = table.createColumn({
        name: this.columnName(IDENTITY_COLUMN, options),
        type: SQL_JSON,
        nullable: false,
      });

      if (tableSchema.parentTableName !== undefined) {
        table = table.createColumn({
          name: this.columnName(PARENT_NODE_TYPE_COLUMN, options),
          type: SQL_VARCHAR,
          nullable: false,
        });

        table = table.createColumn({
          name: this.columnName(PARENT_IDENTITY_COLUMN, options),
          type: SQL_JSON,
          nullable: false,
        });

        table = table.createColumn({
          name: this.columnName(ARRAY_INDEX_COLUMN, options),
          type: SQL_INTEGER,
          nullable: true,
        });
      }

      database = database.updateTable(table);
    }

    return database;
  }

  private insertRows(
    database: Database,
    rowsByTable: Map<string, RowValues[]>,
    options?: InferOptions,
  ): Database {
    for (const [tableName, rows] of rowsByTable) {
      const table = database.tables.requireByName(tableName);

      const inserts: Map<ColumnId, ColumnInput>[] = rows.map((row) => {
        const insert = new Map<ColumnId, ColumnInput>();

        for (const column of table.columns.values()) {
          const originalName = options?.prefixColumns
            ? column.name.slice(options.prefixColumns.length)
            : column.name;

          const value = row.has(originalName) ? row.get(originalName)! : null;

          insert.set(column.id, value);
        }

        return insert;
      });

      database = database.addRows(tableName, inserts);
    }

    return database;
  }

  private mergeRows(
    target: Map<string, RowValues[]>,
    source: Map<string, RowValues[]>,
  ): void {
    for (const [tableName, rows] of source) {
      const existing = target.get(tableName);

      if (existing) {
        existing.push(...rows);
      } else {
        target.set(tableName, rows);
      }
    }
  }

  public buildDatabase(databases: Databases): Databases {
    if (databases.getByName(this.databaseName)) {
      throw new Error(`Database '${this.databaseName}' already exists.`);
    }

    const schemaTables = [...this.schema.tables.values()];

    this.validateStructuralColumns(schemaTables);

    const updatedDatabases = databases.create({
      name: this.databaseName,
    });

    let database = updatedDatabases.requireByName(this.databaseName);

    database = this.createTables(database, schemaTables);

    const rowsByTable = new Map<string, RowValues[]>();

    const rootTables = schemaTables.filter(
      (table) => table.parentTableName === undefined,
    );

    for (const rootTable of rootTables) {
      const selectedTable = this.selectTablesForNodeType(rootTable.name);

      const rootRows = this.materializeRows(selectedTable, rootTable.name);

      this.mergeRows(rowsByTable, rootRows);
    }

    // Bind column names to IDs and insert all rows.
    database = this.insertRows(database, rowsByTable);

    return updatedDatabases.update(database);
  }

  private validateStructuralColumns(
    selectedTables: readonly TableSchema[],
  ): void {
    for (const table of selectedTables) {
      const reserved = [
        IDENTITY_COLUMN,
        ...(table.parentTableName !== undefined
          ? [
              PARENT_NODE_TYPE_COLUMN,
              PARENT_IDENTITY_COLUMN,
              ARRAY_INDEX_COLUMN,
            ]
          : []),
      ];

      for (const name of reserved) {
        if (table.columns.has(name)) {
          throw new Error(
            `Inferred column '${name}' in table '${table.name}' ` +
              "conflicts with a structural column.",
          );
        }
      }

      if (
        table.parentTableName !== undefined &&
        !this.schema.tables.has(table.parentTableName)
      ) {
        throw new Error(
          `Parent table '${table.parentTableName}' for ` +
            `'${table.name}' does not exist in the inferred schema.`,
        );
      }
    }
  }

  private columnName(name: string, options?: InferOptions): string {
    return options?.prefixColumns ? `${options.prefixColumns}${name}` : name;
  }

  private appendObjectRow(
    tableName: string,
    object: Record<string, unknown>,
    identity: DiscoveryIdentity,
    parent: ParentRow | undefined,
    rowsByTable: Map<string, RowValues[]>,
    resultId?: DiscoveryResultId,
    parentResultId?: DiscoveryResultId | null,
    arrayIndex?: number,
    captures?: Map<string, StructuredValue>,
  ): void {
    const row: RowValues = new Map();

    row.set(IDENTITY_COLUMN, [...identity.parts] as StructuredValue);

    if (resultId !== undefined) {
      row.set("resultId", resultId as ColumnInput);
    }

    if (parentResultId !== undefined) {
      row.set("parentResultId", parentResultId as ColumnInput);
    }

    if (parent !== undefined) {
      row.set(PARENT_NODE_TYPE_COLUMN, parent.nodeType);
      row.set(PARENT_IDENTITY_COLUMN, [
        ...parent.identity.parts,
      ] as StructuredValue);
    }

    if (arrayIndex !== undefined) {
      row.set(ARRAY_INDEX_COLUMN, arrayIndex);
    }

    const arrays: {
      tableName: string;
      sourcePath: string[];
      values: unknown[];
    }[] = [];

    const inferredTable = this.schema.tables.get(tableName);

    if (!inferredTable) {
      throw new Error(`No inferred table '${tableName}' exists.`);
    }

    const visit = (
      current: Record<string, unknown>,
      path: readonly string[] = [],
    ): void => {
      for (const [key, value] of Object.entries(current)) {
        const childPath = [...path, key];
        const columnName = childPath.join("__");

        if (Array.isArray(value)) {
          const childTableName = [tableName, ...childPath].join("__");

          if (this.schema.tables.has(childTableName)) {
            arrays.push({
              tableName: [tableName, ...childPath].join("__"),
              sourcePath: [...childPath],
              values: value,
            });
          }

          continue;
        }

        if (value !== null && typeof value === "object") {
          visit(value as Record<string, unknown>, childPath);

          continue;
        }

        if (inferredTable.columns.has(columnName)) {
          row.set(childPath.join("__"), value as ColumnInput);
        }
      }
    };

    visit(object);

    if (captures) {
      const inferredTable = this.schema.tables.get(tableName);

      if (!inferredTable) {
        throw new Error(`No inferred table '${tableName}' exists.`);
      }

      for (const [name, value] of captures) {
        if (!inferredTable.columns.has(name)) {
          continue;
        }

        row.set(name, value as ColumnInput);
      }
    }

    this.addRow(rowsByTable, tableName, row);

    for (const array of arrays) {
      const childTable = this.schema.tables.get(array.tableName);

      if (!childTable) {
        throw new Error(`No inferred table '${array.tableName}' exists.`);
      }

      if (childTable.parentTableName !== tableName) {
        throw new Error(
          `Inferred parent mismatch for table '${array.tableName}'.`,
        );
      }

      array.values.forEach((element, index) => {
        const childIdentity = identity.append(index);
        const childParent: ParentRow = {
          nodeType: tableName,
          identity,
        };

        if (
          element !== null &&
          typeof element === "object" &&
          !Array.isArray(element)
        ) {
          this.appendObjectRow(
            array.tableName,
            element as Record<string, unknown>,
            childIdentity,
            childParent,
            rowsByTable,
            undefined,
            undefined,
            index,
          );

          return;
        }

        if (Array.isArray(element)) {
          throw new Error(
            `Nested array element in '${array.tableName}' ` +
              "is not supported as a scalar value.",
          );
        }

        this.addRow(
          rowsByTable,
          array.tableName,
          new Map<string, ColumnInput>([
            ["value", element as ColumnInput],
            [IDENTITY_COLUMN, [...childIdentity.parts] as StructuredValue],
            [PARENT_NODE_TYPE_COLUMN, tableName],
            [PARENT_IDENTITY_COLUMN, [...identity.parts] as StructuredValue],
            [ARRAY_INDEX_COLUMN, index],
          ]),
        );
      });
    }
  }

  private addRow(
    rowsByTable: Map<string, RowValues[]>,
    tableName: string,
    row: RowValues,
  ): void {
    let rows = rowsByTable.get(tableName);

    if (!rows) {
      rows = [];
      rowsByTable.set(tableName, rows);
    }

    rows.push(row);
  }
}
