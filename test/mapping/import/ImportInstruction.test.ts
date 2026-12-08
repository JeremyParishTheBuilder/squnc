import { describe, expect, it } from "vitest";
import { INSTRUCTION_TYPE } from "../../../src/mapping/instruction/Instruction.ts";
import type { InferOptions } from "../../../src/mapping/instruction/inferOptions.ts";
import { createTestStatement } from "../../utils/importHelpers.ts";
import { InferInstruction } from "../../../src/mapping/instruction/InferInstruction.ts";
import { SqlInstruction } from "../../../src/mapping/instruction/SqlInstruction.ts";

describe("ImportInstruction", () => {
  describe("SqlInstruction", () => {
    it("creates an SQL instruction with the supplied statements", () => {
      const statements = [createTestStatement(), createTestStatement()];

      const instruction = new SqlInstruction({
        name: "Create Tables",
        description: "Creates the business tables",
        category: "schema",
        statements,
      });

      expect(instruction.type).toBe(INSTRUCTION_TYPE.SQL);
      expect(instruction.name).toBe("Create Tables");
      expect(instruction.description).toBe("Creates the business tables");
      expect(instruction.category).toBe("schema");
      expect(instruction.statements).toEqual(statements);
    });

    it("rejects an empty statements array", () => {
      expect(
        () =>
          new SqlInstruction({
            name: "Empty SQL",
            statements: [],
          }),
      ).toThrow(/statement/i);
    });

    it("requires a name", () => {
      expect(
        () =>
          new SqlInstruction({
            name: "   ",
            statements: [createTestStatement()],
          }),
      ).toThrow(/name/i);
    });
  });

  describe("InferInstruction", () => {
    it("creates an inference instruction with the supplied node type", () => {
      const instruction = new InferInstruction({
        name: "Infer Chains",
        description: "Infers chain directory data",
        category: "inference",
        nodeType: "chainDirectory",
      });

      expect(instruction.type).toBe(INSTRUCTION_TYPE.INFER);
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
        includeCaptures: true,
      };

      const instruction = new InferInstruction({
        name: "Infer Chains",
        nodeType: "chainDirectory",
        options,
      });

      expect(instruction.options).toEqual(options);
    });

    it("does not include captures by default", () => {
      const instruction = new InferInstruction({
        name: "Infer Chains",
        nodeType: "chainDirectory",
      });

      expect(instruction.options?.includeCaptures).toBeUndefined();
    });

    it("rejects an empty node type", () => {
      expect(
        () =>
          new InferInstruction({
            name: "Invalid Inference",
            nodeType: " ",
          }),
      ).toThrow(/nodeType/i);
    });

    it("rejects an empty prefixColumns option", () => {
      expect(
        () =>
          new InferInstruction({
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
          new InferInstruction({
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
          new InferInstruction({
            name: " ",
            nodeType: "chainDirectory",
          }),
      ).toThrow(/name/i);
    });
  });

  describe("discriminators", () => {
    it("distinguishes SQL and inference instructions", () => {
      const sqlInstruction = new SqlInstruction({
        name: "SQL",
        statements: [createTestStatement()],
      });

      const inferInstruction = new InferInstruction({
        name: "Inference",
        nodeType: "chainDirectory",
      });

      expect(sqlInstruction.type).toBe(INSTRUCTION_TYPE.SQL);
      expect(inferInstruction.type).toBe(INSTRUCTION_TYPE.INFER);
      expect(sqlInstruction.type).not.toBe(inferInstruction.type);
    });
  });
});
