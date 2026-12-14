# Expression and Aggregate Semantics

## Purpose

This document describes how Semantic resolves expression types, validates expression operands, and binds scalar and aggregate expressions into executable representations.

Semantic resolution is schema-aware. AST construction does not require a schema, but resolving column references and determining expression types does.

## Scalar Expression Resolution

Scalar expressions are resolved against the active schema before they are bound into executable `Expression` objects.

Resolution determines:

- The SQL type of the expression.
- Whether the expression can produce NULL.
- Whether its operands are compatible with the operation.
- Whether the expression is valid in its current context.

Expression result types are derived from operand types and the rules for the relevant operation. Runtime JavaScript values are not used as a substitute for SQL type information.

### NULL Expressions

An untyped NULL expression does not represent a concrete column SQL type. It is represented as a NULL expression type during expression resolution.

When an expression combines NULL with a concrete SQL type, the concrete type can determine the resulting expression type where the operation permits it. An expression whose type cannot be determined from its operands is rejected during semantic resolution.

Column nullability remains separate from SQL type. A concrete SQL type describes the kind of value; nullability describes whether the expression or column may produce NULL.

### Type Compatibility

Semantic validates expression operand types before execution.

Operations that require numeric operands reject nonnumeric SQL types during resolution. Operations that combine compatible types determine a common expression type according to the applicable type-resolution rules.

Type compatibility is a semantic responsibility. Runtime numeric guards provide additional protection against invalid JavaScript numeric values; they do not replace SQL type validation.

## Aggregate Expressions

Aggregate expressions are modeled separately from scalar expressions because they consume a set of rows rather than evaluating independently against one row.

The aggregate-expression model includes:

- `AggregateExpressionNode` — the AST base for aggregate expressions.
- `ResolvedAggregateExpressionNode` — the schema-resolved aggregate representation.
- `AggregateExpression` — the executable runtime abstraction.
- `AggregateAccumulator` — maintains aggregate state while input rows are processed.

Aggregate expressions follow this progression:

```text
Aggregate AST
    -> Resolved Aggregate AST
    -> Bound AggregateExpression
```

`resolveAggregateExpression()` resolves aggregate expressions and their scalar operands. `bindAggregateExpression()` converts the resolved representation into an executable aggregate expression.

Aggregate expressions are not members of the scalar `ExpressionNode` or `ResolvedExpressionNode` hierarchies. This keeps row-based scalar evaluation separate from set-based aggregate evaluation.

### COUNT

The implementation supports:

- `COUNT(*)` — counts every input row.
- `COUNT(expression)` — counts rows for which the expression evaluates to a non-NULL value.

`COUNT(expression)` accepts scalar expressions, including supported arithmetic and JSON expressions.

Both forms return a non-nullable integer result. An empty input produces zero.

### SUM

`SUM(expression)` adds the non-NULL values produced by its scalar argument.

The argument must have a numeric SQL type. Nonnumeric arguments are rejected during semantic resolution.

NULL values are ignored. If the input is empty or every evaluated argument is NULL, `SUM` returns NULL. Its result is therefore nullable.

The SUM argument may itself be a scalar expression, subject to the normal expression type rules.

### MIN and MAX

`MIN(expression)` returns the smallest non-NULL value produced by its scalar argument. `MAX(expression)` returns the largest non-NULL value.

Both functions currently require a numeric SQL type. Nonnumeric arguments are rejected during semantic resolution.

NULL values are ignored. If the input is empty or every evaluated argument is NULL, both functions return NULL. Their results are therefore nullable.

The result SQL type is the same as the argument's SQL type.

### AVG

`AVG(expression)` calculates the arithmetic mean of the non-NULL values produced by its scalar argument.

The argument must have a numeric SQL type. Nonnumeric arguments are rejected during semantic resolution.

NULL values are ignored. If the input is empty or every evaluated argument is NULL, `AVG` returns NULL. Its result is therefore nullable.

The result SQL type is `DECIMAL`.

The average is calculated from the sum of the non-NULL values divided by the number of non-NULL values. Its runtime numeric behavior follows the numeric semantics described in [Numeric Semantics](./numeric_semantics.md).

### Aggregate Expression Composition

Aggregate expressions can be composed with arithmetic operations and with other aggregate expressions.

They can also be combined with scalar expressions that are independent of input rows. For example:

```ts
count(col("Age")).add(1);

sum(col("Price")).multiply(2);

val(1).add(count(col("Age")));
```

Scalar operands outside an aggregate must be row-independent. Expressions that reference input columns outside an aggregate are rejected during semantic resolution because their values would vary across the rows being aggregated.

For example, `COUNT(Age) + Age` is invalid without grouping, while `COUNT(Age) + 1` is valid.

Row independence is determined recursively across scalar expressions and predicates, including binary expressions, casts, CASE expressions, and JSON expressions. SQL functions are classified according to whether their values depend on the current input row.

Aggregate expressions derive their result type and nullability from the aggregate and any enclosing operations. For example, arithmetic involving a nullable aggregate result may itself be nullable.

## Aggregate Projection Execution

When a SELECT contains aggregate projections, semantic binding constructs an `AggregateProjectionNode` in the query plan.

The node receives the input `PlanNode` and the bound aggregate expressions.

During execution, the node creates an accumulator for each aggregate expression, passes each input row to the accumulators, and produces one output row.

The aggregate projection operates on the rows produced by its input plan. Filtering performed by an upstream plan node therefore determines which rows contribute to aggregate results.

An aggregate projection produces exactly one result row, including when its input produces no rows. Each aggregate determines its own empty-input result.

Aggregate output uses the normal `QueryColumn` metadata contract. Its metadata describes result names, SQL types, and nullability independently of the input table's physical columns.

Grouped aggregation and `GROUP BY` are not currently supported.