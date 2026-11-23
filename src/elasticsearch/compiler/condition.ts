import type { estypes } from '@elastic/elasticsearch';
import type { Condition } from '../../condition/condition.js';
import type { DomainReference } from '../../schema/reference.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';

/**
 * Compile the condition tree without flattening Boolean or relationship scope.
 * Ordinary field conditions independently match a related element; within()
 * compiles its whole subtree inside one nested document to correlate predicates.
 */
export class ConditionCompiler {
  constructor(private readonly mapping: ElasticsearchMapping) {}

  compile(node: Condition, scope?: string): estypes.QueryDslQueryContainer {
    switch (node.kind) {
      case 'logical': {
        const children = node.conditions.map((child) =>
          this.compile(child, scope),
        );

        if (!children.length) {
          return node.op === 'and' ? { match_all: {} } : { match_none: {} };
        }

        return node.op === 'and'
          ? { bool: { filter: children } }
          : { bool: { should: children, minimum_should_match: 1 } };
      }

      case 'not':
        return { bool: { must_not: [this.compile(node.condition, scope)] } };
      case 'collection': {
        const path = this.mapping.relationship(node.collection).path;

        return this.wrap(
          node.collection,
          this.compile(node.condition, path),
          scope,
        );
      }

      default:
        return this.leaf(node, scope);
    }
  }

  private leaf(
    node: Exclude<Condition, { kind: 'logical' | 'not' | 'collection' }>,
    scope?: string,
  ): estypes.QueryDslQueryContainer {
    const field = this.mapping.field(node.field);
    let query: estypes.QueryDslQueryContainer;

    if (node.kind === 'presence') {
      query = this.presence(field, node.op === 'is_null');
    } else if (node.kind === 'membership') {
      if (!node.values.length) {
        return node.op === 'in' ? { match_none: {} } : { match_all: {} };
      }

      const values = node.values.filter((value) => value !== null);
      const alternatives: estypes.QueryDslQueryContainer[] = [];

      if (values.length) {
        alternatives.push({ terms: { [field]: values } });
      }

      if (node.values.includes(null)) {
        alternatives.push(this.presence(field, true));
      }

      query = { bool: { should: alternatives, minimum_should_match: 1 } };

      if (node.op === 'not_in') {
        query = { bool: { must_not: [query] } };
      }
    } else if (node.value === null) {
      query = this.presence(field, node.op === 'eq');
    } else if (node.op === 'eq' || node.op === 'not_eq') {
      query = { term: { [field]: node.value } };

      if (node.op === 'not_eq') {
        query = { bool: { must_not: [query] } };
      }
    } else {
      query = { range: { [field]: { [node.op]: node.value } } };
    }

    return this.wrap(node.field, query, scope);
  }

  private presence(
    field: string,
    absent: boolean,
  ): estypes.QueryDslQueryContainer {
    const exists = { exists: { field } };

    // Elasticsearch does not index null. A missing property and an explicit null
    // both satisfy absence tests; source decoding still distinguishes them.
    return absent ? { bool: { must_not: [exists] } } : exists;
  }

  private wrap(
    reference: DomainReference,
    query: estypes.QueryDslQueryContainer,
    scope?: string,
  ): estypes.QueryDslQueryContainer {
    const scopes = this.mapping.scopes(reference);
    const start = scope === undefined ? 0 : scopes.indexOf(scope) + 1;

    if (scope !== undefined && start === 0) {
      throw new Error('Condition escapes its relationship scope');
    }

    for (let index = scopes.length - 1; index >= start; index--) {
      query = { nested: { path: scopes[index]!, query, score_mode: 'none' } };
    }

    return query;
  }
}
