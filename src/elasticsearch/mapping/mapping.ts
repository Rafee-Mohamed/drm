import { assertFetchTarget, type FetchTarget } from '../../query/target.js';
import {
  describe,
  type DomainReference,
  type QueryField,
} from '../../schema/reference.js';
import type {
  FieldMapping,
  MappingOptions,
  RelationshipMapping,
} from './definitions.js';
import { fieldRegistry, relationshipRegistry } from './registry.js';
import { hasRequiredValue } from './presence.js';

/** Immutable configuration resolving domain routes into one document layout. */
export class ElasticsearchMapping {
  readonly index: string;
  readonly document: FetchTarget;
  private readonly fields: ReadonlyMap<string, FieldMapping>;
  private readonly relationships: ReadonlyMap<string, RelationshipMapping>;
  private readonly entries = new Map<string, FetchTarget>();

  constructor(options: MappingOptions) {
    assertFetchTarget(options.document);

    if (
      !options.index.trim() ||
      describe(options.document).relationships.length
    ) {
      throw new Error(
        'Provide an index and an entity entry point as the storage document',
      );
    }

    this.index = options.index;
    this.document = options.document;
    this.registerEntries(options);
    this.relationships = relationshipRegistry(
      options.relationships ?? [],
      (ref) => this.canonical(ref),
    );
    this.fields = fieldRegistry(options.fields, (ref) => this.canonical(ref));
    this.validateRoutes();

    Object.freeze(this);
  }

  /** Resolve a separately registered entity through its configured storage route. */
  canonical(reference: DomainReference): DomainReference {
    const info = describe(reference);
    const root = describe(this.document);

    if (info.owner !== root.owner) {
      throw new Error(`No storage mapping for ${info.id} in this domain`);
    }

    if (info.origin === root.origin) {
      return reference;
    }

    let current = this.entries.get(info.origin) as DomainReference | undefined;

    if (!current) {
      throw new Error(`No storage mapping for entry point ${info.origin}`);
    }

    for (const name of info.path.slice(1)) {
      current = Reflect.get(current, name) as DomainReference;
      describe(current);
    }

    return current;
  }

  assertReference(reference: DomainReference): void {
    this.canonical(reference);
  }

  field(reference: QueryField): string {
    return this.fieldEntry(reference).path;
  }

  sourceField(reference: QueryField): string {
    const entry = this.fieldEntry(reference);

    return entry.sourcePath ?? entry.path;
  }

  relationship(reference: FetchTarget): RelationshipMapping {
    return this.relationshipById(describe(this.canonical(reference)).id);
  }

  path(reference: FetchTarget): string {
    const canonical = this.canonical(reference);

    return describe(canonical).id === describe(this.document).id
      ? ''
      : this.relationship(canonical as FetchTarget).path;
  }

  /** The outer-to-inner collection route is shared by queries and source selection. */
  scopeReferences(reference: DomainReference): readonly FetchTarget[] {
    return describe(this.canonical(reference)).collections.map(
      (id) => this.relationshipById(id).relationship,
    );
  }

  scopes(reference: DomainReference): readonly string[] {
    return this.scopeReferences(reference).map(
      (ref) => this.relationship(ref).path,
    );
  }

  /** Indexed scalar fields that guarantee an object entity's presence. */
  presenceFields(target: FetchTarget): readonly string[] {
    const canonical = this.canonical(target) as FetchTarget;
    const scope = this.scopes(target).at(-1);

    return [...this.fields.values()]
      .filter((entry) => {
        return (
          hasRequiredValue(canonical, entry.field) &&
          this.scopes(entry.field).at(-1) === scope
        );
      })
      .map((entry) => entry.path);
  }

  private fieldEntry(reference: QueryField): FieldMapping {
    const id = describe(this.canonical(reference)).id;
    const entry = this.fields.get(id);

    if (!entry) {
      throw new Error(`Unmapped field: ${id}`);
    }

    return entry;
  }

  private relationshipById(id: string): RelationshipMapping {
    const entry = this.relationships.get(id);

    if (!entry) {
      throw new Error(`Unmapped relationship: ${id}`);
    }

    return entry;
  }

  private registerEntries(options: MappingOptions): void {
    for (const entry of options.entryPoints ?? []) {
      const from = describe(entry.entity);
      const to = describe(entry.through);
      const root = describe(this.document);

      if (
        from.owner !== root.owner ||
        to.owner !== root.owner ||
        to.origin !== root.origin ||
        from.relationships.length ||
        from.definition !== to.definition ||
        this.entries.has(from.origin)
      ) {
        throw new Error(
          'Entry points must map one entity definition to an unambiguous document route',
        );
      }

      this.entries.set(from.origin, entry.through);
    }
  }

  private validateRoutes(): void {
    const entries = [...this.fields.values()].map((entry) => ({
      reference: entry.field,
      paths: [entry.path, entry.sourcePath ?? entry.path],
    }));
    const relations = [...this.relationships.values()].map((entry) => ({
      reference: entry.relationship,
      paths: [entry.path],
    }));

    for (const entry of [...entries, ...relations]) {
      for (const step of describe(entry.reference).relationships) {
        if (step.path === describe(entry.reference).id) {
          continue;
        }

        const parent = this.relationshipById(step.path).path;

        if (entry.paths.some((path) => !path.startsWith(`${parent}.`))) {
          throw new Error(`Storage paths must be inside ${parent}`);
        }
      }
    }
  }
}
