import { FieldType } from '../schema/field-type.js';
import {
  describe,
  type EntityReferenceInfo,
  type QueryField,
  referenceMetadata,
} from '../schema/reference.js';

/** Both an independent entity and a relationship route can be fetched or counted. */
export interface FetchTarget {
  readonly [referenceMetadata]: EntityReferenceInfo;
}

/** Count either entity instances or the populated values of a field. */
export type CountTarget = QueryField | FetchTarget;
/** Numeric operands accepted by sum/avg/min/max, including nullable values. */
export type NumericField = QueryField<
  number | null,
  FieldType.INT | FieldType.FLOAT
>;

export function assertFetchTarget(target: FetchTarget): void {
  if (describe(target).kind !== 'entity') {
    throw new Error('Expected an entity reference');
  }
}

export function assertCountTarget(target: CountTarget): void {
  const kind = describe(target).kind;

  if (kind !== 'field' && kind !== 'entity') {
    throw new Error('Count requires a field or entity reference');
  }
}

export function assertNumericField(target: NumericField): void {
  const info = describe(target);

  if (
    info.kind !== 'field' ||
    ![FieldType.INT, FieldType.FLOAT].includes(info.type)
  ) {
    throw new Error('This aggregate requires a numeric field');
  }
}
