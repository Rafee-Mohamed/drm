import { FieldType } from '../schema/field-type.js';
import {
  assertField,
  referenceMetadata,
  type QueryField,
} from '../schema/reference.js';
import type { ComparisonCondition, PresenceCondition } from './condition.js';
import { eq } from './comparison.js';

type BooleanField = QueryField<boolean | null, FieldType.BOOL>;

/** Create a null-value test for a field reference. */
export function isNull(field: QueryField): PresenceCondition {
  assertField(field);

  return Object.freeze({ kind: 'presence', op: 'is_null', field });
}

/** Create a non-null-value test for a field reference. */
export function isNotNull(field: QueryField): PresenceCondition {
  assertField(field);

  return Object.freeze({ kind: 'presence', op: 'is_not_null', field });
}

function booleanCondition(
  field: BooleanField,
  value: boolean,
): ComparisonCondition {
  assertField(field);

  if (field[referenceMetadata].type !== FieldType.BOOL) {
    throw new Error('Boolean checks require a boolean field');
  }

  return eq(field, value);
}

/** Boolean equality to true; nullable fields still require the value true. */
export function isTrue(field: BooleanField): ComparisonCondition {
  return booleanCondition(field, true);
}

/** Boolean equality to false; nullable fields still require the value false. */
export function isFalse(field: BooleanField): ComparisonCondition {
  return booleanCondition(field, false);
}
