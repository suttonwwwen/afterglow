// Bundles the game into one double-clickable html file.
import { build } from 'esbuild'; import fs from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', loader: { '.glb': 'binary', '.jpg': 'binary' }, write: false, target: 'es2022' });
let h = fs.readFileSync('index.html', 'utf8').replace(/<script type="importmap">.*?<\/script>\n/s, '').replace('<script type="module" src="src/main.js"></script>', () => '<script type="module">' + r.outputFiles[0].text.replace(/<\/script/g, '<\\/script') + '</script>');
h = h.replace('#load{position:fixed;inset:0;z-index:5;background:#07020d', () => '#load{position:fixed;inset:0;z-index:5;background:#07020d url(data:image/jpeg;base64,' + fs.readFileSync('assets/cover.jpg').toString('base64') + ')');
fs.mkdirSync('dist', { recursive: true }); fs.writeFileSync('dist/afterglow.html', h); console.log('dist/afterglow.html', (h.length / 1024 | 0) + ' KB');