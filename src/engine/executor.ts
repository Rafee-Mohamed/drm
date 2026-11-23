/**
 * Perform database I/O and return its response without domain transformation.
 * Implementations can manage connection pools, batching, or rate limits.
 *
 * @typeParam Request - Database request produced by a compatible compiler.
 * @typeParam RawResponse - Response returned to the paired transformer. Backend
 * adapters should retain their client library's response types at this boundary.
 */
export interface Executor<Request, RawResponse> {
  readonly execute: (request: Request) => Promise<RawResponse>;
}
