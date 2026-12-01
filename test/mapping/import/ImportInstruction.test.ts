import { describe, expect, it } from "vitest";
import {
  IMPORT_INSTRUCTION_TYPE,
  InferImportInstruction,
  SqlImportInstruction,
} from "../../../src/mapping/import/ImportInstruction.ts";
import type { InferOptions } from "../../../src/mapping/import/inferOptions.ts";
import { createTestStatement } from "../../utils/importHelpers.ts";

describe("ImportInstruction", () => {
  describe("SqlImportInstruction", () => {
    it("creates an SQL instruction with the supplied statements", () => {
      const statements = [createTestStatement(), createTestStatement()];

      const instruction = new SqlImportInstruction({
        name: "Create Tables",
        description: "Creates the business tables",
        category: "schema",
        statements,
      });

      expect(instruction.type).toBe(IMPORT_INSTRUCTION_TYPE.SQL);
      expect(instruction.name).toBe("Create Tables");
      expect(instruction.description).toBe("Creates the business tables");
      expect(instruction.category).toBe("schema");
      expect(instruction.statements).toEqual(statements);
    });

    it("rejects an empty statements array", () => {
      expect(
        () =>
          new SqlImportInstruction({
            name: "Empty SQL",
            statements: [],
          }),
      ).toThrow(/statement/i);
    });

    it("requires a name", () => {
      expect(
        () =>
          new SqlImportInstruction({
            name: "   ",
            statements: [createTestStatement()],
          }),
      ).toThrow(/name/i);
    });
  });

  describe("InferImportInstruction", () => {
    it("creates an inference instruction with the supplied node type", () => {
      const instruction = new InferImportInstruction({
        name: "Infer Chains",
        description: "Infers chain directory data",
        category: "inference",
        nodeType: "chainDirectory",
      });

      expect(instruction.type).toBe(IMPORT_INSTRUCTION_TYPE.INFER);
      expect(instruction.name).toBe("Infer Chains");
      expect(instruction.description).toBe("Infers chain directory data");
      expect(instruction.category).toBe("inference");
      expect(instruction.nodeType).toBe("chainDirectory");
      expect(instruction.options).toBeUndefined();
    });

    it("preserves the supplied inference options", () => {
      const options: InferOptions = {
        prefixColumns: "chainDirectory__",
        exclude: ["metadata"],
        expandArrays: true,
        propertyDepth: 2,
      };

      const instruction = new InferImportInstruction({
        name: "Infer Chains",
        nodeType: "chainDirectory",
        options,
      });

      expect(instruction.options).toEqual(options);
    });

    it("rejects an empty node type", () => {
      expect(
        () =>
          new InferImportInstruction({
            name: "Invalid Inference",
            nodeType: " ",
          }),
      ).toThrow(/nodeType/i);
    });

    it("rejects an empty prefixColumns option", () => {
      expect(
        () =>
          new InferImportInstruction({
            name: "Invalid Prefix",
            nodeType: "chainDirectory",
            options: {
              prefixColumns: "",
            },
          }),
      ).toThrow(/Column prefix/i);
    });

    it("rejects include and exclude selectors together", () => {
      expect(
        () =>
          new InferImportInstruction({
            name: "Conflicting Selectors",
            nodeType: "chainDirectory",
            options: {
              include: ["chain_name"],
              exclude: ["metadata"],
            },
          }),
      ).toThrow(/include.*exclude/i);
    });

    it("requires a name", () => {
      expect(
        () =>
          new InferImportInstruction({
            name: " ",
            nodeType: "chainDirectory",
          }),
      ).toThrow(/name/i);
    });
  });

  describe("discriminators", () => {
    it("distinguishes SQL and inference instructions", () => {
      const sqlInstruction = new SqlImportInstruction({
        name: "SQL",
        statements: [createTestStatement()],
      });

      const inferInstruction = new InferImportInstruction({
        name: "Inference",
        nodeType: "chainDirectory",
      });

      expect(sqlInstruction.type).toBe(IMPORT_INSTRUCTION_TYPE.SQL);
      expect(inferInstruction.type).toBe(IMPORT_INSTRUCTION_TYPE.INFER);
      expect(sqlInstruction.type).not.toBe(inferInstruction.type);
    });
  });
});
