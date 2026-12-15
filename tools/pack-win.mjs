// Build the Windows app folder from this Mac:  cd app && NODE_OPTIONS="--dns-result-order=ipv4first" node ../tools/pack-win.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.resolve('package.json'));
const { packager } = require('@electron/packager');

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..', 'app');
const out = path.resolve(here, '..', 'dist');

const paths = await packager({
  dir: appDir,
  out,
  name: 'Duggu',
  platform: 'win32',
  arch: 'x64',
  overwrite: true,
  asar: false,
  prune: true,
  icon: path.join(appDir, 'assets', 'duggu.ico'),
  appCopyright: 'Duggu',
  win32metadata: { ProductName: 'Duggu', FileDescription: 'Duggu lives on your desktop' },
  ignore: [/^\/\.cache/, /^\/package-lock\.json$/],
});
console.log('built:', paths.join('\n'));
