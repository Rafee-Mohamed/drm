// Small, hand-checkable data set used by the demo and integration tests.
export const documents = [
  {
    order_id: 'one',
    store_id: 1,
    placed_at: '2024-01-01T00:00:00.000Z',
    cancelled: false,
    tags: ['vip', 'new'],
    buyer: {
      customer_id: 'a',
      address: { city: 'Chennai' },
      properties: [{ name: 'tier', value: 'gold' }],
    },
    attributes: [
      { id: 30, value: 'north' },
      { id: 31, value: 'web' },
    ],
    items: [
      {
        product_id: 'a',
        category: 'books',
        unit_price: 10,
        quantity: 2,
        rating: 5,
        adjustments: [{ kind: 'discount', amount: -1 }],
      },
      {
        product_id: 'b',
        category: 'home',
        unit_price: 20,
        quantity: 1,
        rating: 2,
        adjustments: [],
      },
    ],
  },
  {
    order_id: 'two',
    store_id: 1,
    placed_at: '2024-01-02T00:00:00.000Z',
    cancelled: true,
    tags: ['vip'],
    buyer: { customer_id: 'b', address: { city: 'Madurai' }, properties: [] },
    attributes: [{ id: 30, value: 'south' }],
    items: [
      {
        product_id: 'c',
        category: 'books',
        unit_price: 30,
        quantity: 1,
        rating: null,
        adjustments: [],
      },
      {
        product_id: 'd',
        category: 'books',
        unit_price: 40,
        quantity: 1,
        rating: 4,
        note: 'gift wrap',
        adjustments: [{ kind: 'fee', amount: 2 }],
      },
    ],
  },
  {
    order_id: 'three',
    store_id: 2,
    placed_at: '2024-01-03T00:00:00.000Z',
    cancelled: false,
    tags: [],
    buyer: { customer_id: 'c', address: { city: 'Chennai' }, properties: [] },
    attributes: [{ id: 30, value: 'north' }],
    items: [
      {
        product_id: 'e',
        category: 'home',
        unit_price: 50,
        quantity: 1,
        rating: 1,
        adjustments: [],
      },
    ],
  },
];
