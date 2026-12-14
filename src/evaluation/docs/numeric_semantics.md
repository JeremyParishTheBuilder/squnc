# Numeric Semantics

## Purpose

This document describes the runtime numeric behavior of scalar arithmetic and aggregate expressions.

SQL type validation is performed during semantic resolution. Runtime numeric checks provide an additional safety boundary for JavaScript numeric operations.

## Numeric Representation

Numeric values are represented using JavaScript `number`.

Decimal arithmetic therefore follows JavaScript's IEEE 754 floating-point behavior. Decimal calculations are not guaranteed to produce exact decimal results.

For example, adding `0.1` and `0.2` may produce `0.30000000000000004`.

## Runtime Numeric Safety

Numeric operations validate their runtime operands and results.

The runtime rejects:

- Values that are not numbers.
- `NaN`.
- Positive or negative infinity.
- Arithmetic results that are not finite.

These checks apply to scalar arithmetic and numeric aggregate expressions. `SUM` and `AVG` validate their accumulated numeric values and arithmetic results. `MIN` and `MAX` validate their numeric input values before comparing them. These checks prevent invalid or non-finite JavaScript numeric values from silently propagating through query evaluation.

Division or modulo operations that produce a non-finite result are rejected.

## Integer Safety

JavaScript numbers cannot represent every integer exactly outside the safe-integer range.

`COUNT` uses integer-specific increment validation so that its result cannot silently exceed the supported safe-integer range.

General arithmetic and `SUM` currently use finite-number validation. They do not yet apply safe-integer range validation based on the resolved SQL result type.

Consequently, an integer expression or integer SUM may exceed JavaScript's safe-integer range without becoming infinite. Such a result may lose integer precision.

This is a known limitation. Integer-specific overflow validation requires the runtime operation to retain or receive the resolved SQL result type so that integer results can be distinguished from decimal results.

## Responsibility Boundaries

Semantic resolution is responsible for SQL type compatibility, including rejecting nonnumeric operands for numeric operations and `SUM`.

Runtime numeric operations are responsible for validating JavaScript numeric values and arithmetic results.

Aggregate accumulators are responsible for their aggregate-specific behavior, including NULL handling and empty-input results.

These responsibilities are separate: runtime numeric guards do not replace semantic SQL type checking.