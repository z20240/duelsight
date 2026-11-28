// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork: the Chinese and Japanese details index (src/shared/cjk-details.ts), the
// card language menu that offers them, and the tooltip's loading of their files.
import { beforeEach, describe, expect, it } from "vitest";

import { initPopup } from "../src/popup/view.js";
import { detailsUrl, type Settings } from "../src/settings/schema.js";
import { IMAGE_HOSTS } from "../src/constants.js";
import { CJK_INDEX_KEY, CJK_INDEX_URL, CJK_REFRESH_MS, CJK_RETRY_MS, parseCjkIndex, refreshCjkIndex, withCjkDetails } from "../src/shared/cjk-details.js";
import { readEffectiveSettings } from "../src/shared/cjk-settings.js";
import { DetailsSync } from "../src/tooltip/details-sync.js";
import { memoryStorage } from "./helpers/memory-storage.js";

const SHA = (c: string) => c.repeat(64);
const INDEX = {
  schemaVersion: 1,
  updatedAt: "2026-11-29T00:00:00Z",
  details: {
    zh: { path: "details-zh-aaaaaaaa.json", sha256: SHA("a") },
    ja: { path: "details-ja-bbbbbbbb.json", sha256: SHA("b") },
  },
};
const BASE = "https://z20240.github.io/duelsight/cjk/";

describe("the index", () => {
  it("is on a host this build may request", () => {
    expect(IMAGE_HOSTS).toContain(new URL(CJK_INDEX_URL).hostname);
  });

  it("gives each language's file with its address beside the index", () => {
    expect(parseCjkIndex(INDEX)).toEqual({
      zh: { path: "details-zh-aaaaaaaa.json", sha256: SHA("a"), url: `${BASE}details-zh-aaaaaaaa.json` },
      ja: { path: "details-ja-bbbbbbbb.json", sha256: SHA("b"), url: `${BASE}details-ja-bbbbbbbb.json` },
    });
  });

  it("drops what it cannot trust: other hosts, paths, hashes, languages and versions", () => {
    const one = (entry: unknown, lang = "zh") => parseCjkIndex({ schemaVersion: 1, details: { [lang]: entry } });
    expect(one({ path: "https://evil.example/x.json", sha256: SHA("a") })).toEqual({});
    expect(one({ path: "../x.json", sha256: SHA("a") })).toEqual({});
    expect(one({ path: "sub/x.json", sha256: SHA("a") })).toEqual({});
    expect(one({ path: "x.txt", sha256: SHA("a") })).toEqual({});
    expect(one({ path: "x.json", sha256: "abc" })).toEqual({});
    expect(one({ path: "x.json", sha256: SHA("a") }, "fr")).toEqual({});
    expect(parseCjkIndex({ ...INDEX, schemaVersion: 2 })).toEqual({});
    for (const bad of [null, "x", [], { schemaVersion: 1 }, { schemaVersion: 1, details: [] }]) expect(parseCjkIndex(bad)).toEqual({});
  });
});

const settings = (over: Partial<Settings> = {}): Settings => ({
  schemaVersion: 1,
  updatedAt: "2026-11-17T00:00:00Z",
  namesOnly: false,
  primary: null,
  fallbacks: [],
  update: null,
  details: { path: "data/details-en.json", sha256: SHA("e") },
  localDetails: { fr: { path: "data/details-fr.json", sha256: SHA("f") } },
  ...over,
});

describe("the settings in effect", () => {
  it("add Chinese and Japanese to the settings file's own languages", () => {
    const merged = withCjkDetails(settings(), parseCjkIndex(INDEX));
    expect(Object.keys(merged.localDetails)).toEqual(["fr", "zh", "ja"]);
  });

  it("add none while the settings file names no English details file", () => {
    const s = settings({ details: null });
    expect(withCjkDetails(s, parseCjkIndex(INDEX))).toBe(s);
  });

  it("are read from storage: the settings core's, with the kept index", async () => {
    const local = memoryStorage({ [CJK_INDEX_KEY]: { raw: INDEX, fetchedAt: 1 } });
    const s = await readEffectiveSettings(local);
    expect(s.localDetails.zh?.url).toBe(`${BASE}details-zh-aaaaaaaa.json`);
    expect(s.localDetails.fr).toBeDefined();
    expect((await readEffectiveSettings(memoryStorage())).localDetails).not.toHaveProperty("zh");
  });

  it("load a Chinese file from its own address, not the settings file's host", () => {
    const merged = withCjkDetails(settings(), parseCjkIndex(INDEX));
    expect(detailsUrl(merged.localDetails.zh!, "https://cdn.duelsight.com/config.json")).toBe(`${BASE}details-zh-aaaaaaaa.json`);
    // The settings file's own entries are still resolved on its host only.
    expect(detailsUrl({ path: "https://evil.example/x.json", sha256: SHA("a") }, "https://cdn.duelsight.com/config.json")).toBeNull();
    const loaded: string[] = [];
    const sync = new DetailsSync(
      { setDetails: () => undefined, setDetailsOn: () => undefined, load: async (url) => (loaded.push(url), null), forget: () => undefined, languages: () => ["en"], settingsUrl: "https://cdn.duelsight.com/config.json" },
      true,
      "zh",
    );
    sync.sync(merged);
    expect(loaded).toEqual([`${BASE}details-zh-aaaaaaaa.json`]);
  });
});

