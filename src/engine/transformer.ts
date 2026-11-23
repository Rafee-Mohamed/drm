import type { Query } from '../query/query.js';
import type { QueryResult } from '../result/query-result.js';
import type { CompiledQuery } from './compiled-query.js';

/**
 * Interpret a backend response using the context produced by its compiler.
 * Implementations must validate response structure before constructing the
 * query-shaped result; a client response type alone cannot establish that the
 * expected groups or aggregate values were actually returned.
 *
 * @typeParam Request - Request carried by the compiled query.
 * @typeParam RawResponse - Response returned by the paired executor.
 * @typeParam Context - Interpretation information supplied by the compiler.
 */
export interface Transformer<Request, RawResponse, Context> {
  readonly transform: <Q extends Query>(
    compiled: CompiledQuery<Q, Request, Context>,
    response: RawResponse,
  ) => QueryResult<Q>;
}
