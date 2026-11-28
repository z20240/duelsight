// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork: the Simplified Chinese and Japanese card details files
// (scripts/cjk-details.mjs, scripts/cjk-publish.mjs).
import { deflateRawSync } from "node:zlib";

import { describe, expect, it } from "vitest";

// @ts-expect-error plain JavaScript build scripts
import * as cjkModule from "../scripts/cjk-details.mjs";
// @ts-expect-error plain JavaScript build scripts
import * as publishModule from "../scripts/cjk-publish.mjs";
import { parseDetailsFile } from "../src/details/details.js";

type Row = unknown[];
type Entries = Map<string, { name: string | null; text: string | null; pendulum: string | null }>;
const cjk = cjkModule as {
  buildCjkDetails(args: { lang: string; english: { cards: Record<string, Row> }; entries: Entries; originals?: Record<string, string>; aliases?: Record<string, string> }): {
    file: { lang: string; names: Record<string, string>; cards: Record<string, Row>; labels: Record<string, string>; attribution: string };
    report: { cards: number; text: { local: number; english: number } };
  };
  ygocdbEntries(json: unknown): Entries;
  jaEntries(rows: Array<{ id: number; name: string; desc: string }>): Entries;
  nameAliases(catalog: unknown, ygocdb: unknown): Record<string, string>;
  serialize(file: unknown): { bytes: Buffer; sha256: string; path: string };
  cleanText(v: unknown): string | null;
  MAX_TEXT: number;
};
const { readZipEntry } = publishModule as { readZipEntry(buf: Buffer, name: string): Buffer | null };

const ENGLISH = {
  cards: {
    "89631139": ["normal", "This legendary dragon...", "Dragon / Normal", "LIGHT", 8, 3000, 2500],
    "14558127": ["effect", "When a card or effect...", "Zombie / Tuner / Effect", "FIRE", 3, 0, 1800],
    "41546": ["effect_pendulum", "[ Pendulum Effect ] \nDuring your Main Phase...\n\n[ Monster Effect ] \nYou can target...", "Fiend / Pendulum / Effect", "DARK", 8, 1800, 2600, 6],
    "55144522": ["spell", "Draw 2 cards.", "Normal Spell"],
    "44095762": ["trap", "When an opponent's monster declares an attack...", "Normal Trap"],
    "36996508": ["normal", "The ultimate wizard.", "Spellcaster / Normal", "DARK", 7, 2500, 2100],
    "1": ["effect", "A card no source has.", "Warrior / Effect", "EARTH", 4, 1000, 1000],
    "2": ["effect", "A strange type part.", "Warrior / Monster", "EARTH", 4, 1000, 1000],
  } as Record<string, Row>,
};

const YGOCDB = {
  "4007": { cid: 4007, id: 89631139, cn_name: "青眼白龙", sc_name: "青眼白龙", en_name: "Blue-Eyes White Dragon", text: { types: "", pdesc: "", desc: "以高攻击力著称的传说之龙。\r\n任何对手都能粉碎。" } },
  "12950": { cid: 12950, id: 14558127, cn_name: "灰流丽", en_name: "Ash Blossom & Joyous Spring", text: { pdesc: "", desc: "这个卡名的效果1回合只能使用1次。" } },
  "12409": { cid: 12409, id: 41546, cn_name: "DD 魔导贤者 托马斯", en_name: "D/D Savant Thomas", text: { pdesc: "灵摆效果文", desc: "怪兽效果文" } },
  "5000": { cid: 5000, id: 55144522, cn_name: "强欲之壶", en_name: "Pot of Greed", text: { pdesc: "", desc: "①：自己抽2张。" } },
  "4041": { cid: 4041, id: 46986414, cn_name: "黑魔术师", en_name: "Dark Magician", text: { pdesc: "", desc: "作为魔法师，攻击力·守备力都是最高级别。" } },
  broken: { cid: 1 },
};

describe("the sources", () => {
  it("reads ygocdb by passcode, with \\r\\n as new lines", () => {
    const e = cjk.ygocdbEntries(YGOCDB);
    expect(e.get("89631139")).toEqual({ name: "青眼白龙", text: "以高攻击力著称的传说之龙。\n任何对手都能粉碎。", pendulum: null });
    expect(e.get("41546")).toEqual({ name: "DD 魔导贤者 托马斯", text: "怪兽效果文", pendulum: "灵摆效果文" });
    expect(e.size).toBe(5);
  });

  it("splits MyCard's Japanese Pendulum text into its two effects, without the scale line", () => {
    const e = cjk.jaEntries([
      { id: 41546, name: "ＤＤ魔導賢者トーマス", desc: "【Ｐスケール：青６／赤６】\r\nＰ効果。\r\n【モンスター効果】\r\nモンスター効果。" },
      { id: 7868571, name: "メタルフォーゼ・シルバード", desc: "【Ｐスケール：青１／赤１】\r\nＰ効果。\r\n【フレーバーテキスト】\r\nフレーバー。" },
      { id: 89631139, name: "青眼の白龍", desc: "高い攻撃力を誇る伝説のドラゴン。" },
    ]);
    expect(e.get("41546")).toEqual({ name: "ＤＤ魔導賢者トーマス", text: "モンスター効果。", pendulum: "Ｐ効果。" });
    expect(e.get("7868571")).toEqual({ name: "メタルフォーゼ・シルバード", text: "フレーバー。", pendulum: "Ｐ効果。" });
    expect(e.get("89631139")?.pendulum).toBeNull();
  });

  it("reads one file of a zip archive (deflated or stored)", () => {
    const zip = (name: string, data: Buffer, method: 0 | 8): Buffer => {
      const body = method === 8 ? deflateRawSync(data) : data;
      const n = Buffer.from(name);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(method, 8);
      local.writeUInt32LE(body.length, 18);
      local.writeUInt32LE(data.length, 22);
      local.writeUInt16LE(n.length, 26);
      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(method, 10);
      central.writeUInt32LE(body.length, 20);
      central.writeUInt32LE(data.length, 24);
      central.writeUInt16LE(n.length, 28);
      central.writeUInt32LE(0, 42);
      const cdOffset = 30 + n.length + body.length;
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(1, 8);
      eocd.writeUInt16LE(1, 10);
      eocd.writeUInt32LE(46 + n.length, 12);
      eocd.writeUInt32LE(cdOffset, 16);
      return Buffer.concat([local, n, body, central, n, eocd]);
    };
    const data = Buffer.from(JSON.stringify(YGOCDB));
    expect(readZipEntry(zip("cards.json", data, 8), "cards.json")?.toString()).toBe(data.toString());
    expect(readZipEntry(zip("cards.json", data, 0), "cards.json")?.toString()).toBe(data.toString());
    expect(readZipEntry(zip("cards.json", data, 8), "other.json")).toBeNull();
    expect(() => readZipEntry(Buffer.from("not a zip at all, long enough to look"), "x")).toThrow(/not a zip/);
  });
});

