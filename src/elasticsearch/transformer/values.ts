import { FieldType } from '../../schema/field-type.js';
import { captureValue } from '../../condition/value.js';
import { describe, type QueryField } from '../../schema/reference.js';
import type { AggregateExpression } from '../../query/aggregate.js';
import { record } from './read.js';

/** Convert Elasticsearch bucket keys back to the domain field's scalar type. */
export function groupValue(field: QueryField, raw: unknown): unknown {
  const type = describe(field).type;

  if (raw === null) {
    const info = describe(field);

    if (!info.nullable && !info.optional && !info.array) {
      throw new Error('Missing required grouping value');
    }

    return null;
  }

  let value = raw;

  if (type === FieldType.DATE) {
    if (typeof raw !== 'number') {
      throw new Error('Expected a numeric date bucket key');
    }

    value = new Date(raw);
  } else if (type === FieldType.BOOL) {
    if (raw !== 0 && raw !== 1 && raw !== true && raw !== false) {
      throw new Error('Expected a boolean bucket key');
    }

    value = raw === 1 || raw === true;
  }

  captureValue(field, value);

  return value;
}

/** Reject missing or malformed metrics instead of manufacturing zero values. */
export function aggregateValue(
  expression: AggregateExpression,
  raw: unknown,
): number | null {
  const metric = record(raw, 'aggregate');
  const entityCount =
    expression.operation === 'count' &&
    describe(expression.target).kind === 'entity';
  const key = entityCount
    ? 'doc_count'
    : expression.operation === 'count'
      ? 'value'
      : expression.operation;
  const value = metric[key];

  if (value === null && ['avg', 'min', 'max'].includes(expression.operation)) {
    return null;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Expected a finite aggregate value');
  }

  if (
    expression.operation === 'count' &&
    (!Number.isSafeInteger(value) || value < 0)
  ) {
    throw new Error('Expected a non-negative safe integer count');
  }

  const target = describe(expression.target);

  if (
    target.kind === 'field' &&
    'type' in target &&
    target.type === FieldType.INT &&
    ['sum', 'min', 'max'].includes(expression.operation) &&
    !Number.isSafeInteger(value)
  ) {
    throw new Error('Integer aggregate exceeds safe integer precision');
  }

  return value;
}
