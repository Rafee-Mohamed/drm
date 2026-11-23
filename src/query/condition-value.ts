import type { ConditionValue } from '../condition/condition.js';
import { captureValue } from '../condition/value.js';
import { FieldType } from '../schema/field-type.js';
import { assertField, describe, type QueryField } from '../schema/reference.js';

/** Constructors already capture Dates as ISO strings; do not expect a Date here. */
export function snapshotValue(
  field: QueryField,
  value: ConditionValue,
): ConditionValue {
  assertField(field);

  if (describe(field).type !== FieldType.DATE || value === null) {
    return captureValue(field, value);
  }

  if (typeof value !== 'string') {
    throw new Error('A date condition must contain a captured ISO date');
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
    throw new Error('A date condition must contain a captured ISO date');
  }

  return value;
}
