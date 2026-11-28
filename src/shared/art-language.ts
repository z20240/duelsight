// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): which language the card pictures are in. It
// follows the popup's card language (shared/card-language.ts) as it is in effect (on Automatic,
// the browser's): Simplified Chinese ("zh") and Japanese ("ja") put a community picture host in
// front of the settings file's sources, asked by passcode ({printedId}); every other language
// keeps upstream's pictures ("en"). A card the host does not have, or a card with no passcode (a
// token), shows the settings file's English picture instead (images/chain.ts).
//
// The host is cdn.233.momobako.com, the picture CDN of the ygocdb / MyCard (YGOPro) community.
// Its pictures are community-made card renders, not Konami's scans, and are not covered by this
// project's license: for personal use, not for a store listing.
//
// A 404 from these sources means "no picture of this card", not "the host is down": it moves on
// to the next source without counting against the host (images/chain.ts, compute/prefetch.ts), so
// a run of new cards does not turn the language off for the session.

import { detailsLanguage } from "../details/language.js";
import type { DetailsSource, ImageSource, Settings } from "../settings/schema.js";
import { AUTOMATIC } from "./card-language.js";

export type ArtLanguage = "en" | "zh" | "ja";

/** Stands for a details file in `artLanguageFor`: only whether a language has one is looked at. */
const ANY_FILE: DetailsSource = { path: "", sha256: "" };

/** The picture source of each language other than English. */
export const ART_SOURCES: Readonly<Record<Exclude<ArtLanguage, "en">, ImageSource>> = {
  zh: { id: "art-zh", template: "https://cdn.233.momobako.com/ygopro/pics/{printedId}.jpg" },
  ja: { id: "art-ja", template: "https://cdn.233.momobako.com/ygoimg/jp/{printedId}.webp" },
};

/** The same host's picture of the original card, for an alternate artwork it has no picture of
 *  (data/art-originals.json): the original's art in the language before the English picture. */
export const ART_ORIGINAL_SOURCES: Readonly<Record<Exclude<ArtLanguage, "en">, ImageSource>> = {
  zh: { id: "art-zh-original", template: "https://cdn.233.momobako.com/ygopro/pics/{originalId}.jpg" },
  ja: { id: "art-ja-original", template: "https://cdn.233.momobako.com/ygoimg/jp/{originalId}.webp" },
};

const OWN = [...Object.values(ART_SOURCES), ...Object.values(ART_ORIGINAL_SOURCES)];

/** Whether a source is one of this fork's language sources (a 404 from it is a missing card). */
export function isArtLanguageSource(source: Pick<ImageSource, "id" | "template">): boolean {
  return OWN.some((s) => s.id === source.id && s.template === source.template);
}

/** The pictures' language for the card language in effect: the popup's choice, or on Automatic
 *  the browser's languages (details/language.ts). Chinese and Japanese pictures do not wait for the
 *  details files: they count as offered even when the index could not be read. */
export function artLanguageFor(settings: Pick<Settings, "localDetails">, languages: readonly string[], choice: string = AUTOMATIC): ArtLanguage {
  const offered = { ...settings.localDetails, zh: ANY_FILE, ja: ANY_FILE };
  const lang = detailsLanguage({ localDetails: offered }, languages, choice);
  return lang === "zh" || lang === "ja" ? lang : "en";
}

/** The settings with the language's sources first (the card's own picture, then its original
 *  card's) and the settings' own sources after them, in order. English, and names only (pictures turned off by the maintainer), leave them as they are. */
export function withArtLanguage<S extends Pick<Settings, "namesOnly" | "primary" | "fallbacks">>(settings: S, lang: ArtLanguage): S {
  if (lang === "en" || settings.namesOnly) return settings;
  const own = [...(settings.primary ? [settings.primary] : []), ...settings.fallbacks].filter((s) => !isArtLanguageSource(s));
  return { ...settings, primary: ART_SOURCES[lang], fallbacks: [ART_ORIGINAL_SOURCES[lang], ...own] };
}
