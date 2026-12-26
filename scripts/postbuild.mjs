// بعد بناء الواجهة: ندمج ملف الـCSS جوه HTML عشان مفيش request بيوقف الرسم، وبنعمل preload لأول ملف JS.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve('web/dist');
const assets = path.join(dist, 'assets');
const files = await readdir(assets);
const cssFile = files.find((f) => f.startsWith('index-') && f.endsWith('.css'));
let html = await readFile(path.join(dist, 'index.html'), 'utf8');

if (cssFile) {
  const css = await readFile(path.join(assets, cssFile), 'utf8');
  html = html.replace(new RegExp(`<link[^>]*assets/${cssFile}[^>]*>`), '');
  html = html.replace('</head>', `  <style>${css}</style>\n  </head>`);
}

const mainJs = files.find((f) => f.startsWith('index-') && f.endsWith('.js'));
if (mainJs && !html.includes(`assets/${mainJs}" as="script"`)) {
  html = html.replace('</head>', `  <link rel="preload" href="/assets/${mainJs}" as="script" crossorigin />\n  </head>`);
}

await writeFile(path.join(dist, 'index.html'), html);
console.log(`[postbuild] inlined ${cssFile || 'no css'} and preloaded ${mainJs || 'no js'}`);
