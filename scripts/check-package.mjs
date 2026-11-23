/**
 * Pack DRM and install it in a temporary consumer to verify package contents,
 * runtime imports, and TypeScript declarations for the core and optional adapter.
 * Remove the temporary files afterward; nothing is published.
 */
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const temporary = await mkdtemp(join(tmpdir(), 'drm-consumer-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(command, args, cwd = temporary) {
  return execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

try {
  const packed = JSON.parse(
    run(
      npm,
      ['pack', '--json', '--ignore-scripts', '--pack-destination', temporary],
      root,
    ),
  )[0];
  const files = packed.files.map((entry) => entry.path);

  if (
    files.some((path) => /^(src|test|work|outputs|node_modules)\//.test(path))
  ) {
    throw new Error('The package contains development or temporary files');
  }

  if (
    !files.includes('dist/index.d.ts') ||
    !files.includes('dist/elasticsearch/index.d.ts')
  ) {
    throw new Error('The package is missing public declarations');
  }

  await writeFile(
    join(temporary, 'package.json'),
    JSON.stringify({ private: true, type: 'module' }),
  );
  run(npm, [
    'install',
    join(temporary, packed.filename),
    '--offline',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--package-lock=false',
  ]);

  const fixture = (name) => readFile(join(root, 'test/package', name), 'utf8');

  await writeFile(join(temporary, 'core.mjs'), await fixture('core.mjs'));
  await writeFile(join(temporary, 'core.ts'), await fixture('core.ts'));
  run(process.execPath, ['core.mjs']);

  await writeFile(
    join(temporary, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        types: [],
      },
      include: ['*.ts'],
    }),
  );

  const tsc = join(root, 'node_modules/typescript/bin/tsc');

  run(process.execPath, [tsc, '-p', 'tsconfig.json']);

  // Installing the optional peer is necessary only for the Elasticsearch adapter.
  run(npm, [
    'install',
    '@elastic/elasticsearch@8.17.0',
    '@types/node@22.15.18',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--package-lock=false',
  ]);
  await writeFile(join(temporary, 'adapter.ts'), await fixture('adapter.ts'));
  run(process.execPath, [tsc, '-p', 'tsconfig.json']);
  await writeFile(join(temporary, 'adapter.mjs'), await fixture('adapter.mjs'));
  run(process.execPath, ['adapter.mjs']);

  const metadata = JSON.parse(
    await readFile(join(temporary, 'node_modules/drm/package.json'), 'utf8'),
  );

  if (metadata.name !== 'drm') {
    throw new Error('Incorrect package name');
  }

  console.log(
    `Verified ${packed.filename}: core runtime, declarations, optional adapter, and package contents.`,
  );
} finally {
  await rm(temporary, { recursive: true, force: true });
}
