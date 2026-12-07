import type { Statement } from "../../statements/Statement.js";
import {
  BaseInstruction,
  INSTRUCTION_TYPE,
  type BaseInstructionSpec,
} from "./Instruction.js";

export interface SqlInstructionSpec extends BaseInstructionSpec {
  readonly type: typeof INSTRUCTION_TYPE.SQL;
  readonly statements: readonly Statement[];
}

export class SqlInstruction extends BaseInstruction {
  readonly type = INSTRUCTION_TYPE.SQL;
  readonly statements: readonly Statement[];

  constructor(spec: Omit<SqlInstructionSpec, "type">) {
    super(spec.name, spec.description, spec.category);

    this.statements = Object.freeze([...spec.statements]);

    this.validate();
  }

  protected validate(): void {
    if (this.statements.length === 0) {
      throw new Error("Instruction requires at least one statement.");
    }
  }
}
