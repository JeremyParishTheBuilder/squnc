import { InferInstruction } from "./InferInstruction.js";
import type { Instruction, InstructionSpec } from "./Instruction.js";
import { SqlInstruction } from "./SqlInstruction.js";

export class InstructionFactory {
  static create(instructionOrSpec: Instruction | InstructionSpec): Instruction {
    switch (instructionOrSpec.type) {
      case "sql":
        return instructionOrSpec instanceof SqlInstruction
          ? instructionOrSpec
          : new SqlInstruction(instructionOrSpec);

      case "infer":
        return instructionOrSpec instanceof InferInstruction
          ? instructionOrSpec
          : new InferInstruction(instructionOrSpec);

      default: {
        const exhaustiveCheck: never = instructionOrSpec;
        throw new Error(`Unsupported Instruction: ${exhaustiveCheck}`);
      }
    }
  }
}
