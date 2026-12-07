import { SQL_INTEGER } from "../../types/SqlType.js";
import type { DiscoveryResult } from "../discovery/DiscoveryResult.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import type { InferOptions } from "../instruction/inferOptions.js";
import type { StructuredValue } from "../value/StructuredValue.js";
import { ColumnSchema } from "./ColumnSchema.js";
import { DatabaseSchema } from "./DatabaseSchema.js";
import { PropertySelection } from "./PropertySelection.js";

export class SchemaBuilder {
  readonly schema = new DatabaseSchema();
  private propertySelection = new PropertySelection();

  public observeDiscoveryResults(
    discoveryResults: DiscoveryResults,
    nodeType?: string,
    options?: InferOptions,
  ): void {
    this.propertySelection = new PropertySelection(options);

    for (const result of discoveryResults.getAll()) {
      if (nodeType !== undefined && result.nodeType !== nodeType) {
        continue;
      }

      this.observeDiscoveryResult(result);
    }
  }

  private observeDiscoveryResult(result: DiscoveryResult): void {
    const tableName = result.nodeType;
    const table = this.schema.getOrCreateTable(tableName);

    if (!table.columns.has("resultId")) {
      table.columns.set(
        "resultId",
        new ColumnSchema("resultId", SQL_INTEGER, false),
      );
    }

    if (!table.columns.has("parentResultId")) {
      table.columns.set(
        "parentResultId",
        new ColumnSchema("parentResultId", SQL_INTEGER, true),
      );
    }

    const columns = new Map<string, unknown>();

    columns.set("resultId", result.resultId);
    columns.set("parentResultId", result.parentResultId);

    const payload = result.value;

    if (
      payload !== null &&
      typeof payload === "object" &&
      !Array.isArray(payload)
    ) {
      this.flattenObject(tableName, payload as StructuredValue, columns, []);
    }

    table.observeRow(columns);
  }

  private flattenObject(
    tableName: string,
    value: StructuredValue,
    columns: Map<string, unknown>,
    logicalPath: readonly string[],
  ): void {
    if (value === null || typeof value !== "object") {
      throw new Error("Schema inference requires a structured value.");
    }

    if (Array.isArray(value)) {
      throw new Error("An array must be observed as a child table.");
    }

    const visitObject = (
      object: Record<string, unknown>,
      path: readonly string[] = [],
      depth: number,
    ): void => {
      for (const [key, child] of Object.entries(object)) {
        const childPath = [...path, key];
        const logicalChildPath = [...logicalPath, ...childPath];

        if (this.propertySelection.isExcluded(logicalChildPath)) {
          continue;
        }

        if (this.propertySelection.shouldVisit(logicalChildPath) === false) {
          continue;
        }

        if (Array.isArray(child)) {
          if (!this.propertySelection.canExpandArrays()) {
            continue;
          }

          const childTableName = [tableName, ...childPath].join("__");

          this.schema.getOrCreateChildTable(
            childTableName,
            tableName,
            childPath.join("__"),
          );

          for (const element of child) {
            this.observeArrayElement(
              childTableName,
              element,
              tableName,
              childPath.join("__"),
              logicalChildPath,
            );
          }

          continue;
        }

        if (child !== null && typeof child === "object") {
          if (!this.propertySelection.canTraverseObject(depth)) {
            continue;
          }

          visitObject(child as Record<string, unknown>, childPath, depth + 1);

          continue;
        }

        if (
          this.propertySelection.shouldIncludeProperty(logicalChildPath) ===
          false
        ) {
          continue;
        }

        columns.set(childPath.join("__"), child);
      }
    };

    visitObject(value as Record<string, unknown>, [], 0);
  }

  private observeArrayElement(
    tableName: string,
    element: unknown,
    parentTableName: string,
    sourcePath: string,
    logicalPath: readonly string[],
  ): void {
    const table = this.schema.getOrCreateChildTable(
      tableName,
      parentTableName,
      sourcePath,
    );

    if (
      element !== null &&
      typeof element === "object" &&
      !Array.isArray(element)
    ) {
      const columns = new Map<string, unknown>();

      this.flattenObject(
        tableName,
        element as StructuredValue,
        columns,
        logicalPath,
      );

      table.observeRow(columns);

      return;
    }

    if (Array.isArray(element)) {
      throw new Error(
        `Nested array element in '${tableName}' is not supported.`,
      );
    }

    table.observeRow(new Map([["value", element]]));
  }
}
