// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Idempotent upgrades for PSIU settings saved before 0.4. Both helpers only add what is missing:
 * existing conditions keep their objects and ids, every other setting and unknown field stays, and
 * running a helper on its own result returns the same object.
 */

import { withBuiltInResourceDefaults } from '../resources/collectionResources';
import type { CollectionSettings, ConditionDefinition } from '../types/collectionSettingsTypes';
import { isRecord } from '../utils/guards';
import { PSIU_WEAKENING_IMMUNITY_CONDITION, PSIU_WEAKENING_IMMUNITY_CONDITION_ID } from './conditions';

const PSIU_PRESET_ID = 'builtin:psiu';

const marker = (): ConditionDefinition => ({ ...PSIU_WEAKENING_IMMUNITY_CONDITION });

function hasImmunity(conditions: readonly unknown[]): boolean {
  return conditions.some((condition) => isRecord(condition) && condition.id === PSIU_WEAKENING_IMMUNITY_CONDITION_ID);
}

/** A collection's settings with the post-0.4 resource behaviour and the immunity marker, where missing. */
export function withPsiuCollectionDefaults(settings: CollectionSettings): CollectionSettings {
  if (settings.systemPresetId !== PSIU_PRESET_ID) return settings;
  const conditions = Array.isArray(settings.conditions) ? settings.conditions : [];
  const resources = Array.isArray(settings.resources)
    ? withBuiltInResourceDefaults(settings.resources, settings.systemPresetId)
    : settings.resources;
  if (hasImmunity(conditions)) {
    return resources !== undefined && resources !== settings.resources ? { ...settings, resources } : settings;
  }
  return {
    ...settings,
    conditions: [...conditions, marker()],
    ...(resources !== undefined && { resources }),
  };
}

/** A campaign system with the immunity marker, where missing; every other field and its value stay. */
export function withPsiuCampaignDefaults<T extends Record<string, unknown>>(system: T): T {
  if (system.systemPresetId !== PSIU_PRESET_ID) return system;
  const conditions: unknown[] = Array.isArray(system.conditions) ? (system.conditions as unknown[]) : [];
  if (hasImmunity(conditions)) return system;
  return { ...system, conditions: [...conditions, marker()] };
}
