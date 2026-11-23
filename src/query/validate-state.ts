import type { Condition } from '../condition/condition.js';
import { describe, type DomainReference } from '../schema/reference.js';
import type { BuilderState } from './state.js';

function references(condition: Condition): DomainReference[] {
  switch (condition.kind) {
    case 'logical':
      return condition.conditions.flatMap(references);
    case 'not':
      return references(condition.condition);
    case 'collection':
      return [condition.collection, ...references(condition.condition)];
    default:
      return [condition.field];
  }
}

function assertUnique(values: readonly string[], description: string): void {
  const seen = new Set<string>();

  for (const value of values) {
    if (seen.has(value)) {
      throw new Error(`Duplicate ${description}: ${value}`);
    }

    seen.add(value);
  }
}

/**
 * Validate constraints spanning multiple clauses. References must belong to the
 * same buildQueryModel() call; groups, calculations, and aliases must be unique.
 * Route IDs distinguish a directly entered entity from a relationship traversal.
 */
export function validateState(state: BuilderState): void {
  const used = [
    ...(state.condition ? references(state.condition) : []),
    ...state.groups.map((group) => group.field),
    ...state.aggregates.map((aggregate) => aggregate.target),
    ...(state.fetch ? [state.fetch.target] : []),
  ];
  const owners = new Set(used.map((reference) => describe(reference).owner));

  if (owners.size > 1) {
    throw new Error('A query must use references from one domain query model');
  }

  assertUnique(
    state.groups.map((group) => describe(group.field).id),
    'group',
  );
  assertUnique(
    state.aggregates.map((aggregate) => {
      return `${aggregate.operation}(${describe(aggregate.target).id})`;
    }),
    'aggregate',
  );

  const aliases = [...state.groups, ...state.aggregates].flatMap(
    (expression) => (expression.as === undefined ? [] : [expression.as]),
  );

  assertUnique(aliases, 'alias');
}

/** Runtime counterpart of Complete; also protects JavaScript callers. */
export function assertComplete(state: BuilderState): void {
  if (!state.groups.length && !state.aggregates.length && !state.fetch) {
    throw new Error('Choose groups, aggregates, or an entity to fetch');
  }
}
