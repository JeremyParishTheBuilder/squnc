import {
  mergeSqlTypes,
  sqlTypeFromValue,
  type SqlType,
} from "../../types/SqlType.js";
import {
  isPrimitiveValue,
  isStructuredContainer,
} from "../value/StructuredValue.js";

export class ColumnSchema {
  constructor(
    readonly name: string,
    public type?: SqlType,
    public nullable = false,
  ) {}

  observe(value: unknown): void {
    if (value === null || value === undefined) {
      this.nullable = true;
      return;
    }

    if (!isPrimitiveValue(value) && !isStructuredContainer(value)) {
      throw new Error(`Column '${this.name}' received an unsupported value.`);
    }

    const observed = sqlTypeFromValue(value);

    if (this.type === undefined) {
      this.type = observed;
      return;
    }

    this.type = mergeSqlTypes(this.type, observed);
  }

  requireType(): SqlType {
    if (this.type === undefined) {
      throw new Error(`Column '${this.name}' has no inferred type.`);
    }

    return this.type;
  }
}
