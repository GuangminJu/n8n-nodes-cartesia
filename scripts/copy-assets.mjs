import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');

const assets = [
  ['nodes/Cartesia/cartesia.svg', 'dist/nodes/Cartesia/cartesia.svg'],
];

for (const [sourceRel, targetRel] of assets) {
  const source = resolve(repoRoot, sourceRel);
  const target = resolve(repoRoot, targetRel);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}
