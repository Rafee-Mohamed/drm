import type { estypes } from '@elastic/elasticsearch';
import type { QueryField } from '../../schema/reference.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';

/** A chosen grouping value; all earlier bindings are reapplied to later searches. */
export interface Binding {
  readonly field: QueryField;
  readonly value: estypes.FieldValue;
}

export function conjunction(
  filters: readonly estypes.QueryDslQueryContainer[],
): estypes.QueryDslQueryContainer {
  return filters.length
    ? { bool: { filter: [...filters] } }
    : { match_all: {} };
}

export function valueFilter(
  field: string,
  value: estypes.FieldValue,
): estypes.QueryDslQueryContainer {
  return value === null
    ? { bool: { must_not: [{ exists: { field } }] } }
    : { term: { [field]: value } };
}

/**
 * Merge bound fields into a scope tree. Two keys on the same collection must
 * match one element, while sibling collections are joined through their parent.
 */
export class BindingFilters {
  constructor(
    private readonly mapping: ElasticsearchMapping,
    private readonly local: (scope: string) => estypes.QueryDslQueryContainer,
  ) {}

  at(
    scope: string,
    bindings: readonly Binding[],
  ): estypes.QueryDslQueryContainer {
    const filters: estypes.QueryDslQueryContainer[] = [this.local(scope)];
    const children = new Set<string>();

    for (const binding of bindings) {
      const scopes = this.mapping.scopes(binding.field);
      const position = scope ? scopes.indexOf(scope) + 1 : 0;

      if (scope && position === 0) {
        continue;
      }

      const next = scopes[position];

      if (next) {
        children.add(next);
      } else {
        filters.push(
          valueFilter(this.mapping.field(binding.field), binding.value),
        );
      }
    }

    for (const path of children) {
      filters.push({
        nested: { path, query: this.at(path, bindings), score_mode: 'none' },
      });
    }

    return conjunction(filters);
  }
}