describe("refreshing the index", () => {
  const answer = (body: unknown, ok = true) => (async () => new Response(JSON.stringify(body), { status: ok ? 200 : 500 })) as unknown as typeof fetch;
  const counting = (f: typeof fetch) => {
    const calls: string[] = [];
    const fn = (async (url: RequestInfo | URL, init?: RequestInit) => (calls.push(String(url)), f(url, init))) as typeof fetch;
    return Object.assign(fn, { calls });
  };

  it("keeps a good index, and fetches it again only after an hour", async () => {
    const storage = memoryStorage();
    const f = counting(answer(INDEX));
    await refreshCjkIndex({ fetch: f, storage, now: () => 1000 });
    expect(f.calls).toEqual([CJK_INDEX_URL]);
    expect((storage.data[CJK_INDEX_KEY] as { raw: unknown }).raw).toEqual(INDEX);
    await refreshCjkIndex({ fetch: f, storage, now: () => 1000 + CJK_REFRESH_MS - 1 });
    expect(f.calls).toHaveLength(1);
    await refreshCjkIndex({ fetch: f, storage, now: () => 1000 + CJK_REFRESH_MS });
    expect(f.calls).toHaveLength(2);
  });

  it("keeps the last good index when a fetch fails or reads badly, and waits before trying again", async () => {
    const storage = memoryStorage({ [CJK_INDEX_KEY]: { raw: INDEX, fetchedAt: 0 } });
    const bad = counting(answer({ schemaVersion: 1, details: {} }));
    await refreshCjkIndex({ fetch: bad, storage, now: () => CJK_REFRESH_MS + 1 });
    expect((storage.data[CJK_INDEX_KEY] as { raw: unknown }).raw).toEqual(INDEX);
    await refreshCjkIndex({ fetch: bad, storage, now: () => CJK_REFRESH_MS + 2 });
    expect(bad.calls).toHaveLength(1);
    const down = counting(answer("", false));
    await refreshCjkIndex({ fetch: down, storage, now: () => CJK_REFRESH_MS + 1 + CJK_RETRY_MS });
    expect(down.calls).toHaveLength(1);
    expect((storage.data[CJK_INDEX_KEY] as { raw: unknown }).raw).toEqual(INDEX);
    const thrown = counting((async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch);
    await expect(refreshCjkIndex({ fetch: thrown, storage, now: () => 10 * CJK_REFRESH_MS, force: true })).resolves.toBeUndefined();
  });
});

describe("the popup's card language menu", () => {
  beforeEach(() => {
    document.body.innerHTML = `<main class="panel"><span id="name"></span><button id="enabled" role="switch" aria-checked="false" aria-busy="true" disabled></button>
<button id="details" role="switch" aria-checked="false" aria-busy="true" disabled></button>
<button id="keep-card" role="switch" aria-checked="false" aria-busy="true" disabled></button>
<div class="picker"><select id="card-language" aria-busy="true" disabled></select></div>
<input id="card-size" type="range" disabled><output id="card-size-value"></output>
<p id="update" hidden><a id="update-link"></a><button id="update-dismiss"></button></p>
<a id="project"></a><a id="runtime"></a></main>`;
  });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const entries = () => [...(document.getElementById("card-language") as HTMLSelectElement).options].map((o) => [o.value, o.textContent]);

  it("offers 简体中文 and 日本語 once the index is kept, and Automatic picks Chinese for a Chinese browser", async () => {
    const local = memoryStorage();
    const listeners: Array<(c: Record<string, unknown>, a: string) => void> = [];
    initPopup({ doc: document, local, onChanged: { addListener: (l) => void listeners.push(l) }, version: "0.1.0", languages: () => ["zh-TW", "en"] });
    await settle();
    await settle();
    expect(entries().map(([v]) => v)).not.toContain("zh");
    expect(entries()[0]).toEqual(["auto", "Automatic (English)"]);
    await local.set({ [CJK_INDEX_KEY]: { raw: INDEX, fetchedAt: 1 } });
    listeners.forEach((l) => l({ [CJK_INDEX_KEY]: { newValue: {} } }, "local"));
    await settle();
    await settle();
    expect(entries()[0]).toEqual(["auto", "Automatic (简体中文)"]);
    expect(entries()).toContainEqual(["zh", "简体中文"]);
    expect(entries()).toContainEqual(["ja", "日本語"]);
  });
});
