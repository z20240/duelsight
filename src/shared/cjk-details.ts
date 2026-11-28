// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): the Simplified Chinese and Japanese card details
// files. They are not on DuelSight's CDN: a scheduled workflow of this fork builds them every day
// from ygocdb and MyCard (scripts/cjk-publish.mjs, .github/workflows/cjk-details.yml) and
// publishes them on GitHub Pages with an index:
//
//   { "schemaVersion": 1, "updatedAt": "…",
//     "details": { "zh": { "path": "details-zh-<sha8>.json", "sha256": "<64 hex>" }, "ja": { … } } }
//
// The background fetches the index (at most once an hour, and again a few minutes after a
// failure) and keeps the last good one in storage. Everything that reads the settings for the card
// details (the tooltip, the popup's card language menu, the pictures fetched ahead) reads them
// through `readEffectiveSettings`, which adds the index's languages to the settings file's own
// (`localDetails`), with their absolute address (`url`). From there upstream's code does the rest:
// the popup lists the languages, the tooltip loads, checks and caches the file and shows its names,
// type lines, texts and labels. They are offered only while the settings file names DuelSight's
// English details file (without it the maintainer has taken the details down).

import { createSettingsCore } from "../../vendor/cardvision-browser/host-settings.js";
import type { DetailsSource, Settings } from "../settings/schema.js";
import { SETTINGS_SCHEMA, type KeyValueStorage } from "../settings/store.js";

export const CJK_INDEX_URL = "https://z20240.github.io/duelsight/cjk/index.json";
export const CJK_INDEX_KEY = "cjk.index";
/** A good index is fetched again after this long. */
export const CJK_REFRESH_MS = 60 * 60 * 1000;
/** After a failed fetch, the next try waits this long. */
export const CJK_RETRY_MS = 5 * 60 * 1000;

/** The languages the index may name. */
export const CJK_LANGUAGES = ["zh", "ja"] as const;

const PATH = /^[A-Za-z0-9._-]+\.json$/;
const SHA256 = /^[0-9a-f]{64}$/;

interface Stored {
  raw?: unknown;
  fetchedAt?: number;
  triedAt?: number;
}

/** The index's details files by language, each with its address; {} for an index it cannot read. */
export function parseCjkIndex(raw: unknown, indexUrl: string = CJK_INDEX_URL): Record<string, DetailsSource> {
  if (typeof raw !== "object" || raw === null || (raw as { schemaVersion?: unknown }).schemaVersion !== 1) return {};
  const details = (raw as { details?: unknown }).details;
  if (typeof details !== "object" || details === null || Array.isArray(details)) return {};
  const out: Record<string, DetailsSource> = {};
  for (const lang of CJK_LANGUAGES) {
    const entry = (details as Record<string, unknown>)[lang];
    if (typeof entry !== "object" || entry === null) continue;
    const { path, sha256 } = entry as { path?: unknown; sha256?: unknown };
    if (typeof path !== "string" || !PATH.test(path) || path.includes("..") || typeof sha256 !== "string" || !SHA256.test(sha256)) continue;
    const url = new URL(path, indexUrl);
    if (url.origin !== new URL(indexUrl).origin) continue;
    out[lang] = { path, sha256, url: url.href };
  }
  return out;
}

/** The kept index's details files ({} when none is kept). */
export async function readCjkDetails(storage: Pick<KeyValueStorage, "get">): Promise<Record<string, DetailsSource>> {
  const stored = (await storage.get(CJK_INDEX_KEY))[CJK_INDEX_KEY] as Stored | undefined;
  return parseCjkIndex(stored?.raw);
}

/** The settings with the index's languages added to their own, while they name an English file. */
export function withCjkDetails(settings: Settings, cjk: Readonly<Record<string, DetailsSource>>): Settings {
  if (!settings.details || Object.keys(cjk).length === 0) return settings;
  return { ...settings, localDetails: { ...settings.localDetails, ...cjk } };
}

/** The settings in effect (the host's settings core) with the index's languages added. */
export async function readEffectiveSettings(storage: KeyValueStorage): Promise<Settings> {
  const [{ settings }, cjk] = await Promise.all([createSettingsCore(SETTINGS_SCHEMA, storage).read(), readCjkDetails(storage).catch(() => ({}))]);
  return withCjkDetails(settings, cjk);
}

/** Fetch the index when it is due, and keep it when it can be read. Never throws. */
export async function refreshCjkIndex(deps: { fetch: typeof fetch; storage: KeyValueStorage; now: () => number; force?: boolean }): Promise<void> {
  try {
    const stored = ((await deps.storage.get(CJK_INDEX_KEY))[CJK_INDEX_KEY] ?? {}) as Stored;
    const now = deps.now();
    if (!deps.force) {
      if (typeof stored.fetchedAt === "number" && now - stored.fetchedAt < CJK_REFRESH_MS) return;
      if (typeof stored.triedAt === "number" && now - stored.triedAt < CJK_RETRY_MS) return;
    }
    let raw: unknown = null;
    try {
      const response = await deps.fetch(CJK_INDEX_URL, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-cache" });
      if (response.ok) raw = await response.json();
    } catch {
      raw = null;
    }
    if (raw !== null && Object.keys(parseCjkIndex(raw)).length > 0) await deps.storage.set({ [CJK_INDEX_KEY]: { raw, fetchedAt: now, triedAt: now } });
    else await deps.storage.set({ [CJK_INDEX_KEY]: { ...stored, triedAt: now } });
  } catch {
    // Storage unavailable: tried again with the next refresh.
  }
}
