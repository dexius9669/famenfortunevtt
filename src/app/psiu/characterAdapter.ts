// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The narrow adapter from a PSIU Character to the values Atlas shows. It reads the character engine's
 * semantics without owning a second Character: the character record stays authoritative, Atlas receives
 * a projection, and nothing here writes a value back (see `docs/psiu/RESOURCE_ADAPTER.md`).
 */

import type { PsiuCharacterProjection, PsiuCharacterSource } from './characterTypes';
import { canRaiseWounds, healthStatus, initialWoundLimit, weakenedActive, woundLimit } from './health';
import { exhausted, hasStressResource, strainLimit } from './stress';

/** The character is not the completed record the projection contract expects. */
export class PsiuCharacterProjectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PsiuCharacterProjectionError';
  }
}

/**
 * The values a PSIU Character projects into Atlas: the statblock fields `wound_limit` and `stress_limit`
 * (the latter only with an art) and the token resources `wounds` and `stress`. Current values are the
 * character's, not a resource bar's.
 *
 * Only a completed character (`campaign`) is supported. In `creation`, the reference `arts()` derives
 * arts from education; this adapter does not carry that engine and will not guess a partial list.
 */
export function projectCharacter(character: PsiuCharacterSource): PsiuCharacterProjection {
  if (character.mode !== 'campaign') {
    throw new PsiuCharacterProjectionError(
      'Проекция PSIU поддерживает только завершённого Персонажа (campaign). Искусства, выведенные из начального образования, должен подготовить character engine.',
    );
  }
  const hasStress = hasStressResource(character);
  const stressLimit = hasStress ? strainLimit(character) : null;
  return {
    woundLimit: woundLimit(character),
    initialWoundLimit: initialWoundLimit(character),
    naturalWoundRaised: character.vitals.naturalRaised,
    woundAdjustment: character.vitals.woundAdjustment,
    canRaiseNaturalWoundLimit: canRaiseWounds(character),
    wounds: character.vitals.wounds,
    stressLimit,
    hasStressResource: hasStress,
    stress: character.magic.strain,
    // The engine shows the limitation only while no Ярость берсерка suppresses it.
    weakened: weakenedActive(character),
    health: healthStatus(character),
    // Истощение of magic is the strain at the limit; the body's Усталость is a separate state.
    exhausted: exhausted(character),
    // Records saved before these fields existed project with the engine's own defaults.
    fatigue: character.vitals.fatigue ?? 'rested',
    fatigueReason: character.vitals.fatigueReason ?? '',
    foodRate: character.vitals.foodRate ?? 'full',
    waterRate: character.vitals.waterRate ?? 'full',
    foodLackHours: character.vitals.foodLackHours ?? 0,
    waterLackHours: character.vitals.waterLackHours ?? 0,
    foodDamageApplied: character.vitals.foodDamageApplied ?? 0,
    waterDamageApplied: character.vitals.waterDamageApplied ?? 0,
    dead: character.vitals.dead,
    lifeSaviorTriggered: character.vitals.lifeSaviorTriggered,
  };
}
