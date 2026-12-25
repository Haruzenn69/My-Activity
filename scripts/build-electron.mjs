import { build } from 'esbuild';
import { existsSync, mkdirSync, cpSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = resolve(root, 'dist/electron/main.cjs');

mkdirSync(dirname(outFile), { recursive: true });

await build({
  entryPoints: [resolve(root, 'electron/main.ts')],
  outfile: outFile,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron', 'koffi'],
  sourcemap: false,
  logLevel: 'info',
});

for (const asset of ['icon.ico', 'icon.png']) {
  const from = resolve(root, 'build', asset);
  if (existsSync(from)) cpSync(from, resolve(root, 'dist/electron', asset));
}
