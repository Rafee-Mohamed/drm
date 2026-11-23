import { Client } from '@elastic/elasticsearch';

export const index = process.env.ELASTICSEARCH_INDEX ?? 'drm-retail-example';

export function createClient(): Client {
  const apiKey = process.env.ELASTICSEARCH_API_KEY;

  return new Client({
    node: process.env.ELASTICSEARCH_URL ?? 'http://127.0.0.1:9200',
    ...(apiKey ? { auth: { apiKey } } : {}),
  });
}
