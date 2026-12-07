import type { InferOptions } from "./inferOptions.js";
import {
  BaseInstruction,
  INSTRUCTION_TYPE,
  type BaseInstructionSpec,
} from "./Instruction.js";

export type InferInstructionSpec = BaseInstructionSpec & {
  readonly type: typeof INSTRUCTION_TYPE.INFER;
  readonly nodeType: string;
  readonly options?: InferOptions;
};

export class InferInstruction extends BaseInstruction {
  readonly type = INSTRUCTION_TYPE.INFER;
  readonly nodeType: string;
  readonly options?: InferOptions;

  constructor(spec: Omit<InferInstructionSpec, "type">) {
    super(spec.name, spec.description, spec.category);

    this.nodeType = spec.nodeType;
    this.options = spec.options
      ? Object.freeze({ ...spec.options })
      : undefined;

    this.validate();
  }

  protected validate(): void {
    if (!this.nodeType.trim()) {
      throw new Error(
        `Infer ImportInstruction "${this.name}" requires a nodeType.`,
      );
    }

    if (
      this.options?.prefixColumns !== undefined &&
      this.options.prefixColumns === ""
    ) {
      throw new Error(`Column prefix, if supplied, must be a nonempty string`);
    }

    if (this.options?.exclude && this.options?.include) {
      throw new Error(
        `Infer ImportInstruction Options cannot include both exclude and include names.`,
      );
    }
  }
}
