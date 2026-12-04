// Build dist/ – the files published on the CDN and inside the download zip:
//   sdk-callpack.js  our code only (src/sdk-callpack.js + src/sdk/sdk-*.js), global `Callpack`
//   jssip.js         JsSIP, built exactly like JsSIP's own dist (npm-scripts.mjs: esbuild iife, es2015)
//   pouchdb.js       pouchdb.min.js + pouchdb.find.min.js from the pouchdb packages (unchanged)
//   firestore.js     firebase-app/auth/firestore-compat.js from the firebase package (unchanged)
//   THIRD-PARTY-NOTICES.txt, LICENSE, README.md, CHANGELOG.md, build.json
// Only `//# sourceMappingURL` comments are removed from vendor files (the maps are not published).
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(dir, 'dist');
const read = (p) => fs.readFileSync(path.join(dir, p), 'utf8');
const pkgOf = (name) => JSON.parse(read(`node_modules/${name}/package.json`));
const pkg = JSON.parse(read('package.json'));
const noMaps = (code) => code.replace(/^\/\/# sourceMappingURL=.*$/gm, '').trimEnd() + '\n';

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1. sdk-callpack.js
await build({
  entryPoints: [path.join(dir, 'src/sdk-callpack.js')],
  outfile: path.join(out, 'sdk-callpack.js'),
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: 'Callpack',
  platform: 'browser',
  target: ['es2017'],
  legalComments: 'none',
  define: { __SDK_VERSION__: JSON.stringify(pkg.version) },
  banner: { js: `/*! sdk-callpack ${pkg.version} | MIT | ${pkg.homepage} */` },
  // global `Callpack` = the class; CommonJS / bundlers get it from module.exports
  footer: { js: 'Callpack=Callpack.default;if(typeof module==="object"&&module.exports)module.exports=Callpack;' },
});

// 2. jssip.js – same recipe as node_modules/jssip/npm-scripts.mjs build()
const jssip = pkgOf('jssip');
await build({
  entryPoints: [path.join(dir, 'node_modules/jssip/lib/JsSIP.js')],
  outfile: path.join(out, 'jssip.js'),
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  globalName: 'JsSIP',
  platform: 'browser',
  target: ['es2015'],
  supported: { 'template-literal': false },
  banner: {
    js: `
 /*
  * JsSIP ${jssip.version}
  * ${jssip.description}
  * Copyright: 2012-${new Date().getFullYear()} ${(jssip.contributors || []).join(' ')}
  * Homepage: ${jssip.homepage}
  * License: ${jssip.license}
  */`,
  },
});

// 3. pouchdb.js
fs.writeFileSync(
  path.join(out, 'pouchdb.js'),
  ['node_modules/pouchdb/dist/pouchdb.min.js', 'node_modules/pouchdb/dist/pouchdb.find.min.js'].map((f) => noMaps(read(f))).join('\n'),
);

// 4. firestore.js (global `firebase`, namespaced API)
fs.writeFileSync(
  path.join(out, 'firestore.js'),
  ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']
    .map((f) => `/*! firebase ${pkgOf('firebase').version} – ${f} */\n` + noMaps(read(`node_modules/firebase/${f}`)))
    .join('\n'),
);

// 5. licenses and docs
const apache = read('node_modules/pouchdb/LICENSE');
fs.writeFileSync(
  path.join(out, 'THIRD-PARTY-NOTICES.txt'),
  [
    `jssip.js – JsSIP ${jssip.version} (${jssip.license}) ${jssip.homepage}\n\n${read('node_modules/jssip/LICENSE.md')}`,
    `pouchdb.js – PouchDB ${pkgOf('pouchdb').version} + pouchdb-find (Apache-2.0) https://pouchdb.com\n\n${apache}`,
    `firestore.js – Firebase JS SDK ${pkgOf('firebase').version} (Apache-2.0) https://firebase.google.com\n` +
      'Licensed under the Apache License, Version 2.0 (full text above, in the PouchDB section).',
  ].join('\n\n' + '='.repeat(80) + '\n\n'),
);
['README.md', 'CHANGELOG.md', 'LICENSE'].forEach((f) => fs.copyFileSync(path.join(dir, f), path.join(out, f)));

// 6. build.json – identifies the build (CI compares `tree` with the sources being released)
let tree = process.env.SDK_TREE || '';
let commit = process.env.GITHUB_SHA || '';
try {
  tree = tree || execSync('git rev-parse HEAD:sdk', { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  commit = commit || execSync('git rev-parse HEAD', { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch (error) {
  // not a git checkout
}
const files = {};
fs.readdirSync(out)
  .filter((f) => f.endsWith('.js'))
  .forEach((f) => {
    files[f] = { bytes: fs.statSync(path.join(out, f)).size, sha256: createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex') };
  });
const info = {
  name: 'sdk-callpack',
  version: pkg.version,
  tree,
  commit,
  built_at: new Date().toISOString(),
  libraries: { jssip: jssip.version, pouchdb: pkgOf('pouchdb').version, firebase: pkgOf('firebase').version },
  files,
};
fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify(info, null, 2) + '\n');
Object.entries(files).forEach(([f, { bytes }]) => console.log(`${f.padEnd(18)} ${(bytes / 1024).toFixed(1).padStart(8)} KB`));
console.log(`sdk-callpack ${pkg.version} → dist/`);
