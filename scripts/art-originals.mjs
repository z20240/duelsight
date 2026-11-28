// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): data/art-originals.json, written by the build
// from the release catalog. Each alternate artwork (a catalog card whose `printingOf` names
// another) maps to its original card, following the chain to its end. The Simplified Chinese and
// Japanese picture host has no picture for many alternate-artwork passcodes, but has the original
// card's: the tooltip then shows the original's picture in that language ({originalId},
// src/settings/templates.ts) before falling back to the English picture.

/** { alternate id: original id } for every catalog card with a `printingOf`. */
export function artOriginals(catalog) {
  const cards = Array.isArray(catalog?.cards) ? catalog.cards : [];
  const parent = new Map();
  for (const card of cards) {
    if (card && typeof card.id === "string" && typeof card.printingOf === "string" && card.printingOf !== card.id) parent.set(card.id, card.printingOf);
  }
  const out = {};
  for (const id of parent.keys()) {
    let root = id;
    const seen = new Set([root]);
    while (parent.has(root) && !seen.has(parent.get(root))) {
      root = parent.get(root);
      seen.add(root);
    }
    if (root !== id) out[id] = root;
  }
  return out;
}
