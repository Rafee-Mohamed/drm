import { assertEntity, type EntityDefinition } from './entity.js';
import { buildEntityReference } from './build-query-model.js';
import type { EntityReference } from './reference.js';
import { assertDomainName, type Schema } from './structure.js';

export interface EntityRegistry {
  readonly [name: string]: EntityDefinition;
}

/** Map registry keys to navigable, typed references for their entity definitions. */
export type DomainQueryModel<R extends EntityRegistry> = {
  readonly [K in keyof R]: R[K] extends EntityDefinition<infer S>
    ? EntityReference<S>
    : never;
};

function entry(definition: EntityDefinition, owner: symbol) {
  assertEntity(definition);

  return buildEntityReference(definition, {
    entity: definition.name,
    origin: definition.name,
    path: [definition.name],
    collections: [],
    relationships: [],
    owner,
  });
}

/**
 * Register several entities as equally valid entry points into one domain.
 * References from one call share a domain identity and can be combined in a query.
 * Passing a single entity returns its reference directly rather than a registry.
 */
export function buildQueryModel<const R extends EntityRegistry>(
  registry: R,
): DomainQueryModel<R>;
export function buildQueryModel<const S extends Schema>(
  definition: EntityDefinition<S>,
): EntityReference<S>;
export function buildQueryModel(
  input: EntityDefinition | EntityRegistry,
): unknown {
  const owner = Symbol('domain');

  if (input.kind === 'entity') {
    return entry(input as EntityDefinition, owner);
  }

  const result: Record<string, unknown> = {};
  const entities = new Map<string, EntityDefinition>();

  for (const [key, definition] of Object.entries(input)) {
    assertDomainName(key);
    assertEntity(definition);
    const previous = entities.get(definition.name);

    if (previous && previous !== definition) {
      throw new Error(
        `Conflicting entity definitions named ${definition.name}`,
      );
    }

    entities.set(definition.name, definition);
    result[key] = entry(definition, owner);
  }

  return Object.freeze(result);
}
