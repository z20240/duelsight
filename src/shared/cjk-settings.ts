// SPDX-License-Identifier: Apache-2.0
// DuelSight CJK fork (not in upstream DuelSight): the settings in effect with the Chinese and
// Japanese details files added (cjk-details.ts), for pages that use host-settings.js's settings
// core (the popup). The compute frame merges with its own core instead (compute/compute.ts).

import { createSettingsCore } from "../../vendor/cardvision-browser/host-settings.js";
import type { Settings } from "../settings/schema.js";
import { SETTINGS_SCHEMA, type KeyValueStorage } from "../settings/store.js";
import { readCjkDetails, withCjkDetails } from "./cjk-details.js";

/** The settings in effect (the host's settings core) with the index's languages added. */
export async function readEffectiveSettings(storage: KeyValueStorage): Promise<Settings> {
  const [{ settings }, cjk] = await Promise.all([createSettingsCore(SETTINGS_SCHEMA, storage).read(), readCjkDetails(storage).catch(() => ({}))]);
  return withCjkDetails(settings, cjk);
}
