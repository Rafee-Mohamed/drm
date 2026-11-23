/** Validate external response objects before reading their properties. */
export function record(
  value: unknown,
  description: string,
): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Expected ${description} to be an object`);
  }

  return value as Record<string, unknown>;
}

/** Read an absolute source path relative to the current relationship object. */
export function readPath(
  source: Record<string, unknown>,
  path: string,
  prefix: string,
): unknown {
  if (prefix && !path.startsWith(`${prefix}.`)) {
    throw new Error(`Source path ${path} is outside ${prefix}`);
  }

  const segments = (prefix ? path.slice(prefix.length + 1) : path).split('.');
  let value: unknown = source;

  for (const segment of segments) {
    if (value === undefined || value === null) {
      return undefined;
    }

    value = record(value, path)[segment];
  }

  return value;
}
