import type { Statement } from "../../statements/index.js";
import type { InferOptions } from "./inferOptions.js";

export const IMPORT_INSTRUCTION_TYPE = {
  SQL: "sql",
  INFER: "infer",
} as const;

export type ImportInstructionType =
  (typeof IMPORT_INSTRUCTION_TYPE)[keyof typeof IMPORT_INSTRUCTION_TYPE];

export type ImportInstruction = SqlImportInstruction | InferImportInstruction;

export class BaseImportInstruction {
  public constructor(
    public readonly name: string,
    public readonly description?: string,
    public readonly category?: string,
  ) {
    if (!this.name.trim()) {
      throw new Error("ImportInstruction requires a name.");
    }
  }
}

export interface BaseImportInstructionSpec {
  readonly name: string;
  readonly description?: string;
  readonly category?: string;
}

export type SqlImportInstructionSpec = BaseImportInstructionSpec & {
  readonly type: typeof IMPORT_INSTRUCTION_TYPE.SQL;
  readonly statements: readonly Statement[];
};

export type ImportInstructionSpec =
  SqlImportInstructionSpec | InferImportInstructionSpec;

export class SqlImportInstruction extends BaseImportInstruction {
  readonly type = IMPORT_INSTRUCTION_TYPE.SQL;
  readonly statements: readonly Statement[];

  constructor(spec: Omit<SqlImportInstructionSpec, "type">) {
    super(spec.name, spec.description, spec.category);

    this.statements = Object.freeze([...spec.statements]);

    this.validate();
  }

  protected validate(): void {
    if (this.statements.length === 0) {
      throw new Error("ImportInstruction requires at least one statement.");
    }
  }
}

export type InferImportInstructionSpec = BaseImportInstructionSpec & {
  readonly type: typeof IMPORT_INSTRUCTION_TYPE.INFER;
  readonly nodeType: string;
  readonly options?: InferOptions;
};

export class InferImportInstruction extends BaseImportInstruction {
  readonly type = IMPORT_INSTRUCTION_TYPE.INFER;
  readonly nodeType: string;
  readonly options?: InferOptions;

  constructor(spec: Omit<InferImportInstructionSpec, "type">) {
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
