import type { FetchTarget } from '../../query/target.js';
import { describe, type QueryField } from '../../schema/reference.js';

/**
 * An ordinary object has no document count of its own. Its presence can only be
 * inferred from a required scalar below it. Nullable/optional values and empty
 * arrays may have no indexed value even when the enclosing entity is present.
 */
export function hasRequiredValue(
  target: FetchTarget,
  field: QueryField,
): boolean {
  const entity = describe(target);
  const path = describe(field).path;
  let schema = entity.definition.fields;

  if (entity.path.some((part, index) => path[index] !== part)) {
    return false;
  }

  for (const name of path.slice(entity.path.length)) {
    const property = schema[name];

    if (!property) {
      return false;
    }

    if (property.kind === 'object') {
      schema = property.fields;
      continue;
    }

    if (property.options.nullable || property.options.optional) {
      return false;
    }

    if (property.kind === 'field') {
      return !property.array;
    }

    if (property.cardinality === 'many') {
      return false;
    }

    schema = property.resolve().fields;
  }

  return false;
}
