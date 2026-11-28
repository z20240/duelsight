// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork: the Simplified Chinese / Japanese picture sources the card language puts in
// front of the settings file's own (src/shared/art-language.ts).
import { describe, expect, it } from "vitest";

import { SOURCE_FAILURE_LIMIT } from "../src/constants.js";
import { resolveCardImage, SourceHealth, ImageLoadError, loadImage } from "../src/images/chain.js";
import { createPrefetcher, type PrefetchDeps } from "../src/compute/prefetch.js";
import type { Settings } from "../src/settings/schema.js";
import { validateSettings } from "../src/settings/schema.js";
import { expandTemplate } from "../src/settings/templates.js";
import { ART_ORIGINAL_SOURCES, ART_SOURCES, artLanguageFor, withArtLanguage } from "../src/shared/art-language.js";
import { IMAGE_HOSTS } from "../src/constants.js";
import { memoryStorage } from "./helpers/memory-storage.js";

const CDN = "https://cdn.duelsight.com";
const settings = (over: Partial<Settings> = {}): Settings => ({
  schemaVersion: 1,
  updatedAt: "2026-11-17T00:00:00Z",
  namesOnly: false,
  primary: { id: "tooltip", template: `${CDN}/art/tooltip/{cardId}.webp` },
  fallbacks: [{ id: "cdn", template: `${CDN}/art/{art}` }],
  update: null,
  details: null,
  localDetails: {},
  ...over,
});

const BLUE_EYES = { id: "89631139", art: "89631139.jpg" };

describe("the pictures' language", () => {
  const offered = { localDetails: {} };
  it("is the card language when it is Chinese or Japanese, else English", () => {
    expect(artLanguageFor(offered, ["en-US"], "zh")).toBe("zh");
    expect(artLanguageFor(offered, ["en-US"], "ja")).toBe("ja");
    expect(artLanguageFor(offered, ["zh-TW"], "en")).toBe("en");
    expect(artLanguageFor({ localDetails: { fr: { path: "x.json", sha256: "0".repeat(64) } } }, ["en-US"], "fr")).toBe("en");
  });

  it("on Automatic follows the browser, even before the details index is read", () => {
    expect(artLanguageFor(offered, ["zh-TW", "en"])).toBe("zh");
    expect(artLanguageFor(offered, ["ja-JP"], "auto")).toBe("ja");
    expect(artLanguageFor(offered, ["en-US", "zh-TW"])).toBe("en");
    expect(artLanguageFor(offered, ["ko", "fr"])).toBe("en");
  });
});

describe("the picture sources", () => {
  it("ask the community picture host by passcode", () => {
    expect(expandTemplate(ART_SOURCES.zh.template, BLUE_EYES)).toBe("https://cdn.233.momobako.com/ygopro/pics/89631139.jpg");
    expect(expandTemplate(ART_SOURCES.ja.template, BLUE_EYES)).toBe("https://cdn.233.momobako.com/ygoimg/jp/89631139.webp");
    // A card with no passcode (a token) cannot use them: the next source is tried.
    expect(expandTemplate(ART_SOURCES.zh.template, { id: "token_1", art: "token_1.jpg" })).toBeNull();
  });

  it("are on a host this build may request, so a settings file naming them is kept", () => {
    expect(IMAGE_HOSTS).toContain("cdn.233.momobako.com");
    const raw = { schemaVersion: 1, updatedAt: "2026-11-17T00:00:00Z", namesOnly: false, primary: ART_SOURCES.zh, fallbacks: [ART_SOURCES.ja] };
    const v = validateSettings(raw);
    expect(v.settings?.primary).toEqual(ART_SOURCES.zh);
    expect(v.settings?.fallbacks).toEqual([ART_SOURCES.ja]);
  });
});

