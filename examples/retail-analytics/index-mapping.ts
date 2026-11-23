import type { estypes } from '@elastic/elasticsearch';

// Physical Elasticsearch layout. Domain references are mapped in elasticsearch.ts.
export const indexMapping: estypes.MappingTypeMapping = {
  dynamic: 'strict',
  properties: {
    order_id: { type: 'keyword' },
    store_id: { type: 'integer' },
    placed_at: { type: 'date' },
    cancelled: { type: 'boolean' },
    tags: { type: 'keyword' },
    buyer: {
      properties: {
        customer_id: { type: 'keyword' },
        address: { properties: { city: { type: 'keyword' } } },
        properties: {
          type: 'nested',
          properties: { name: { type: 'keyword' }, value: { type: 'keyword' } },
        },
      },
    },
    attributes: {
      type: 'nested',
      properties: { id: { type: 'integer' }, value: { type: 'keyword' } },
    },
    items: {
      type: 'nested',
      properties: {
        product_id: { type: 'keyword' },
        category: { type: 'keyword' },
        unit_price: { type: 'double' },
        quantity: { type: 'integer' },
        rating: { type: 'integer' },
        note: { type: 'text', fields: { keyword: { type: 'keyword' } } },
        adjustments: {
          type: 'nested',
          properties: { kind: { type: 'keyword' }, amount: { type: 'double' } },
        },
      },
    },
  },
};
