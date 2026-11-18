import {
  TabularExpressionNode,
  type TabularExpressionProjection,
} from "./TabularExpressionNode.js";

export class TableReferenceNode extends TabularExpressionNode {
  readonly kind = "table";

  constructor(public readonly name: string) {
    super();
  }

  as(alias: string): TableReferenceProjection {
    return {
      kind: "tabularProjection",
      source: this,
      alias,
    };
  }
}

export interface TableReferenceProjection extends TabularExpressionProjection {
  readonly kind: "tabularProjection";
  source: TableReferenceNode;
}

export type TableReferenceInput =
  string | TableReferenceNode | TableReferenceProjection;