describe("withArtLanguage", () => {
  it("leaves the settings as they are in English", () => {
    const s = settings();
    expect(withArtLanguage(s, "en")).toBe(s);
  });

  it("puts the language's source first and keeps the settings' own sources after it, in order", () => {
    const s = settings();
    const zh = withArtLanguage(s, "zh");
    expect(zh.primary).toEqual(ART_SOURCES.zh);
    expect(zh.fallbacks).toEqual([ART_ORIGINAL_SOURCES.zh, s.primary, ...s.fallbacks]);
    const ja = withArtLanguage(s, "ja");
    expect(ja.primary).toEqual(ART_SOURCES.ja);
    expect(ja.fallbacks).toEqual([ART_ORIGINAL_SOURCES.ja, s.primary, ...s.fallbacks]);
    // The settings object itself is not changed.
    expect(s.primary?.id).toBe("tooltip");
  });

  it("works with no primary in the settings file", () => {
    const s = settings({ primary: null });
    expect(withArtLanguage(s, "zh").fallbacks).toEqual([ART_ORIGINAL_SOURCES.zh, ...s.fallbacks]);
  });

  it("keeps names only: the maintainer turned pictures off", () => {
    const s = settings({ namesOnly: true });
    expect(withArtLanguage(s, "zh")).toBe(s);
  });
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = () => new Response(PNG, { status: 200 });
const load = (table: Record<string, () => Response>) => {
  const calls: string[] = [];
  const fn = (url: string) => {
    calls.push(url);
    const f = async () => {
      const answer = table[url];
      if (!answer) throw new TypeError("Failed to fetch");
      return answer();
    };
    return loadImage(url, { fetch: f as unknown as typeof fetch, decode: async () => undefined });
  };
  return Object.assign(fn, { calls });
};

describe("a card the community host does not have", () => {
  const zhUrl = (id: string) => `https://cdn.233.momobako.com/ygopro/pics/${id}.jpg`;
  const enUrl = (id: string) => `${CDN}/art/tooltip/${id}.webp`;

  it("shows the English picture instead", async () => {
    const l = load({ [zhUrl("1")]: () => new Response("", { status: 404 }), [enUrl("1")]: png });
    const r = await resolveCardImage({ id: "1", art: "1.jpg" }, withArtLanguage(settings(), "zh"), new SourceHealth(), l);
    expect(r.kind).toBe("image");
    expect(r.kind === "image" && r.sourceId).toBe("tooltip");
    expect(l.calls).toEqual([zhUrl("1"), enUrl("1")]);
  });

  it("does not count against the host: many new cards in a row still try Chinese first", async () => {
    const health = new SourceHealth();
    const s = withArtLanguage(settings(), "zh");
    const table: Record<string, () => Response> = { [zhUrl("99")]: png };
    for (let i = 1; i <= SOURCE_FAILURE_LIMIT + 2; i++) {
      table[zhUrl(String(i))] = () => new Response("", { status: 404 });
      table[enUrl(String(i))] = png;
    }
    for (let i = 1; i <= SOURCE_FAILURE_LIMIT + 2; i++) await resolveCardImage({ id: String(i), art: null }, s, health, load(table));
    expect(health.skipped(ART_SOURCES.zh)).toBe(false);
    const r = await resolveCardImage({ id: "99", art: null }, s, health, load(table));
    expect(r.kind === "image" && r.sourceId).toBe(ART_SOURCES.zh.id);
  });

  it("but a host that is down (network errors) is still skipped after the usual limit", async () => {
    const health = new SourceHealth();
    const s = withArtLanguage(settings(), "zh");
    for (let i = 1; i <= SOURCE_FAILURE_LIMIT; i++) await resolveCardImage({ id: String(i), art: null }, s, health, load({ [enUrl(String(i))]: png }));
    expect(health.skipped(ART_SOURCES.zh)).toBe(true);
  });

  it("a 404 from the settings file's own host still counts, as before", async () => {
    const health = new SourceHealth();
    const s = settings({ fallbacks: [] });
    for (let i = 1; i <= SOURCE_FAILURE_LIMIT; i++) await resolveCardImage({ id: String(i), art: null }, s, health, load({ [enUrl(String(i))]: () => new Response("", { status: 404 }) }));
    expect(health.skipped(s.primary!)).toBe(true);
  });

  it("says so in the error: HTTP 404 carries its status", async () => {
    const error = await loadImage("https://h/a", { fetch: (async () => new Response("", { status: 404 })) as unknown as typeof fetch, decode: async () => undefined }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ImageLoadError);
    expect((error as ImageLoadError).status).toBe(404);
  });
});

describe("pictures fetched ahead", () => {
  it("a 404 from the community host does not stop fetching ahead from it", async () => {
    const fetched: string[] = [];
    const s = withArtLanguage(settings(), "zh");
    const deps: PrefetchDeps = {
      settings: async () => s,
      card: async (id) => ({ id, art: null }),
      fetch: async (url) => {
        fetched.push(url);
        return new Response("", { status: url.endsWith("/99.jpg") ? 200 : 404 });
      },
    };
    const p = createPrefetcher(deps);
    const analysis = (ids: string[]) =>
      ({ hover: { cards: ids.map((cardId) => ({ cardId })) }, tracks: { shown: false, cards: [] } }) as never;
    for (let i = 1; i <= SOURCE_FAILURE_LIMIT + 1; i++) {
      p.onAnalysis(analysis([String(i)]));
      for (let k = 0; k < 20; k++) await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
    }
    p.onAnalysis(analysis(["99"]));
    await new Promise((r) => setTimeout(r, 0));
    for (let k = 0; k < 20; k++) await Promise.resolve();
    expect(fetched.at(-1)).toBe("https://cdn.233.momobako.com/ygopro/pics/99.jpg");
  });
});

describe("an alternate artwork the community host does not have", () => {
  it("the catalog gives each alternate artwork its original card (following the chain)", async () => {
    // @ts-expect-error plain JavaScript build scripts
    const { artOriginals } = (await import("../scripts/art-originals.mjs")) as { artOriginals: (c: unknown) => Record<string, string> };
    const catalog = {
      cards: [
        { id: "46986420", printingOf: null },
        { id: "36996508", printingOf: "46986420" },
        { id: "111", printingOf: "36996508" },
        { id: "222", printingOf: null },
        { id: "loop1", printingOf: "loop2" },
        { id: "loop2", printingOf: "loop1" },
      ],
    };
    const map = artOriginals(catalog);
    expect(map["36996508"]).toBe("46986420");
    expect(map["111"]).toBe("46986420");
    expect(map).not.toHaveProperty("222");
    expect(map).not.toHaveProperty("46986420");
    // A loop in the data never hangs the build.
    expect(typeof map["loop1"]).toBe("string");
  });

  it("{originalId} is the original card's passcode, and unavailable for an original card", () => {
    const t = "https://h/{originalId}.jpg";
    expect(expandTemplate(t, { id: "36996508", art: null, original: "46986420" })).toBe("https://h/46986420.jpg");
    expect(expandTemplate(t, { id: "46986420", art: null })).toBeNull();
    expect(expandTemplate(t, { id: "46986420", art: null, original: "46986420" })).toBeNull();
    expect(expandTemplate(t, { id: "1", art: null, original: "token_1" })).toBeNull();
  });

  it("the language's picture of the original card is shown before the English one", async () => {
    const own = "https://cdn.233.momobako.com/ygopro/pics/36996508.jpg";
    const original = "https://cdn.233.momobako.com/ygopro/pics/46986420.jpg";
    const l = load({ [own]: () => new Response("", { status: 404 }), [original]: png });
    const health = new SourceHealth();
    const s = withArtLanguage(settings(), "zh");
    const r = await resolveCardImage({ id: "36996508", art: null, original: "46986420" }, s, health, l);
    expect(r.kind === "image" && r.url).toBe(original);
    expect(l.calls).toEqual([own, original]);
    expect(s.fallbacks.slice(-2)).toEqual([settings().primary, ...settings().fallbacks]);
    expect(Object.values(ART_SOURCES).some((x) => x.id === r.attempts[0]!.sourceId)).toBe(true);
    // Neither 404 counted against the host.
    for (const src of [s.primary!, ...s.fallbacks]) expect(health.skipped(src)).toBe(false);
  });
});
