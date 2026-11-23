import { describe, expect, it } from 'vitest';
import { SourceDecoder } from '../../src/elasticsearch/transformer/source.js';
import { ordersMapping } from '../../examples/retail-analytics/elasticsearch.js';
import { documents } from '../../examples/retail-analytics/data.js';

const mapping = ordersMapping('orders');

describe('Elasticsearch source decoding', () => {
  const decoder = new SourceDecoder(mapping);

  it('reconstructs domain data without leaking storage property names', () => {
    const decoded = decoder.decode(documents[0]);

    expect(decoded.id).toBe('one');
    expect(decoded.placedAt).toBeInstanceOf(Date);
    expect(decoded).not.toHaveProperty('order_id');
    expect(decoded).toHaveProperty('customer.address.city', 'Chennai');
  });

  it('rejects missing required properties and wrong primitive types', () => {
    const source = { ...documents[0] };

    expect(() => decoder.decode({ ...source, order_id: undefined })).toThrow(
      'required',
    );
    expect(() => decoder.decode({ ...source, store_id: '1' })).toThrow(
      'number',
    );
    expect(() => decoder.decode({ ...source, placed_at: 'invalid' })).toThrow(
      'Date',
    );
    expect(() => decoder.decode({ ...source, tags: [null] })).toThrow(
      'non-null',
    );
  });

  it('checks every related value and preserves optional absence', () => {
    const source = documents[0]!;

    expect(() => decoder.decode({ ...source, items: {} })).toThrow('array');
    expect(() =>
      decoder.decode({
        ...source,
        items: [{ ...source.items[0], rating: 'five' }],
      }),
    ).toThrow('number');
    expect(() => decoder.decode({ ...source, buyer: null })).toThrow('null');
    expect(decoder.decode(source)).toHaveProperty(
      'lines.0.adjustments.0.amount',
      -1,
    );
    expect(decoder.decode(source)).not.toHaveProperty('lines.0.note');
  });
});
