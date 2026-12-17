import { build } from 'esbuild';
import { readFile, writeFile, mkdir, cp, rm, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'mobile/www');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
let html = await readFile(path.join(root, 'index.html'), 'utf8');
html = html.replace(/\s*<script src="https:\/\/telegram\.org[^>]*><\/script>/, '')
  .replace(/href="\/"/g, 'href="https://prikorm-app.vercel.app/" target="_blank" rel="noopener"')
  .replace(/src="js\/app\.js(?:\?[^\"]*)?"/, 'src="app.js"');
if (!html.includes('src="app.js"')) throw Error('Mobile entry point was not rewritten');
await writeFile(path.join(out, 'index.html'), html);
await cp(path.join(root, 'styles.css'), path.join(out, 'styles.css'));
await cp(path.join(root, 'ui.css'), path.join(out, 'ui.css'));
const sources = ['index.html', 'styles.css', 'ui.css', ...(await readdir(path.join(root, 'js'))).filter(x=>x.endsWith('.js')).map(x=>'js/'+x)];
const assets = new Set();
for (const source of sources) {
  const text = await readFile(path.join(root, source), 'utf8');
  for (const match of text.matchAll(/assets\/[\w./-]+\.(?:png|webp|jpg|jpeg|svg|woff2?)/g)) assets.add(match[0]);
}
let bytes = 0;
for (const asset of assets) {
  await mkdir(path.dirname(path.join(out, asset)), { recursive: true });
  await cp(path.join(root, asset), path.join(out, asset));
  bytes += (await stat(path.join(out, asset))).size;
}
await build({
  entryPoints: [path.join(root, 'mobile/entry.js')], outfile: path.join(out, 'app.js'),
  bundle: true, format: 'esm', target: ['safari16', 'chrome120'], minify: true,
  plugins: [{ name: 'native-adapter', setup(b) {
    b.onResolve({ filter: /^\.\/native\.js$/ }, () => ({ path: path.join(root, 'mobile/bridge.js') }));
  }}]
});
await writeFile(path.join(out, 'build-info.json'), JSON.stringify({ kind: 'internal-native-prototype', assets: assets.size, assetBytes: bytes }, null, 2));
console.log(`Mobile web bundle: ${assets.size} offline assets, ${(bytes/1024/1024).toFixed(1)} MiB. No server URL or credentials included.`);
