// Assemble the hosting folder (Firebase Hosting public dir) from release zips:
//   <out>/index.html                      ← ../site/ (sdk.gcalls.co root page)
//   <out>/call/index.html, demo.html, assets/  ← site/
//   <out>/call/<version>/*.js             every zip in --zips (pinned, immutable)
//   <out>/call/*.js, build.json           the newest version (latest)
//   <out>/call/download/sdk-call-<version>.zip
//   <out>/call/versions.json              versions + changelog (CHANGELOG.md) + zip size / sha256
// Usage: node scripts/site.mjs [--zips release] [--out ../public]
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzip } from './zip.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? path.resolve(process.argv[i + 1]) : fallback;
};
const zipsDir = arg('zips', path.join(dir, 'release'));
const out = arg('out', path.resolve(dir, '../public'));
const call = path.join(out, 'call');

const semver = (v) => v.split(/[.-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
const compare = (a, b) => {
  const x = semver(a);
  const y = semver(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return 1; // 2.0.0 > 2.0.0-rc
    if (y[i] === undefined) return -1;
    if (x[i] !== y[i]) return typeof x[i] === typeof y[i] ? (x[i] > y[i] ? 1 : -1) : typeof x[i] === 'number' ? 1 : -1;
  }
  return 0;
};

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, entry.name);
    const d = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

// CHANGELOG.md: "## [x.y.z] - date" then "### Section" then "- item" (continuation lines indented)
function changelog() {
  const versions = [];
  let current = null;
  let section = null;
  for (const line of fs.readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8').split(/\r?\n/)) {
    let m;
    if ((m = line.match(/^## \[([^\]]+)\](?:\s*-\s*(\S+))?/))) {
      current = { version: m[1], date: m[2] || '', notes: {} };
      versions.push(current);
      section = null;
    } else if (current && (m = line.match(/^### (.+)/))) {
      section = m[1].trim();
      current.notes[section] = [];
    } else if (current && section && (m = line.match(/^- (.+)/))) {
      current.notes[section].push(m[1].trim());
    } else if (current && section && /^\s{2,}\S/.test(line) && current.notes[section].length) {
      const items = current.notes[section];
      items[items.length - 1] += ` ${line.trim()}`;
    }
  }
  return versions;
}

fs.rmSync(call, { recursive: true, force: true });
fs.mkdirSync(path.join(call, 'download'), { recursive: true });

const zips = fs.existsSync(zipsDir) ? fs.readdirSync(zipsDir).filter((f) => /^sdk-call-.+\.zip$/.test(f)) : [];
const released = {};
let latest = null;
for (const file of zips) {
  const buf = fs.readFileSync(path.join(zipsDir, file));
  const files = unzip(buf);
  const build = files.find((f) => f.name.endsWith('/build.json'));
  if (!build) throw new Error(`${file}: build.json missing`);
  const info = JSON.parse(build.data.toString('utf8'));
  if (file !== `sdk-call-${info.version}.zip`) throw new Error(`${file}: contains version ${info.version}`);
  const target = path.join(call, info.version);
  fs.mkdirSync(target, { recursive: true });
  files.forEach((f) => fs.writeFileSync(path.join(target, path.basename(f.name)), f.data));
  fs.writeFileSync(path.join(call, 'download', file), buf);
  released[info.version] = {
    zip: `download/${file}`,
    bytes: buf.length,
    sha256: createHash('sha256').update(buf).digest('hex'),
    built_at: info.built_at,
    libraries: info.libraries,
  };
  if (!latest || compare(info.version, latest) > 0) latest = info.version;
}

if (latest) {
  const from = path.join(call, latest);
  fs.readdirSync(from)
    .filter((f) => f.endsWith('.js') || f === 'build.json')
    .forEach((f) => fs.copyFileSync(path.join(from, f), path.join(call, f)));
}
copyDir(path.join(dir, 'site'), call);
// Cache-busting: the pages load assets/*.js|css and the latest sdk-callpack.js with ?v=<latest>, so a new release
// is never mixed with files still cached by the browser or a CDN (Cloudflare) from the previous one.
const stamp = latest || 'dev';
fs.readdirSync(call)
  .filter((f) => f.endsWith('.html'))
  .forEach((f) => {
    const file = path.join(call, f);
    const html = fs.readFileSync(file, 'utf8').replace(
      /((?:src|href)=")((?:assets\/[^"?]+\.(?:js|css))|sdk-callpack\.js)"/g,
      (m, attr, url) => `${attr}${url}?v=${stamp}"`,
    );
    fs.writeFileSync(file, html);
  });
const rootSite = path.resolve(dir, '../site');
if (fs.existsSync(rootSite)) copyDir(rootSite, out);

const notes = changelog();
const all = new Set([...notes.map((v) => v.version), ...Object.keys(released)]);
const versions = [...all]
  .sort((a, b) => compare(b, a))
  .map((version) => {
    const n = notes.find((v) => v.version === version) || { notes: {} };
    const r = released[version] || {};
    return { version, date: n.date || (r.built_at || '').slice(0, 10), notes: n.notes, zip: r.zip || null, bytes: r.bytes || null, sha256: r.sha256 || null };
  });
fs.writeFileSync(
  path.join(call, 'versions.json'),
  JSON.stringify({ latest, libraries: latest ? released[latest].libraries : null, versions }, null, 2) + '\n',
);
console.log(`site → ${out}  (versions: ${Object.keys(released).sort(compare).join(', ') || 'none'}, latest: ${latest || '-'})`);
