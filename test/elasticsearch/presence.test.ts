import { describe, expect, it } from 'vitest';
import {
  array,
  buildQueryModel,
  entity,
  field,
  FieldType,
  one,
  QueryBuilder,
} from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchMapping,
} from '../../src/elasticsearch/index.js';

const person = entity('person', {
  code: field(FieldType.INT),
  display: field(FieldType.STRING).nullable(),
  tags: array(FieldType.STRING),
});
const record = entity('record', { person: one(person).optional() });
const qm = buildQueryModel({ record, person });

function mapping(includeCode: boolean) {
  return new ElasticsearchMapping({
    index: 'test',
    document: qm.record,
    entryPoints: [{ entity: qm.person, through: qm.record.person }],
    relationships: [
      { relationship: qm.record.person, path: 'person', nested: false },
    ],
    fields: [
      { field: qm.record.person.display, path: 'person.display' },
      { field: qm.record.person.tags, path: 'person.tags' },
      ...(includeCode
        ? [{ field: qm.record.person.code, path: 'person.code' }]
        : []),
    ],
  });
}

describe('object entity count presence', () => {
  it('requires an indexed value guaranteed to exist when the entity exists', () => {
    const compiler = new ElasticsearchCompiler(mapping(false));

    expect(() =>
      compiler.compile(new QueryBuilder().count(qm.person).build()),
    ).toThrow('presence field');
  });

  it('uses required scalar fields even when the relationship itself is optional', () => {
    const storage = mapping(true);

    expect(storage.presenceFields(qm.person)).toEqual(['person.code']);
    expect(() =>
      new ElasticsearchCompiler(storage).compile(
        new QueryBuilder().count(qm.person).build(),
      ),
    ).not.toThrow();
  });
});
