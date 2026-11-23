import type { ElasticsearchClient } from './client.js';
import type { Executor } from '../../engine/executor.js';
import type {
  ElasticsearchRequest,
  ElasticsearchResponse,
} from '../plan/plan.js';
import { PlanRunner } from './runner.js';
import { SearchSession, type ExecutorOptions } from './session.js';

/**
 * Execute a compiled plan through a caller-owned official client. Each call uses
 * one point-in-time snapshot and closes it on success or failure. The client and
 * its connection pool remain owned by the caller and can be shared by engines.
 */
export class ElasticsearchExecutor
  implements Executor<ElasticsearchRequest, ElasticsearchResponse>
{
  private readonly options: ExecutorOptions;

  constructor(
    private readonly client: ElasticsearchClient,
    options: ExecutorOptions = {},
  ) {
    this.options = Object.freeze({ ...options });
  }

  readonly execute = async (
    request: ElasticsearchRequest,
  ): Promise<ElasticsearchResponse> => {
    const session = new SearchSession(this.client, this.options);
    let failed = false;

    try {
      await session.open(request.index);
      const rows = await new PlanRunner(request, session).run();

      return { rows };
    } catch (error) {
      failed = true;

      throw error;
    } finally {
      try {
        await session.close();
      } catch (error) {
        if (!failed) {
          throw error;
        }
      }
    }
  };
}
