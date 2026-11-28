// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): the card details files in Simplified Chinese
// ("zh") and Japanese ("ja"), in the same shape as upstream's localized files
// (scripts/localized-details.mjs, src/details/details.ts): DuelSight's English rows (same cards,
// frames and stats) with, for each card the source has, its name (`names`), its text, and its
// type line and attribute worded with the terms below; English where the source lacks the card.
//
// Sources (read by scripts/cjk-publish.mjs, which a scheduled GitHub Actions workflow runs and
// publishes to GitHub Pages; the extension reads the index it writes, src/shared/cjk-details.ts):
//   zh  ygocdb (https://ygocdb.com/api/v0/cards.zip): `cn_name`, `text.desc`, `text.pdesc`
//   ja  MyCard ygopro-database (locales/ja-JP/cards.cdb, the `texts` table): `name`, `desc`
// A card's own passcode is looked up first, then its original card's for an alternate artwork
// (scripts/art-originals.mjs), then the passcode ygocdb gives the card's English name
// (`nameAliases`).
//
// Card names and texts are Konami's (the Chinese texts are the ygocdb community's translations):
// the files are never written inside this repository (cjk-publish.mjs refuses), committed or put
// in the extension's package.

import { createHash } from "node:crypto";

/** The panel accepts at most this much text (src/details/details.ts MAX_TEXT). */
export const MAX_TEXT = 4000;

const zhRaces = {
  Warrior: "战士", Machine: "机械", Fiend: "恶魔", Dragon: "龙", Spellcaster: "魔法师", Fairy: "天使", Beast: "兽",
  "Winged Beast": "鸟兽", Cyberse: "电子界", Aqua: "水", Zombie: "不死", Insect: "昆虫", Rock: "岩石", "Beast-Warrior": "兽战士",
  Plant: "植物", Psychic: "念动力", Reptile: "爬虫类", Pyro: "炎", Thunder: "雷", Dinosaur: "恐龙", Fish: "鱼", "Sea Serpent": "海龙",
  Wyrm: "幻龙", Illusion: "幻想魔", "Divine-Beast": "幻神兽", "Creator God": "创造神",
};
const jaRaces = {
  Warrior: "戦士", Machine: "機械", Fiend: "悪魔", Dragon: "ドラゴン", Spellcaster: "魔法使い", Fairy: "天使", Beast: "獣",
  "Winged Beast": "鳥獣", Cyberse: "サイバース", Aqua: "水", Zombie: "アンデット", Insect: "昆虫", Rock: "岩石", "Beast-Warrior": "獣戦士",
  Plant: "植物", Psychic: "サイキック", Reptile: "爬虫類", Pyro: "炎", Thunder: "雷", Dinosaur: "恐竜", Fish: "魚", "Sea Serpent": "海竜",
  Wyrm: "幻竜", Illusion: "幻想魔", "Divine-Beast": "幻神獣", "Creator God": "創造神",
};
const suffixed = (races, suffix) => Object.fromEntries(Object.entries(races).map(([k, v]) => [k, `${v}${suffix}`]));

/** Each language's words: the type line's parts, spell and trap types, attributes, the stats
 *  line's labels, the Pendulum headings, and the credit the file carries. */
