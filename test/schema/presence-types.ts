import {
  array,
  entity,
  field,
  FieldType,
  many,
  one,
  type Model,
} from '../../src/index.js';

const child = entity('child', { id: field(FieldType.INT) });
const schema = entity('example', {
  rating: field(FieldType.INT).nullable(),
  note: field(FieldType.STRING).optional(),
  tags: array(FieldType.STRING).nullable().optional(),
  child: one(child).nullable(),
  children: many(child).optional(),
});

export function checkPresenceTypes(): void {
  const value: Model<typeof schema> = { rating: null, child: null };

  value.rating = 5;
  value.note = 'hello';
  value.tags = ['gift'];
  value.tags = null;
  value.child = { id: 1 };
  value.children = [{ id: 2 }];

  // @ts-expect-error an optional string does not accept null
  value.note = null;
  // @ts-expect-error nullable array does not mean nullable elements
  value.tags = ['gift', null];
  // @ts-expect-error primitive array elements retain their type
  value.tags = [1];
  // @ts-expect-error nullable integer does not accept strings
  value.rating = '5';
  // @ts-expect-error exact optional properties do not accept explicit undefined
  value.note = undefined;
  // @ts-expect-error a nullable single relationship is not a collection
  value.child = [{ id: 1 }];
  // @ts-expect-error an optional collection is not nullable
  value.children = null;
}
