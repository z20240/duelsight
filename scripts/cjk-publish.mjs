// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): build the Simplified Chinese and Japanese card
// details files from their sources (scripts/cjk-details.mjs) into a folder OUTSIDE this
// repository, ready to publish as a static site:
//
//   node scripts/cjk-publish.mjs --out <folder>
//
// It writes <out>/cjk/details-zh-<sha8>.json, <out>/cjk/details-ja-<sha8>.json and
// <out>/cjk/index.json, the index the extension reads (src/shared/cjk-details.ts):
//
//   { "schemaVersion": 1, "updatedAt": "<ISO date>",
//     "details": { "zh": { "path": "details-zh-<sha8>.json", "sha256": "<64 hex>" }, "ja": { … } } }
//
// Sources, all fetched fresh: DuelSight's settings file, its English details file and its
// current card release's catalog (the CDN the build's settingsUrl names), ygocdb's cards.zip, and
// MyCard's ja-JP cards.cdb (read with node:sqlite). It stops with an error, writing nothing, when
// a language would have its own text for fewer than MIN_COVERAGE of the cards: a broken source
// never replaces the published files (.github/workflows/cjk-details.yml).

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { inflateRawSync } from "node:zlib";

import { artOriginals } from "./art-originals.mjs";
import { insideRepository } from "./card-details.mjs";
import { buildCjkDetails, jaEntries, nameAliases, serialize, ygocdbEntries } from "./cjk-details.mjs";
import { loadForkConfig } from "./fork-config.mjs";

export const YGOCDB_ZIP = "https://ygocdb.com/api/v0/cards.zip";
export const JA_CDB = "https://raw.githubusercontent.com/mycard/ygopro-database/master/locales/ja-JP/cards.cdb";
/** The least share of cards a language must have its own text for to be published. */
export const MIN_COVERAGE = 0.9;

/** One file of a zip archive (stored or deflated), by name; null when it is not there. */
export function readZipEntry(buf, wanted) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip archive");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n += 1) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip central directory");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLength = buf.readUInt16LE(p + 28);
    const extraLength = buf.readUInt16LE(p + 30);
    const commentLength = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf-8", p + 46, p + 46 + nameLength);
    p += 46 + nameLength + extraLength + commentLength;
    if (name !== wanted) continue;
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error("bad zip local header");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method === 0) return Buffer.from(data);
    if (method === 8) return inflateRawSync(data);
    throw new Error(`zip method ${method} not supported`);
  }
  return null;
}

async function get(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "duelsight-cjk-details" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt >= 3) throw new Error(`${url}: ${error instanceof Error ? error.message : String(error)}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}
const getJson = async (url) => JSON.parse((await get(url)).toString("utf-8"));

/** The Japanese `texts` rows of a cards.cdb (SQLite) file. */
async function readCdb(bytes) {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(join(tmpdir(), "cjk-cdb-"));
  try {
    const path = join(dir, "cards.cdb");
    writeFileSync(path, bytes);
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      return db.prepare("SELECT id, name, desc FROM texts").all();
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function publish(out) {
  const config = loadForkConfig();
  if (!config.settingsUrl) throw new Error("the build names no settings file");
  const settings = await getJson(config.settingsUrl);
  if (!settings.details?.path) throw new Error("the settings file names no English details file");
  const english = await getJson(new URL(settings.details.path, config.settingsUrl).href);
  let catalog = null;
  if (settings.release?.path) {
    const releaseUrl = new URL(settings.release.path, config.settingsUrl).href;
    const release = await getJson(releaseUrl);
    catalog = await getJson(new URL(release.catalog.path, releaseUrl).href);
  }
  const originals = artOriginals(catalog);
  const zipped = await get(YGOCDB_ZIP);
  const ygocdb = readZipEntry(zipped, "cards.json");
  if (!ygocdb) throw new Error("ygocdb's cards.zip has no cards.json");
  const ygocdbJson = JSON.parse(ygocdb.toString("utf-8"));
  const aliases = nameAliases(catalog, ygocdbJson);
  const sources = {
    zh: ygocdbEntries(ygocdbJson),
    ja: jaEntries(await readCdb(await get(JA_CDB))),
  };
  const index = { schemaVersion: 1, updatedAt: new Date().toISOString(), details: {} };
  const written = [];
  for (const lang of ["zh", "ja"]) {
    const { file, report } = buildCjkDetails({ lang, english, entries: sources[lang], originals, aliases });
    const coverage = report.text.local / Math.max(1, report.cards);
    console.log(`${lang}: ${report.cards} cards; text ${report.text.local} local / ${report.text.english} English (${(coverage * 100).toFixed(1)}%); names ${report.name.local}; type lines ${report.type.local} local / ${report.type.english} English`);
    if (coverage < MIN_COVERAGE) throw new Error(`${lang}: only ${(coverage * 100).toFixed(1)}% of the cards have their own text (at least ${MIN_COVERAGE * 100}% needed): not published`);
    const { bytes, sha256, path } = serialize(file);
    written.push({ path, bytes });
    index.details[lang] = { path, sha256 };
  }
  const dir = join(out, "cjk");
  mkdirSync(dir, { recursive: true });
  for (const { path, bytes } of written) writeFileSync(join(dir, path), bytes);
  writeFileSync(join(dir, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
  writeFileSync(join(out, ".nojekyll"), "");
  writeFileSync(
    join(out, "index.html"),
    '<!doctype html><meta charset="utf-8"><title>DuelSight CJK data</title><p>Card details data for the unofficial DuelSight CJK fork: <a href="cjk/index.json">cjk/index.json</a>. Yu-Gi-Oh! card names and texts belong to Konami.</p>\n',
  );
  console.log(`wrote ${dir}/index.json`);
  return index;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ options: { out: { type: "string" } } });
  if (!values.out) {
    console.error("usage: node scripts/cjk-publish.mjs --out <folder outside the repository>");
    process.exit(2);
  }
  const out = resolve(values.out);
  if (insideRepository(out, fileURLToPath(new URL("..", import.meta.url)))) {
    console.error("refusing to write card texts inside the repository");
    process.exit(2);
  }
  await publish(out);
}