export const CJK_TERMS = {
  zh: {
    separator: "／",
    monsterParts: {
      ...suffixed(zhRaces, "族"),
      Normal: "通常", Effect: "效果", Tuner: "调整", Fusion: "融合", Ritual: "仪式", Synchro: "同调", Xyz: "超量", Link: "连接",
      Pendulum: "灵摆", Flip: "反转", Gemini: "二重", Spirit: "灵魂", Union: "同盟", Toon: "卡通",
    },
    spellTrap: {
      "Normal Spell": "通常魔法", "Quick-Play Spell": "速攻魔法", "Continuous Spell": "永续魔法", "Field Spell": "场地魔法",
      "Equip Spell": "装备魔法", "Ritual Spell": "仪式魔法", "Normal Trap": "通常陷阱", "Continuous Trap": "永续陷阱", "Counter Trap": "反击陷阱",
    },
    attributes: { DARK: "暗", LIGHT: "光", EARTH: "地", WATER: "水", FIRE: "炎", WIND: "风", DIVINE: "神" },
    labels: { level: "等级", rank: "阶级", link: "LINK", scale: "灵摆刻度", atk: "ATK", def: "DEF" },
    headings: { pendulum: "灵摆效果", monster: "怪兽效果" },
    attribution:
      "Simplified Chinese card names and texts: ygocdb (https://ygocdb.com), the YGOPro community's card database (its translations). Type lines and attributes worded with the terms printed on Simplified Chinese cards. Yu-Gi-Oh! card names and texts belong to Konami.",
  },
  ja: {
    separator: "／",
    monsterParts: {
      ...suffixed(jaRaces, "族"),
      Normal: "通常", Effect: "効果", Tuner: "チューナー", Fusion: "融合", Ritual: "儀式", Synchro: "シンクロ", Xyz: "エクシーズ", Link: "リンク",
      Pendulum: "ペンデュラム", Flip: "リバース", Gemini: "デュアル", Spirit: "スピリット", Union: "ユニオン", Toon: "トゥーン",
    },
    spellTrap: {
      "Normal Spell": "通常魔法", "Quick-Play Spell": "速攻魔法", "Continuous Spell": "永続魔法", "Field Spell": "フィールド魔法",
      "Equip Spell": "装備魔法", "Ritual Spell": "儀式魔法", "Normal Trap": "通常罠", "Continuous Trap": "永続罠", "Counter Trap": "カウンター罠",
    },
    attributes: { DARK: "闇", LIGHT: "光", EARTH: "地", WATER: "水", FIRE: "炎", WIND: "風", DIVINE: "神" },
    labels: { level: "レベル", rank: "ランク", link: "リンク", scale: "Pスケール", atk: "ATK", def: "DEF" },
    headings: { pendulum: "ペンデュラム効果", monster: "モンスター効果" },
    attribution:
      "Japanese card names and texts: MyCard ygopro-database (https://github.com/mycard/ygopro-database), locales/ja-JP. Type lines and attributes worded with the terms printed on Japanese cards. Yu-Gi-Oh! card names and texts belong to Konami.",
  },
};

/** A text as the panel shows it: "\n" line breaks, no blank runs, trimmed; null when empty. */
export function cleanText(value) {
  if (typeof value !== "string") return null;
  const s = value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return s.length > 0 ? s : null;
}

/** One card's type line in the language's words, or null when a part is not in the table. */
export function localType(row, terms) {
  const [frame, , type] = row;
  if (typeof type !== "string") return null;
  if (frame === "spell" || frame === "trap") return terms.spellTrap[type] ?? null;
  const parts = type.split(" / ").map((p) => terms.monsterParts[p]);
  return parts.every((p) => typeof p === "string") ? parts.join(terms.separator) : null;
}

/** ygocdb's cards.json as { passcode: { name, text, pendulum } }. */
export function ygocdbEntries(json) {
  const out = new Map();
  for (const entry of Object.values(json ?? {})) {
    if (!entry || typeof entry !== "object" || !Number.isInteger(entry.id)) continue;
    const id = String(entry.id);
    if (out.has(id)) continue;
    const name = typeof entry.cn_name === "string" && entry.cn_name.trim() ? entry.cn_name.trim() : typeof entry.sc_name === "string" && entry.sc_name.trim() ? entry.sc_name.trim() : null;
    out.set(id, { name, text: cleanText(entry.text?.desc), pendulum: cleanText(entry.text?.pdesc) });
  }
  return out;
}

/** MyCard's ja-JP `texts` rows ({ id, name, desc }) as { passcode: { name, text, pendulum } }.
 *  Its Pendulum cards put the scale line, the Pendulum effect and 【モンスター効果】 (or
 *  【フレーバーテキスト】) in one text: they are split here. */
