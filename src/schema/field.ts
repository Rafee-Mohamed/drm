import { FieldType } from './field-type.js';

export interface FieldOptions {
  readonly nullable?: true;
  readonly optional?: true;
}

/**
 * Schema descriptor for a primitive property.
 * @typeParam T - Primitive kind, such as STRING or INT.
 * @typeParam O - Presence modifiers accumulated by nullable() and optional().
 * @typeParam A - True for array(), false for a scalar field().
 */
export interface Field<
  T extends FieldType = FieldType,
  O extends FieldOptions = FieldOptions,
  A extends boolean = boolean,
> {
  readonly kind: 'field';
  readonly type: T;
  readonly array: A;
  readonly options: Readonly<O>;
  /** Allow null as the whole value; does not make array elements nullable. */
  nullable(): Field<T, O & { nullable: true }, A>;
  /** Allow the property to be absent; does not add null to its value type. */
  optional(): Field<T, O & { optional: true }, A>;
}

/**
 * A new descriptor is returned for every modifier, so definitions can be reused.
 * Nullable applies to the entire value, including the entire array for array().
 */
function createField<
  T extends FieldType,
  O extends FieldOptions,
  A extends boolean,
>(type: T, isArray: A, options: O): Field<T, O, A> {
  if (!Object.values(FieldType).includes(type)) {
    throw new Error(`Unknown field type: ${String(type)}`);
  }

  return Object.freeze({
    kind: 'field',
    type,
    array: isArray,
    options: Object.freeze({ ...options }),
    nullable() {
      return createField(type, isArray, { ...options, nullable: true });
    },
    optional() {
      return createField(type, isArray, { ...options, optional: true });
    },
  });
}

/** Declare a scalar property whose value type is inferred from the primitive kind. */
export function field<T extends FieldType>(type: T): Field<T, {}, false> {
  if (arguments.length !== 1) {
    throw new Error(
      'field() takes a type; use nullable() or optional() for presence',
    );
  }

  return createField(type, false, {});
}

/** An array of primitive values. Entity relationships are declared with many(). */
export function array<T extends FieldType>(type: T): Field<T, {}, true> {
  if (arguments.length !== 1) {
    throw new Error('array() takes a primitive type');
  }

  return createField(type, true, {});
}
