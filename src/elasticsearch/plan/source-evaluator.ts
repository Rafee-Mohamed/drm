import type { Condition } from '../../condition/condition.js';
import { captureValue } from '../../condition/value.js';
import { FieldType } from '../../schema/field-type.js';
import {
  describe,
  type DomainReference,
  type QueryField,
} from '../../schema/reference.js';
import type { ElasticsearchMapping } from '../mapping/mapping.js';
import { readPath, record } from '../transformer/read.js';
import { groupValue } from '../transformer/values.js';

export interface SourceFrame {
  readonly source: Record<string, unknown>;
  readonly prefix: string;
}

/**
 * Evaluate fetch selection against _source using the same exact-value semantics
 * as the indexed filters. Metrics remain native aggregations; this evaluator
 * selects returned nested records without Elasticsearch's inner_hits window cap.
 */
export class SourceEvaluator {
  constructor(private readonly mapping: ElasticsearchMapping) {}

  matches(condition: Condition, frame: SourceFrame): boolean {
    if (condition.kind === 'logical') {
      return condition.op === 'and'
        ? condition.conditions.every((child) => this.matches(child, frame))
        : condition.conditions.some((child) => this.matches(child, frame));
    }

    if (condition.kind === 'not') {
      return !this.matches(condition.condition, frame);
    }

    if (condition.kind === 'collection') {
      return this.frames(condition.collection, frame).some((child) =>
        this.matches(condition.condition, child),
      );
    }

    // Empty membership is a constant, even if its field's collection is absent.
    // An enclosing within() still requires an element before reaching this test.
    if (condition.kind === 'membership' && !condition.values.length) {
      return condition.op === 'not_in';
    }

    return this.frames(condition.field, frame).some((child) =>
      this.leaf(condition, child),
    );
  }

  frames(
    reference: DomainReference,
    frame: SourceFrame,
  ): readonly SourceFrame[] {
    const scopes = this.mapping.scopes(reference);
    const start = frame.prefix ? scopes.indexOf(frame.prefix) + 1 : 0;
    let frames: readonly SourceFrame[] = [frame];

    for (const path of scopes.slice(start)) {
      frames = frames.flatMap((parent) => this.children(path, parent));
    }

    return frames;
  }

  children(path: string, frame: SourceFrame): readonly SourceFrame[] {
    const value = readPath(frame.source, path, frame.prefix);

    if (value === undefined || value === null) {
      return [];
    }

    if (!Array.isArray(value)) {
      throw new Error(`Expected a relationship array at ${path}`);
    }

    return value.map((source) => ({
      source: record(source, path),
      prefix: path,
    }));
  }

  bound(field: QueryField, value: unknown, frame: SourceFrame): boolean {
    const values = this.values(field, frame);
    const operand = this.scalar(field, groupValue(field, value));

    return operand === null ? values.length === 0 : values.includes(operand);
  }

  private leaf(
    node: Exclude<Condition, { kind: 'logical' | 'not' | 'collection' }>,
    frame: SourceFrame,
  ): boolean {
    const values = this.values(node.field, frame);

    if (node.kind === 'presence') {
      return node.op === 'is_null' ? values.length === 0 : values.length > 0;
    }

    if (node.kind === 'membership') {
      const found = node.values.some((value) =>
        value === null
          ? values.length === 0
          : values.some((item) => item === this.scalar(node.field, value)),
      );

      return node.op === 'in' ? found : !found;
    }

    const operand = this.scalar(node.field, node.value);
    const equal =
      operand === null ? values.length === 0 : values.includes(operand);

    switch (node.op) {
      case 'eq':
        return equal;
      case 'not_eq':
        return !equal;
      case 'gt':
        return values.some(
          (value) => value !== null && operand !== null && value > operand,
        );
      case 'gte':
        return values.some(
          (value) => value !== null && operand !== null && value >= operand,
        );
      case 'lt':
        return values.some(
          (value) => value !== null && operand !== null && value < operand,
        );
      case 'lte':
        return values.some(
          (value) => value !== null && operand !== null && value <= operand,
        );
    }
  }

  private values(
    field: QueryField,
    frame: SourceFrame,
  ): (string | number | boolean)[] {
    const raw = readPath(
      frame.source,
      this.mapping.sourceField(field),
      frame.prefix,
    );
    const values: unknown[] = Array.isArray(raw) ? raw : [raw];

    return values
      .filter((value) => value !== null && value !== undefined)
      .map((value) => {
        const scalar = this.scalar(field, value);

        if (scalar === null) {
          throw new Error('Unexpected null scalar');
        }

        return scalar;
      });
  }

  private scalar(
    field: QueryField,
    value: unknown,
  ): string | number | boolean | null {
    if (value === null) {
      return null;
    }

    if (describe(field).type === FieldType.DATE) {
      if (
        !(value instanceof Date) &&
        typeof value !== 'string' &&
        typeof value !== 'number'
      ) {
        throw new Error('Expected a source date');
      }

      const date = value instanceof Date ? value : new Date(value);

      captureValue(field, date);

      return date.getTime();
    }

    return captureValue(field, value);
  }
}
