// SPDX-License-Identifier: AGPL-3.0-only

/** Adds the post-0.4 immunity marker to PSIU campaigns saved before it, without touching anything else. */

import { withPsiuCampaignDefaults } from '../psiu/compatibility';
import { isRecord } from '../utils/guards';
import type { CampaignStorage } from './CampaignFiles';
import { parseCampaign } from './campaignValidation';

/**
 * Upgrades every writable campaign whose own system is PSIU. Existing conditions, their ids and
 * every unknown field stay; a campaign whose marker is already there is not written again. Returns
 * how many campaigns changed.
 */
export function upgradePsiuCampaignSystems(storage: CampaignStorage): number {
  let changed = 0;
  for (const stored of [...storage.entries()]) {
    const campaign = parseCampaign(stored);
    if (!campaign || campaign.readOnly === true) continue;
    if (!isRecord(stored.system)) continue;
    const next = withPsiuCampaignDefaults(stored.system);
    if (next === stored.system) continue;
    storage.update(stored.id, (current) => {
      const system = isRecord(current.system) ? current.system : {};
      return { ...current, system: withPsiuCampaignDefaults(system) };
    });
    changed += 1;
  }
  return changed;
}
