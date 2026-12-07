import { Immutable } from "../../infrastructure/Immutable.js";
import type { Instruction, InstructionSpec } from "./Instruction.js";
import { InstructionFactory } from "./InstructionFactory.js";

export interface RulesetSpec {
  readonly name: string;
  readonly description?: string;
  readonly instructions?: readonly Instruction[];
}

export class Ruleset extends Immutable {
  readonly name: string;
  readonly description?: string;
  readonly instructions: readonly Instruction[];

  private constructor(spec: RulesetSpec) {
    super();

    this.name = spec.name;
    this.description = spec.description;
    this.instructions = Object.freeze([...(spec.instructions ?? [])]);

    this.validate();
    this.seal();
  }

  static create(spec: Omit<RulesetSpec, "instructions">): Ruleset {
    return new Ruleset(spec);
  }

  withInstruction(instructionOrSpec: Instruction | InstructionSpec): Ruleset {
    const instruction = InstructionFactory.create(instructionOrSpec);

    return this.with({
      instructions: [
        ...this.instructions,
        instruction,
      ] as readonly Instruction[],
    } as Partial<this>);
  }

  getInstruction(name: string): Instruction | undefined {
    return this.instructions.find((instruction) => instruction.name === name);
  }

  requireInstruction(name: string): Instruction {
    const instruction = this.getInstruction(name);

    if (!instruction) {
      throw new Error(`Instruction "${name}" does not exist.`);
    }

    return instruction;
  }

  protected validate(): void {
    if (!this.name.trim()) {
      throw new Error("Ruleset requires a name.");
    }
  }
}
