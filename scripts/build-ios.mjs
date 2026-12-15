import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { build } from 'esbuild';
const root = new URL('../', import.meta.url);
process.chdir(root.pathname);
rmSync('dist-ios', { recursive: true, force: true });
const result = spawnSync(process.execPath, ['build.mjs'], { stdio: 'inherit', env: { ...process.env, ORTOLAMA_TARGET: 'ios', OUTPUT: '' } });
if (result.status !== 0) process.exit(result.status ?? 1);
await build({ entryPoints: ['mobile/entry.js'], bundle: true, splitting: true, format: 'esm',
  outdir: 'dist-ios', entryNames: 'mobile', chunkNames: 'quiz/[name]-[hash]', target: 'safari15',
  plugins: [{ name: 'shared-runtime', setup(context) {
    // Zarówno gra, jak i bootstrap muszą używać tej samej instancji adaptera.
    context.onResolve({ filter: /\/(storage|platform)\.js$/ }, args => ({ path: new URL('../src/public/quiz/'+args.path.split('/').pop(), import.meta.url).pathname }));
  } }], legalComments: 'eof' });
await import('./verify-ios.mjs');
