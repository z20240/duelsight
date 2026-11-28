// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): the popup's "Card picture" menu
// (shared/art-language.ts): English, 简体中文, 日本語. Like the card language menu, it cannot be
// changed until the stored choice is read, and it is grayed out and cannot be changed while card
// hovers are off (setActive(false)); the stored choice is kept.

import { ART_LANGUAGE_KEY, ART_LANGUAGE_NAMES, ART_LANGUAGES, readArtLanguage } from "../shared/art-language.js";

interface Area {
  get(keys: string | string[] | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

/** Fill the menu and keep it current. Returns its render function, for storage changes. */
export function initArtLanguage(doc: Document, local: Area): { render(): Promise<void>; setActive(active: boolean): void } {
  const select = doc.getElementById("art-language") as HTMLSelectElement;
  const row = select.closest(".picker");
  select.replaceChildren(
    ...ART_LANGUAGES.map((code) => {
      const option = doc.createElement("option");
      option.value = code;
      option.textContent = ART_LANGUAGE_NAMES[code];
      option.lang = code;
      return option;
    }),
  );
  let ready = false;
  let active: boolean | null = null;
  const draw = (): void => {
    if (!ready || active === null) return;
    select.disabled = !active;
    row?.toggleAttribute("data-inactive", !active);
    select.removeAttribute("aria-busy");
  };
  const render = async (): Promise<void> => {
    // An unreadable storage shows English, upstream's pictures.
    select.value = await readArtLanguage(local).catch(() => "en" as const);
    ready = true;
    draw();
  };
  select.addEventListener("change", () => {
    if (!ready || !active) return;
    void local.set({ [ART_LANGUAGE_KEY]: select.value }).catch(() => undefined);
  });
  void render();
  return {
    render,
    setActive(next: boolean): void {
      active = next;
      draw();
    },
  };
}
