import { SQL_INTEGER } from "../../types/SqlType.js";
import type { DiscoveryResult } from "../discovery/DiscoveryResult.js";
import type { DiscoveryResults } from "../discovery/DiscoveryResults.js";
import type { StructuredValue } from "../value/StructuredValue.js";
import { ColumnSchema } from "./ColumnSchema.js";
import { DatabaseSchema } from "./DatabaseSchema.js";

export class SchemaBuilder {
  readonly schema = new DatabaseSchema();

  observeDiscoveryResults(discoveryResults: DiscoveryResults): void {
    for (const result of discoveryResults.getAll()) {
      this.observeDiscoveryResult(result);
    }
  }

  observeDiscoveryResult(result: DiscoveryResult): void {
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
      this.flattenObject(tableName, payload as StructuredValue, columns);
    }

    table.observeRow(columns);
  }

  flattenObject(
    tableName: string,
    value: StructuredValue,
    columns: Map<string, unknown>,
    //parentTableName?: string,
    //sourcePath?: string,
  ): void {
    if (value === null || typeof value !== "object") {
      throw new Error("Schema inference requires a structured value.");
    }

    if (Array.isArray(value)) {
      throw new Error("An array must be observed as a child table.");
    }

    // const table = parentTableName // TODO
    //   ? this.schema.getOrCreateChildTable(
    //       tableName,
    //       parentTableName,
    //       sourcePath!,
    //     )
    //   : this.schema.getOrCreateTable(tableName);

    const visitObject = (
      object: Record<string, unknown>,
      path: readonly string[] = [],
    ): void => {
      for (const [key, child] of Object.entries(object)) {
        const childPath = [...path, key];

        if (Array.isArray(child)) {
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
            );
          }

          continue;
        }

        if (child !== null && typeof child === "object") {
          visitObject(child as Record<string, unknown>, childPath);

          continue;
        }

        columns.set(childPath.join("__"), child);
      }
    };

    visitObject(value as Record<string, unknown>);
    //table.observeRow(columns);//you said I don't need to force this? // TODO
  }

  private observeArrayElement(
    tableName: string,
    element: unknown,
    parentTableName: string,
    sourcePath: string,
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

      this.flattenObject(tableName, element as StructuredValue, columns);

      table.observeRow(columns);

      // this.observeObject(
      //   tableName,
      //   element as StructuredValue,
      //   parentTableName,
      //   sourcePath,
      // ); // TODO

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
