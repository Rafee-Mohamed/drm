import { captureValue } from '../../condition/value.js';
import { FieldType } from '../../schema/field-type.js';
import type { FieldOptions } from '../../schema/field.js';
import {
  describe,
  type DomainReference,
  type QueryField,
} from '../../schema/reference.js';
import type { Schema } from '../../schema/structure.js';
import type { FetchTarget } from '../../query/target.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';
import { readPath, record } from './read.js';

/**
 * Decode mapped _source into the declared domain shape. Unknown storage fields
 * are discarded; dates become Date values. Required, optional, and nullable
 * descriptors are checked recursively, including every relationship element.
 */
export class SourceDecoder {
  constructor(private readonly mapping: ElasticsearchMapping) {}

  decode(source: unknown): Record<string, unknown> {
    const target = this.mapping.document;

    return this.properties(
      target,
      describe(target).definition.fields,
      record(source, '_source'),
      '',
    );
  }

  /** Decode a selected entity from its physical relationship position. */
  decodeAt(
    target: FetchTarget,
    source: unknown,
    prefix: string,
  ): Record<string, unknown> {
    const canonical = this.mapping.canonical(target) as FetchTarget;

    return this.properties(
      canonical,
      describe(canonical).definition.fields,
      record(source, '_source'),
      prefix,
    );
  }

  private properties(
    reference: DomainReference,
    schema: Schema,
    source: Record<string, unknown>,
    prefix: string,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    for (const [name, definition] of Object.entries(schema)) {
      const child = Reflect.get(reference, name) as DomainReference;

      if (definition.kind === 'object') {
        result[name] = this.properties(
          child,
          definition.fields,
          source,
          prefix,
        );
        continue;
      }

      const path =
        definition.kind === 'field'
          ? this.mapping.sourceField(child as QueryField)
          : this.mapping.relationship(child as FetchTarget).path;
      const value = readPath(source, path, prefix);

      if (this.absent(result, name, value, definition.options)) {
        continue;
      }

      if (definition.kind === 'field') {
        const field = child as QueryField;

        if (definition.array) {
          if (!Array.isArray(value)) {
            throw new Error(`Expected an array at ${path}`);
          }

          result[name] = value.map((item) => this.scalar(field, item));
        } else {
          result[name] = this.scalar(field, value);
        }
      } else {
        const target = child as FetchTarget;
        const fields = definition.resolve().fields;
        const decode = (item: unknown) =>
          this.properties(target, fields, record(item, path), path);

        if (definition.cardinality === 'many') {
          if (!Array.isArray(value)) {
            throw new Error(`Expected a relationship array at ${path}`);
          }

          result[name] = value.map(decode);
        } else {
          result[name] = decode(value);
        }
      }
    }

    return result;
  }

  private absent(
    result: Record<string, unknown>,
    name: string,
    value: unknown,
    options: FieldOptions,
  ): boolean {
    if (value === undefined) {
      if (!options.optional) {
        throw new Error(`Missing required source property: ${name}`);
      }

      return true;
    }

    if (value === null) {
      if (!options.nullable) {
        throw new Error(`Unexpected null source property: ${name}`);
      }

      result[name] = null;

      return true;
    }

    return false;
  }

  private scalar(field: QueryField, value: unknown): unknown {
    if (value === null || value === undefined) {
      throw new Error('Primitive array elements must be non-null');
    }

    if (describe(field).type === FieldType.DATE) {
      if (typeof value !== 'string' && typeof value !== 'number') {
        throw new Error('Expected a source date');
      }

      const date = new Date(value);

      captureValue(field, date);

      return date;
    }

    captureValue(field, value);

    return value;
  }
}
