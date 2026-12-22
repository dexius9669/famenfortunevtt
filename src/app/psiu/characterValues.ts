// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The character-engine score semantics a PSIU projection depends on: recorded traits plus permanent and
 * temporary changes, strength training, and the magic items and natural materials that rewrite them.
 * Ported from `fame-fortune_charsheet` `src/engine/core.ts` and `src/engine/natural-materials.ts` at
 * commit `f385dae` (MIT). The rulebook remains authoritative.
 */

import { PSIU_TRAITS, type PsiuCharacterSource, type PsiuItem, type PsiuScores } from './characterTypes';
import { naturalMaterialTraitModifiers } from './naturalMaterials';

/** Items that are carried on the character's person and in use. */
export function activeItems(character: PsiuCharacterSource): readonly PsiuItem[] {
  return character.items.filter((item) =>
    item.status === 'owned' && (item.quantity ?? 0) > 0 && item.location === 'self' && item.equipped === true);
}

/** The effect an item states, under its id or its name, as the character engine reads it. */
const effectOf = (item: PsiuItem): string => item.magic?.effectId || item.name || '';

/** Whether an active item carries the enchanted effect `name`. */
function hasEffect(character: PsiuCharacterSource, name: string): boolean {
  return activeItems(character).some((item) => item.magic?.enchanted === true && item.magic.effectId === name);
}

/** Whether an active item states the enchanted effect `name` in the mode `mode`. */
function activated(character: PsiuCharacterSource, name: string, mode: string): boolean {
  return activeItems(character).some((item) =>
    item.magic?.enchanted === true && item.magic.effectId === name && item.magic.activeMode === mode);
}

/** The creation-time strength-training levels the engine adds to permanent Strength. */
function strengthTrainingLevels(character: PsiuCharacterSource): number {
  return character.generation?.strengthTraining?.levels ?? 0;
}

/** The seven traits as recorded, after permanent changes, age loss and strength training. */
export function permanentScores(character: PsiuCharacterSource): PsiuScores {
  const result = Object.fromEntries(PSIU_TRAITS.map((trait) => [
    trait,
    character.traits.base[trait] + character.traits.permanent[trait] - character.traits.ageLoss[trait],
  ])) as PsiuScores;
  // Initial education may raise Strength before derived stats are calculated.
  result.strength += strengthTrainingLevels(character);
  return result;
}

/** The recorded traits with temporary changes. */
function baseScores(character: PsiuCharacterSource): PsiuScores {
  const result = permanentScores(character);
  for (const trait of PSIU_TRAITS) result[trait] += character.traits.temporary[trait];
  return result;
}

/**
 * Whether the character has the sorcery art. The engine also counts a completed creation course; the
 * adapter supports campaigns only, where the art must already be recorded.
 */
export function hasSorcery(character: PsiuCharacterSource): boolean {
  return character.magic.arts.some((art) => art.id === 'sorcery');
}

function effectiveScoresCore(character: PsiuCharacterSource, includeNaturalMaterials: boolean): PsiuScores {
  const result = baseScores(character);
  const blood = hasEffect(character, 'Кровь');
  if (hasEffect(character, 'Пепел') || blood) result.strength = Math.ceil(result.strength * 1.2);
  if (blood) {
    result.dexterity = Math.ceil(result.dexterity * 1.2);
    result.health = Math.ceil(result.health * 1.2);
    result.mind = Math.max(2, result.mind - 1);
  }
  if (hasEffect(character, 'Ворон')) result.mind = Math.ceil(result.mind * 1.2);
  if (activated(character, 'Бык', 'strength')) result.strength *= 2;
  if (activated(character, 'Изумруд', 'mind')) result.mind *= 2;
  if (includeNaturalMaterials) {
    const material = naturalMaterialTraitModifiers(character, permanentScores(character));
    for (const trait of PSIU_TRAITS) result[trait] += material[trait];
  }
  if (activated(character, 'Жёлтый', 'yellow') && hasSorcery(character))
    for (const trait of PSIU_TRAITS) result[trait] = Math.max(12, result[trait]);
  return result;
}

/** The traits with temporary changes, magic items and active natural materials. */
export function effectiveScores(character: PsiuCharacterSource): PsiuScores {
  return effectiveScoresCore(character, true);
}

/** Derived limits ignore temporary natural-material trait bonuses. */
export function effectiveScoresWithoutNaturalMaterials(character: PsiuCharacterSource): PsiuScores {
  return effectiveScoresCore(character, false);
}

/** The weighted physical sum that qualifies one natural wound-limit increase. */
export function weightedPhysicalScores(scores: PsiuScores): number {
  return 6 * scores.strength + 4 * scores.health + 3 * scores.dexterity;
}

/**
 * Whether the Yellow item is active: it recalculates the wound and Stress limits from current scores,
 * and only a sorcerer can benefit from it.
 */
export function activeYellow(character: PsiuCharacterSource): boolean {
  return hasSorcery(character) && activeItems(character).some((item) =>
    item.magic?.enchanted === true && item.magic.effectId === 'Жёлтый' && item.magic.activeMode === 'yellow');
}

/** Whether the Emerald item recalculates the Stress limit from current Mind. */
export function activeEmeraldMind(character: PsiuCharacterSource): boolean {
  return activeItems(character).some((item) =>
    item.magic?.enchanted === true && effectOf(item) === 'Изумруд' && item.magic.activeMode === 'mind');
}
