import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {basename, dirname, extname, join, relative, resolve} from 'node:path';

const ASSETS = 'assets/build/';
const hash = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

export function createAssets(root, stage) {
  const built = new Map();
  const visiting = new Set();
  mkdirSync(join(stage, ASSETS), {recursive: true});

  // Rewrite the Atlas's relative ES module imports and CSS URLs before hashing
  // their parents. Identical source files therefore produce identical URLs.
  function compile(path) {
    if (built.has(path)) return built.get(path);
    if (visiting.has(path)) throw new Error('Circular asset import at ' + path);
    visiting.add(path);
    if (relative(root, resolve(root, path)).startsWith('..')) throw new Error('Asset outside root: ' + path);
    let bytes = readFileSync(join(root, path));
    const extension = extname(path);
    const child = name => './' + basename(compile(join(dirname(path), name)));
    if (extension === '.js') {
      let code = bytes.toString().replace(/(\b(?:from\s+|import\s*(?:\(\s*)?))(['"])(\.{1,2}\/[^'"]+\.js)\2/g,
        (_, prefix, quote, name) => prefix + quote + child(name) + quote);
      // A fetch URL normally resolves against the document. Resolve this immutable
      // payload against the built module; the separately updated survey snapshot
      // and the live survey API retain their ordinary URLs.
      code = code.replace(/\bfetch\(\s*(['"])(?:\.\/)?evidence\.json(?:\?[^'"]*)?\1/g,
        () => "fetch(new URL('./" + basename(compile('evidence.json')) + "', import.meta.url)");
      bytes = Buffer.from(code);
    }
    if (extension === '.css') {
      bytes = Buffer.from(bytes.toString().replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/g,
        (literal, _, name) => /^(?:[a-z]+:|\/|#)/i.test(name) ? literal : 'url("' + child(name) + '")'));
    }
    const filename = ASSETS + basename(path, extension) + '.' + hash(bytes) + extension;
    writeFileSync(join(stage, filename), bytes);
    built.set(path, filename);
    visiting.delete(path);
    return filename;
  }
  return compile;
}

export function linkAssets(html, compile) {
  const block = /<!-- atlas-assets:start -->([\s\S]*?)<!-- atlas-assets:end -->/;
  if (!block.test(html)) throw new Error('index.html needs the atlas-assets:start and atlas-assets:end comments.');
  return html.replace(block, (_, tags) => {
    const linked = tags.replace(/<(?:link|script)\b[^>]*>/g, tag => {
      const match = /\b(href|src)="([^"]+)"/.exec(tag);
      if (!match) throw new Error('Missing asset URL: ' + tag);
      const source = /\bdata-atlas-source="([^"]+)"/.exec(tag)?.[1] || match[2].split('?')[0];
      const next = tag.replace(match[0], match[1] + '="' + compile(source) + '"');
      return next.includes('data-atlas-source=') ? next : next.replace('>', ' data-atlas-source="' + source + '">');
    });
    return '<!-- atlas-assets:start -->' + linked + '<!-- atlas-assets:end -->';
  });
}