export function jaEntries(rows) {
  const out = new Map();
  for (const row of rows) {
    if (!row || !Number.isInteger(Number(row.id))) continue;
    const id = String(Number(row.id));
    if (out.has(id)) continue;
    let desc = cleanText(row.desc);
    let pendulum = null;
    if (desc && /^【[ＰP]スケール/.test(desc)) {
      const body = desc.replace(/^【[ＰP]スケール[^\n]*\n?/, "");
      const split = body.split(/\n?【(?:モンスター効果|フレーバーテキスト)】\n?/);
      if (split.length >= 2) {
        pendulum = cleanText(split[0]);
        desc = cleanText(split.slice(1).join("\n"));
      } else {
        desc = cleanText(body);
      }
    }
    out.set(id, { name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : null, text: desc, pendulum });
  }
  return out;
}

/** { card id: passcode } for each catalog card whose English name ygocdb knows: the last way to
 *  find a card whose own and original passcodes the source does not have. */
export function nameAliases(catalog, ygocdbJson) {
  const byName = new Map();
  for (const entry of Object.values(ygocdbJson ?? {})) {
    if (entry && typeof entry.en_name === "string" && Number.isInteger(entry.id) && !byName.has(entry.en_name)) byName.set(entry.en_name, String(entry.id));
  }
  const out = {};
  for (const card of Array.isArray(catalog?.cards) ? catalog.cards : []) {
    const id = card && typeof card.name === "string" ? byName.get(card.name) : undefined;
    if (id && id !== card.id) out[card.id] = id;
  }
  return out;
}

/** The card's text in the language, under the English file's Pendulum headings; null if none. */
function localText(entry, englishText, terms) {
  if (!entry?.text) return null;
  if (typeof englishText === "string" && /\[ Pendulum Effect \]/.test(englishText)) {
    if (!entry.pendulum) return null;
    return `[ ${terms.headings.pendulum} ]\n${entry.pendulum}\n\n[ ${terms.headings.monster} ]\n${entry.text}`;
  }
  return entry.text;
}

/** Build one language's file from the English file's rows and the source's entries. */
export function buildCjkDetails({ lang, english, entries, originals = {}, aliases = {} }) {
  const terms = CJK_TERMS[lang];
  if (!terms) throw new Error(`no terms for language ${lang}`);
  const rows = english?.cards;
  if (!rows || typeof rows !== "object") throw new Error("the English details file has no cards");
  const cards = {};
  const names = {};
  const report = { cards: 0, text: { local: 0, english: 0 }, name: { local: 0, none: 0 }, type: { local: 0, english: 0 } };
  for (const [id, row] of Object.entries(rows)) {
    if (!Array.isArray(row)) continue;
    report.cards += 1;
    const entry =
      entries.get(id) ??
      (Object.hasOwn(originals, id) ? entries.get(originals[id]) : undefined) ??
      (Object.hasOwn(aliases, id) ? entries.get(aliases[id]) : undefined) ??
      null;
    const out = [...row];
    const text = localText(entry, row[1], terms);
    if (text && text.length <= MAX_TEXT) {
      out[1] = text;
      report.text.local += 1;
    } else report.text.english += 1;
    const type = localType(row, terms);
    if (type) {
      out[2] = type;
      report.type.local += 1;
    } else report.type.english += 1;
    if (typeof row[3] === "string" && terms.attributes[row[3]]) out[3] = terms.attributes[row[3]];
    cards[id] = out;
    if (entry?.name && entry.name.length <= 120) {
      names[id] = entry.name;
      report.name.local += 1;
    } else report.name.none += 1;
  }
  return { file: { schemaVersion: 1, lang, attribution: terms.attribution, labels: terms.labels, names, cards }, report };
}

/** The file's bytes, SHA-256 and published name (`details-<lang>-<sha8>.json`). */
export function serialize(file) {
  const bytes = Buffer.from(JSON.stringify(file));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return { bytes, sha256, path: `details-${file.lang}-${sha256.slice(0, 8)}.json` };
}
