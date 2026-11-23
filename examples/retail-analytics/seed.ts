import { createClient, index } from './client.js';
import { documents } from './data.js';
import { indexMapping } from './index-mapping.js';

const client = createClient();
let created = false;

try {
  if (await client.indices.exists({ index })) {
    throw new Error(
      `Index ${index} already exists. Choose a fresh ELASTICSEARCH_INDEX; seeding never overwrites an index.`,
    );
  }

  await client.indices.create({
    index,
    mappings: indexMapping,
    settings: { number_of_shards: 1, number_of_replicas: 0 },
  });
  created = true;
  const response = await client.bulk({
    refresh: true,
    operations: documents.flatMap((document) => [
      { index: { _index: index, _id: document.order_id } },
      document,
    ]),
  });

  if (response.errors) {
    throw new Error('Could not index all example records');
  }

  console.log(`Loaded ${documents.length} orders into ${index}.`);
} catch (error) {
  if (created) {
    await client.indices.delete({ index });
  }

  throw error;
} finally {
  await client.close();
}
