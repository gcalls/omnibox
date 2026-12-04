// dist/ → release/sdk-call-<version>.zip (one folder sdk-call-<version>/ inside). Run after npm run build.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from './zip.mjs';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(dir, 'dist');
const info = JSON.parse(fs.readFileSync(path.join(dist, 'build.json'), 'utf8'));
const folder = `sdk-call-${info.version}`;
const entries = fs
  .readdirSync(dist)
  .sort()
  .map((f) => ({ name: `${folder}/${f}`, data: fs.readFileSync(path.join(dist, f)) }));

const out = path.join(dir, 'release');
fs.mkdirSync(out, { recursive: true });
const file = path.join(out, `${folder}.zip`);
const buf = zip(entries, new Date(info.built_at));
fs.writeFileSync(file, buf);
console.log(`${path.relative(dir, file)}  ${(buf.length / 1024).toFixed(0)} KB  sha256 ${createHash('sha256').update(buf).digest('hex')}`);
