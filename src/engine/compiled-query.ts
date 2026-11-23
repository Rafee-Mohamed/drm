import type { Query } from '../query/query.js';

/**
 * Output of compilation, kept together for the duration of one execution.
 *
 * @typeParam Q - Original domain query; preserves its exact result type.
 * @typeParam Request - Database request accepted by the executor.
 * @typeParam Context - Backend information needed to interpret the response.
 * For example, an Elasticsearch compiler can record generated aggregation paths
 * here so its transformer can associate response values with query expressions.
 * Context belongs to this compilation, rather than shared mutable engine state.
 */
export interface CompiledQuery<Q extends Query, Request, Context> {
  readonly query: Q;
  readonly request: Request;
  readonly context: Context;
}
