import type { estypes } from '@elastic/elasticsearch';
import type { Binding } from '../plan/bindings.js';
import type {
  AfterKey,
  ElasticsearchRequest,
  ExecutionRow,
  SearchResponse,
} from '../plan/plan.js';
import { record } from '../transformer/read.js';
import { aggregation } from './response.js';
import type { SearchSession } from './session.js';

/** Execute the plan depth first, retaining native responses for transformation. */
export class PlanRunner {
  private readonly rows: ExecutionRow[] = [];
  private records = 0;

  constructor(
    private readonly plan: ElasticsearchRequest,
    private readonly session: SearchSession,
  ) {}

  async run(): Promise<readonly ExecutionRow[]> {
    await this.group([]);

    return this.rows;
  }

  private async group(bindings: readonly Binding[]): Promise<void> {
    const operation = this.plan.groups[bindings.length];

    if (!operation) {
      await this.leaf(bindings);

      return;
    }

    let after: AfterKey | undefined;
    let previous: string | undefined;

    while (true) {
      const response = await this.session.search(
        operation.search(bindings, after),
      );
      const node = aggregation(response, operation.path);

      if (!Array.isArray(node.buckets)) {
        throw new Error('Expected composite aggregation buckets');
      }

      for (const raw of node.buckets) {
        const key = record(record(raw, 'bucket').key, 'bucket key').value;

        if (
          key !== null &&
          typeof key !== 'string' &&
          typeof key !== 'number' &&
          typeof key !== 'boolean'
        ) {
          throw new Error('Invalid composite bucket key');
        }

        await this.group([
          ...bindings,
          { field: this.plan.groupFields[bindings.length]!, value: key },
        ]);
      }

      if (!node.buckets.length || !node.after_key) {
        return;
      }

      after = record(node.after_key, 'composite cursor') as AfterKey;
      const cursor = JSON.stringify(after);

      if (cursor === previous) {
        throw new Error('Elasticsearch repeated a composite cursor');
      }

      previous = cursor;
    }
  }

  private async leaf(bindings: readonly Binding[]): Promise<void> {
    if (this.rows.length >= this.session.maxRows) {
      throw new Error('Query exceeds maxRows; increase the executor budget');
    }

    const metrics: SearchResponse[] = [];

    for (const operation of this.plan.metrics) {
      metrics.push(await this.session.search(operation.search(bindings)));
    }

    const fetchPages = await this.fetch(bindings);

    this.rows.push({ bindings, metrics, fetchPages });
  }

  private async fetch(
    bindings: readonly Binding[],
  ): Promise<readonly SearchResponse[]> {
    const operation = this.plan.fetch;
    const pages: SearchResponse[] = [];

    if (!operation || operation.limit === 0) {
      return pages;
    }

    let after: estypes.SortResults | undefined;
    let count = 0;
    let previous: string | undefined;

    while (operation.limit === undefined || count < operation.limit) {
      const response = await this.session.search(
        operation.search(bindings, after),
      );
      const hits = response.hits.hits;

      if (!hits.length) {
        break;
      }

      pages.push(response);
      count += hits.reduce(
        (total, hit) => total + operation.select(hit._source, bindings).length,
        0,
      );

      if (
        this.records + Math.min(count, operation.limit ?? count) >
        this.session.maxRecords
      ) {
        throw new Error(
          'Query exceeds maxRecords; increase the executor budget',
        );
      }

      after = hits.at(-1)?.sort;
      const cursor = JSON.stringify(after);

      if (!after || cursor === previous) {
        throw new Error('Missing or repeated fetch cursor');
      }

      previous = cursor;
    }

    this.records += Math.min(count, operation.limit ?? count);

    return pages;
  }
}
