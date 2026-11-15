import { type ComparisonOperator } from "../ast/predicate/ComparisonPredicateNode.js";
import { type ColumnValue } from "../types/ColumnValue.js";

export type WhereClause =
  | {
      type: "comparison";
      column: string;
      operator: ComparisonOperator;
      value: ColumnValue;
    }
  | {
      type: "null_check";
      column: string;
      operator: "is_null" | "is_not_null";
    }
  | {
      type: "between";
      column: string;
      lower: ColumnValue;
      upper: ColumnValue;
    }
  | {
      type: "in";
      column: string;
      values: ColumnValue[];
    }
  | {
      type: "logical";
      operator: "and" | "or";
      left: WhereClause;
      right: WhereClause;
    }
  | {
      type: "not";
      inner: WhereClause;
    };
