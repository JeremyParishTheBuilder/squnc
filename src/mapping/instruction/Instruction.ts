import type {
  InferInstruction,
  InferInstructionSpec,
} from "./InferInstruction.js";
import type { SqlInstruction, SqlInstructionSpec } from "./SqlInstruction.js";

export const INSTRUCTION_TYPE = {
  SQL: "sql",
  INFER: "infer",
} as const;

export type InstructionType =
  (typeof INSTRUCTION_TYPE)[keyof typeof INSTRUCTION_TYPE];

export type Instruction = SqlInstruction | InferInstruction;

export type InstructionSpec = SqlInstructionSpec | InferInstructionSpec;

export interface BaseInstructionSpec {
  readonly name: string;
  readonly description?: string;
  readonly category?: string;
}

export class BaseInstruction {
  public constructor(
    public readonly name: string,
    public readonly description?: string,
    public readonly category?: string,
  ) {
    if (!this.name.trim()) {
      throw new Error("Instruction requires a name.");
    }
  }
}
