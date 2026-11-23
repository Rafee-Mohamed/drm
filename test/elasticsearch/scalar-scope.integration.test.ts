import { randomUUID } from 'node:crypto';
import { Client } from '@elastic/elasticsearch';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildQueryModel,
  array,
  createQueryEngine,
  entity,
  eq,
  field,
  FieldType,
  many,
  one,
  QueryBuilder,
} from '../../src/index.js';
import {
  ElasticsearchCompiler,
  ElasticsearchExecutor,
  ElasticsearchMapping,
  ElasticsearchTransformer,
} from '../../src/elasticsearch/index.js';

const sample = entity('sample', {
  enabled: field(FieldType.BOOL),
  takenAt: field(FieldType.DATE),
});
const owner = entity('owner', { code: field(FieldType.INT) });
const batch = entity('batch', {
  tags: array(FieldType.STRING),
  values: array(FieldType.INT),
  samples: many(sample),
  owner: one(owner).optional(),
});
const qm = buildQueryModel({ batch, sample, owner });
const index = `drm-scalars-${randomUUID()}`;
const client = new Client({
  node: process.env.ELASTICSEARCH_URL ?? 'http://127.0.0.1:9200',
});
const mapping = new ElasticsearchMapping({
  index,
  document: qm.batch,
  entryPoints: [
    { entity: qm.sample, through: qm.batch.samples },
    { entity: qm.owner, through: qm.batch.owner },
  ],
  relationships: [
    { relationship: qm.batch.samples, path: 'samples', nested: true },
    { relationship: qm.batch.owner, path: 'owner', nested: false },
  ],
  fields: [
    { field: qm.batch.tags, path: 'tags' },
    { field: qm.batch.values, path: 'values' },
    { field: qm.batch.samples.enabled, path: 'samples.enabled' },
    { field: qm.batch.samples.takenAt, path: 'samples.taken_at' },
    { field: qm.batch.owner.code, path: 'owner.code' },
  ],
});
const engine = createQueryEngine({
  compiler: new ElasticsearchCompiler(mapping, { pageSize: 1 }),
  executor: new ElasticsearchExecutor(client),
  transformer: new ElasticsearchTransformer(mapping),
});
let created = false;

beforeAll(async () => {
  await client.indices.create({
    index,
    mappings: {
      dynamic: 'strict',
      properties: {
        tags: { type: 'keyword' },
        values: { type: 'integer' },
        samples: {
          type: 'nested',
          properties: {
            enabled: { type: 'boolean' },
            taken_at: { type: 'date' },
          },
        },
        owner: { properties: { code: { type: 'integer' } } },
      },
    },
  });
  created = true;
  await client.index({
    index,
    refresh: true,
    document: {
      tags: ['x', 'x'],
      values: [2, 2],
      samples: [
        { enabled: false, taken_at: '2024-01-01T00:00:00Z' },
        { enabled: true, taken_at: '2024-01-01T00:00:00Z' },
        { enabled: true, taken_at: '2024-01-02T00:00:00Z' },
      ],
      owner: { code: 7 },
    },
  });
  await client.index({
    index,
    refresh: true,
    document: { samples: [], tags: [], values: [] },
  });
}, 30_000);

afterAll(async () => {
  try {
    if (created) {
      await client.indices.delete({ index });
    }
  } finally {
    await client.close();
  }
});

describe('nested scalar group and fetch agreement', () => {
  it('returns boolean groups with all matching related records', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .groupBy(qm.sample.enabled)
        .count(qm.sample)
        .fetch(qm.sample)
        .build(),
    );

    expect(result.rows.map((row) => row.groups[0].value)).toEqual([
      false,
      true,
    ]);
    expect(result.rows.map((row) => row.aggregates[0].value)).toEqual([1, 2]);

    for (const row of result.rows) {
      expect(row.fetch.records).toHaveLength(row.aggregates[0].value);
      expect(
        row.fetch.records.every((item) => item.enabled === row.groups[0].value),
      ).toBe(true);
    }
  });

  it('binds date keys across group pages and restores fetched dates', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .groupBy(qm.sample.takenAt)
        .count(qm.sample)
        .fetch(qm.sample)
        .build(),
    );

    expect(result.rows.map((row) => row.groups[0].value.toISOString())).toEqual(
      ['2024-01-01T00:00:00.000Z', '2024-01-02T00:00:00.000Z'],
    );

    for (const row of result.rows) {
      expect(row.fetch.records).toHaveLength(row.aggregates[0].value);
      expect(
        row.fetch.records.every(
          (item) => item.takenAt.getTime() === row.groups[0].value.getTime(),
        ),
      ).toBe(true);
    }
  });

  it('counts and fetches an optional object entity using its required scalar', async () => {
    const result = await engine.execute(
      new QueryBuilder().count(qm.owner).fetch(qm.owner).build(),
    );

    expect(result.rows[0]!.aggregates[0].value).toBe(1);
    expect(result.rows[0]!.fetch.records).toEqual([{ code: 7 }]);
  });

  it('preserves repeated numeric values and fetched string-array elements', async () => {
    const result = await engine.execute(
      new QueryBuilder()
        .where(eq(qm.batch.tags, 'x'))
        .groupBy(qm.batch.tags)
        .count(qm.batch.values)
        .sum(qm.batch.values)
        .fetch(qm.batch)
        .build(),
    );
    const row = result.rows[0]!;

    expect(result.rows).toHaveLength(1);
    expect(row.groups[0].value).toBe('x');
    expect(row.aggregates.map((metric) => metric.value)).toEqual([2, 4]);
    expect(row.fetch.records[0]!.tags).toEqual(['x', 'x']);
  });
});
