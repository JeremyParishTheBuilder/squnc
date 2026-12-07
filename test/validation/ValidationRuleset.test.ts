import { describe, expect, it } from "vitest";
import {
  createTestConstraintStatement,
  createTestInstruction,
} from "./helpers.ts";
import { Ruleset } from "../../src/mapping/instruction/Ruleset.ts";
import { INSTRUCTION_TYPE } from "../../src/mapping/instruction/Instruction.ts";

describe("Ruleset::create", () => {
  it("creates an empty ruleset", () => {
    const ruleset = Ruleset.create({
      name: "Test Rules",
    });

    expect(ruleset.name).toBe("Test Rules");
    expect(ruleset.description).toBeUndefined();
    expect(ruleset.instructions).toEqual([]);
  });
});

describe("Ruleset::withRule", () => {
  it("adds a ValidationRule", () => {
    const ruleset = Ruleset.create({
      name: "Test Rules",
    });

    const rule = createTestInstruction();

    const updated = ruleset.withInstruction(rule);

    expect(updated.instructions).toHaveLength(1);
    expect(updated.instructions[0]).toBe(rule);
  });

  it("accepts a ValidationRuleSpec", () => {
    const ruleset = Ruleset.create({
      name: "Test Rules",
    });

    const updated = ruleset.withInstruction({
      type: INSTRUCTION_TYPE.SQL,
      name: "Test Rule",
      description: "A test rule",
      statements: [createTestConstraintStatement()],
    });

    expect(updated.instructions).toHaveLength(1);
    expect(updated.instructions[0].name).toBe("Test Rule");
    expect(updated.instructions[0].description).toBe("A test rule");
  });

  it("does not mutate the original ruleset", () => {
    const ruleset = Ruleset.create({
      name: "Test Rules",
    });

    const rule = createTestInstruction();

    const updated = ruleset.withInstruction(rule);

    expect(ruleset.instructions).toHaveLength(0);
    expect(updated.instructions).toHaveLength(1);
  });

  it("preserves existing rules", () => {
    const firstRule = createTestInstruction();

    const secondRule = createTestInstruction();

    const ruleset = Ruleset.create({ name: "Test Rules" }).withInstruction(
      firstRule,
    );

    const updated = ruleset.withInstruction(secondRule);

    expect(updated.instructions).toEqual([firstRule, secondRule]);
  });
});

describe("Ruleset::getRule", () => {
  it("returns a rule by name", () => {
    const rule = createTestInstruction();

    const ruleset = Ruleset.create({ name: "Test Rules" }).withInstruction(
      rule,
    );

    expect(ruleset.getInstruction("Test Rule")).toBe(rule);
  });

  it("returns undefined for an unknown rule", () => {
    const ruleset = Ruleset.create({
      name: "Test Rules",
    });

    expect(ruleset.getInstruction("Missing Rule")).toBeUndefined();
  });
});

describe("Ruleset::requireRule", () => {
  it("returns a rule by name", () => {
    const rule = createTestInstruction();

    const ruleset = Ruleset.create({ name: "Test Rules" }).withInstruction(
      rule,
    );

    expect(ruleset.requireInstruction("Test Rule")).toBe(rule);
  });

  it("throws for an unknown rule", () => {
    const ruleset = Ruleset.create({
      name: "Test Rules",
    });

    expect(() => ruleset.requireInstruction("Missing Rule")).toThrow(
      'Instruction "Missing Rule" does not exist.',
    );
  });
});

describe("Ruleset validation", () => {
  it("rejects a blank name", () => {
    expect(() =>
      Ruleset.create({
        name: "   ",
      }),
    ).toThrow("Ruleset requires a name.");
  });
});
