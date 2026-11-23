import type { Query } from '../query/query.js';
import type { CompiledQuery } from './compiled-query.js';

/**
 * Translate a domain query into a backend request and interpretation context.
 * Compilation performs no database I/O. Storage mappings belong to the compiler
 * implementation's configuration, rather than the domain query.
 *
 * @typeParam Request - Request type consumed by the paired executor.
 * @typeParam Context - Information consumed by the paired transformer.
 */
export interface Compiler<Request, Context> {
  readonly compile: <Q extends Query>(
    query: Q,
  ) => CompiledQuery<Q, Request, Context>;
}
