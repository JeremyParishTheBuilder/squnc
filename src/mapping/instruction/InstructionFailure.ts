export class InstructionFailure extends Error {
  constructor() {
    super("Instruction failed");
    this.name = "InstructionFailure";
  }
}

export function toErrorMessage(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : String(error);
}