describe("the Simplified Chinese file", () => {
  const { file, report } = cjk.buildCjkDetails({
    lang: "zh",
    english: ENGLISH,
    entries: cjk.ygocdbEntries(YGOCDB),
    originals: { "36996508": "46986420" },
    aliases: cjk.nameAliases({ cards: [{ id: "36996508", name: "Dark Magician" }] }, YGOCDB),
  });

  it("has the English file's cards, frames and stats, in Chinese words", () => {
    expect(Object.keys(file.cards)).toEqual(Object.keys(ENGLISH.cards));
    expect(file.cards["89631139"]).toEqual(["normal", "以高攻击力著称的传说之龙。\n任何对手都能粉碎。", "龙族／通常", "光", 8, 3000, 2500]);
    expect(file.cards["14558127"]!.slice(2, 4)).toEqual(["不死族／调整／效果", "炎"]);
    expect(file.cards["55144522"]).toEqual(["spell", "①：自己抽2张。", "通常魔法"]);
    expect(file.names["89631139"]).toBe("青眼白龙");
    expect(file.labels.level).toBe("等级");
  });

  it("puts a Pendulum card's two effects under the language's headings", () => {
    expect(file.cards["41546"]![1]).toBe("[ 灵摆效果 ]\n灵摆效果文\n\n[ 怪兽效果 ]\n怪兽效果文");
    expect(file.cards["41546"]!.slice(2)).toEqual(["恶魔族／灵摆／效果", "暗", 8, 1800, 2600, 6]);
  });

  it("finds an alternate artwork by its English name when neither passcode is there", () => {
    expect(file.names["36996508"]).toBe("黑魔术师");
    expect(file.cards["36996508"]![1]).toBe("作为魔法师，攻击力·守备力都是最高级别。");
  });

  it("keeps English for a card the source lacks, and a type line with a word it has not got", () => {
    expect(file.cards["1"]![1]).toBe("A card no source has.");
    expect(file.cards["1"]![2]).toBe("战士族／效果");
    expect(file.names).not.toHaveProperty("1");
    expect(file.cards["2"]![2]).toBe("Warrior / Monster");
    expect(file.cards["44095762"]![1]).toMatch(/^When an opponent/);
    expect(report.text).toEqual({ local: 5, english: 3 });
  });

  it("is a file the tooltip reads as a Chinese details file", () => {
    const { bytes, sha256, path } = cjk.serialize(file);
    expect(path).toBe(`details-zh-${sha256.slice(0, 8)}.json`);
    const table = parseDetailsFile(JSON.parse(bytes.toString("utf-8")));
    expect(table?.lang).toBe("zh");
    expect(table?.names?.["89631139"]).toBe("青眼白龙");
  });

  it("leaves English a text longer than the panel takes", () => {
    const long = new Map([["89631139", { name: "青眼白龙", text: "长".repeat(cjk.MAX_TEXT + 1), pendulum: null }]]) as Entries;
    const r = cjk.buildCjkDetails({ lang: "zh", english: ENGLISH, entries: long });
    expect(r.file.cards["89631139"]![1]).toBe("This legendary dragon...");
  });
});

describe("the Japanese file", () => {
  it("uses Japanese words for types, attributes and labels", () => {
    const entries = cjk.jaEntries([{ id: 89631139, name: "青眼の白龍", desc: "伝説のドラゴン。" }, { id: 44095762, name: "聖なるバリア －ミラーフォース－", desc: "全て破壊する。" }]);
    const { file } = cjk.buildCjkDetails({ lang: "ja", english: ENGLISH, entries });
    expect(file.cards["89631139"]).toEqual(["normal", "伝説のドラゴン。", "ドラゴン族／通常", "光", 8, 3000, 2500]);
    expect(file.cards["44095762"]).toEqual(["trap", "全て破壊する。", "通常罠"]);
    expect(file.cards["14558127"]![2]).toBe("アンデット族／チューナー／効果");
    expect(file.labels).toMatchObject({ level: "レベル", rank: "ランク", link: "リンク" });
    expect(file.attribution).toMatch(/MyCard/);
  });
});
