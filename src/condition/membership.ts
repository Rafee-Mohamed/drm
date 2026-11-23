import type { FieldValue, QueryField } from '../schema/reference.js';
import { assertField } from '../schema/reference.js';
import type { MembershipCondition } from './condition.js';
import { captureValue } from './value.js';

function membership(op: 'in' | 'not_in') {
  return function <F extends QueryField>(
    field: F,
    values: readonly NoInfer<FieldValue<F>>[],
  ): MembershipCondition {
    assertField(field);
    const captured = values.map((value) => captureValue(field, value));

    return Object.freeze({
      kind: 'membership',
      op,
      field,
      values: Object.freeze(captured),
    });
  };
}

/** Match any supplied value. Empty input is always false; operands follow the field type. */
export const isIn = membership('in');
/** Exclude supplied values. Empty input is always true. */
export const isNotIn = membership('not_in');
