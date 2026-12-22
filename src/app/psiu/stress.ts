// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The Предел Напряжения of a PSIU character. Ported from `fame-fortune_charsheet` `src/engine/core.ts`
 * and `src/engine/magic/resources.ts` at commit `f385dae` (MIT). The rulebook remains authoritative.
 */

import type { PsiuCharacterSource } from './characterTypes';
import { activeEmeraldMind, activeYellow, effectiveScoresWithoutNaturalMaterials } from './characterValues';

/** The initial personal limit when an art is learned: Mind below 10 cannot learn one. */
export function initialStrainLimit(mind: number): number {
  return mind < 10 ? 0 : mind < 11 ? 3 : mind < 12 ? 4 : 5;
}

/** The arts the character has actually acquired; creation-mode education must record them first. */
export function acquiredArts(character: PsiuCharacterSource): PsiuCharacterSource['magic']['arts'] {
  return character.magic.arts;
}

/**
 * The current personal limit: the highest recorded initial limit, every completed and rested increase,
 * and explicit adjustments. Yellow or Emerald recalculates the initial part from effective Mind, which
 * excludes temporary natural-material bonuses. Pending increases (`effective: false`) wait for the full
 * rest and are not counted.
 */
export function strainLimit(character: PsiuCharacterSource): number {
  const arts = acquiredArts(character);
  const recalculated = activeYellow(character) || activeEmeraldMind(character);
  const initial = recalculated && arts.length > 0
    ? initialStrainLimit(effectiveScoresWithoutNaturalMaterials(character).mind)
    : Math.max(0, ...arts.map((art) => art.initialLimit));
  const increases = character.magic.increases
    .filter((increase) => increase.effective)
    .reduce((total, increase) => total + increase.amount, 0);
  return Math.max(0, initial + increases + character.magic.adjustment);
}

/** Whether the character has a magical resource at all. No art means no Stress limit in Atlas. */
export function hasStressResource(character: PsiuCharacterSource): boolean {
  return acquiredArts(character).length > 0;
}

/** At the limit the character is exhausted: no further own Stress, but neither dead nor unconscious. */
export function exhausted(character: PsiuCharacterSource): boolean {
  return hasStressResource(character) && character.magic.strain >= strainLimit(character);
}
