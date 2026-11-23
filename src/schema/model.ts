import type { FieldType, PrimitiveValue } from './field-type.js';
import type { Field, FieldOptions } from './field.js';
import type { EntityDefinition } from './entity.js';
import type { RelationshipDefinition } from './relationship.js';
import type { ObjectDefinition, Schema } from './structure.js';

/** Add null only when nullable() is present in the descriptor options. */
type Nullable<T, O extends FieldOptions> = O extends { nullable: true }
  ? T | null
  : T;

/** Resolve a primitive descriptor into its scalar or array data value. */
type StoredFieldValue<
  T extends FieldType,
  O extends FieldOptions,
  A extends boolean,
> = Nullable<A extends true ? PrimitiveValue<T>[] : PrimitiveValue<T>, O>;

/** Recursively resolve fields, relationships, and contained objects into data. */
type PropertyValue<D> =
  D extends Field<infer T, infer O, infer A>
    ? StoredFieldValue<T, O, A>
    : D extends RelationshipDefinition<infer T, infer C, infer O>
      ? Nullable<C extends 'many' ? Model<T>[] : Model<T>, O>
      : D extends ObjectDefinition<infer S>
        ? ObjectModel<S>
        : never;

/** Collect property names marked optional() so ObjectModel can use optional keys. */
type OptionalKeys<S extends Schema> = {
  [K in keyof S]: S[K] extends { readonly options: infer O }
    ? O extends { optional: true }
      ? K
      : never
    : never;
}[keyof S];

// Construct required and optional properties separately. Merely adding undefined
// to a value type would still require callers to supply the property itself.
type ObjectModel<S extends Schema> = {
  -readonly [K in Exclude<keyof S, OptionalKeys<S>>]: PropertyValue<S[K]>;
} & {
  -readonly [K in OptionalKeys<S>]?: PropertyValue<S[K]>;
};

/**
 * Infer entity data from a definition or property schema. For example, a nullable
 * INT becomes number | null, while an optional STRING becomes name?: string.
 * Relationships recursively become entity values or arrays of entity values.
 * @typeParam T - Entity definition or inline schema to infer.
 */
export type Model<T extends EntityDefinition | Schema> =
  T extends EntityDefinition<infer S>
    ? ObjectModel<S>
    : T extends Schema
      ? ObjectModel<T>
      : never;

/** Conditions on primitive arrays compare their elements, not an array object. */
export type OperandValue<
  T extends FieldType,
  O extends FieldOptions,
> = Nullable<PrimitiveValue<T>, O>;
