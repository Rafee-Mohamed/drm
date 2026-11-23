/** Domain value types. Database-specific types belong to a storage mapping. */
export enum FieldType {
  BOOL = 'boolean',
  DATE = 'date',
  FLOAT = 'float',
  INT = 'integer',
  STRING = 'string',
  TXT = 'text',
}

/** TypeScript value associated with each supported primitive schema kind. */
export interface PrimitiveTypeMap {
  [FieldType.BOOL]: boolean;
  [FieldType.DATE]: Date;
  [FieldType.FLOAT]: number;
  [FieldType.INT]: number;
  [FieldType.STRING]: string;
  [FieldType.TXT]: string;
}

/** Look up the data value type for primitive kind T. */
export type PrimitiveValue<T extends FieldType> = PrimitiveTypeMap[T];
