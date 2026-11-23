/** Optional name attached to a group or aggregate expression. */
export interface AliasOptions {
  readonly as?: string;
}

/** Validate and copy an alias so later caller changes cannot affect the expression. */
export function aliasOptions(options: AliasOptions): AliasOptions {
  const alias = options.as;

  if (alias === undefined) {
    return Object.freeze({});
  }

  if (typeof alias !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias)) {
    throw new Error(`Invalid alias: ${alias}`);
  }

  if (['__proto__', 'constructor', 'prototype'].includes(alias)) {
    throw new Error(`Reserved alias: ${alias}`);
  }

  return Object.freeze({ as: alias });
}
