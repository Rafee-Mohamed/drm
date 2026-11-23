import { FieldType } from '../schema/field-type.js';
import {
  assertField,
  referenceMetadata,
  type QueryField,
} from '../schema/reference.js';
import type { ConditionValue } from './condition.js';

/**
 * TypeScript protects callers at authoring time; these checks also cover plain
 * JavaScript. Dates are captured as ISO values so later Date mutation cannot
 * change the meaning of an already constructed condition.
 */
export function captureValue(
  field: QueryField,
  value: unknown,
): ConditionValue {
  assertField(field);
  const info = field[referenceMetadata];

  if (value === null) {
    if (!info.nullable) {
      throw new Error(`${info.id} is not nullable`);
    }

    return null;
  }

  if (info.type === FieldType.DATE) {
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
      throw new Error(`Expected a valid Date for ${info.id}`);
    }

    return value.toISOString();
  }

  if (info.type === FieldType.INT || info.type === FieldType.FLOAT) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`Expected a finite number for ${info.id}`);
    }

    if (info.type === FieldType.INT && !Number.isSafeInteger(value)) {
      throw new Error(`Expected a safe integer for ${info.id}`);
    }

    return value;
  }

  const expected = info.type === FieldType.BOOL ? 'boolean' : 'string';

  if (typeof value !== expected) {
    throw new Error(`Expected ${expected} for ${info.id}`);
  }

  return value as boolean | string;
}
