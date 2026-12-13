// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The character-engine score semantics a PSIU projection depends on: recorded traits plus permanent and
 * temporary changes, and the magic items that rewrite them. Ported from `fame-fortune_charsheet`
 * `src/engine/core.ts` at commit `deda1982aaa2172d40a9b4be2d18c0500a3e3298` (MIT).
 */

import { PSIU_TRAITS, type PsiuCharacterSource, type PsiuItem, type PsiuScores } from './characterTypes';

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

/** Whether an active item states effect `name` in the mode `mode`. */
function activated(character: PsiuCharacterSource, name: string, mode: string): boolean {
  return activeItems(character).some((item) => item.magic?.effectId === name && item.magic.activeMode === mode);
}

/** The seven traits as recorded, after permanent changes and age loss. */
export function permanentScores(character: PsiuCharacterSource): PsiuScores {
  return Object.fromEntries(PSIU_TRAITS.map((trait) => [
    trait,
    character.traits.base[trait] + character.traits.permanent[trait] - character.traits.ageLoss[trait],
  ])) as PsiuScores;
}

/** The recorded traits with temporary changes and the magic items that rewrite them. */
export function effectiveScores(character: PsiuCharacterSource): PsiuScores {
  const result = permanentScores(character);
  for (const trait of PSIU_TRAITS) result[trait] += character.traits.temporary[trait];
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
  if (activated(character, 'Жёлтый', 'yellow')) {
    for (const trait of PSIU_TRAITS) result[trait] = Math.max(12, result[trait]);
  }
  return result;
}

/** The weighted physical sum that qualifies one natural wound-limit increase. */
export function weightedPhysicalScores(scores: PsiuScores): number {
  return 6 * scores.strength + 4 * scores.health + 3 * scores.dexterity;
}

/** Whether the Yellow item is active: it recalculates the wound and Stress limits from current scores. */
export function activeYellow(character: PsiuCharacterSource): boolean {
  return character.items.some((item) =>
    item.equipped === true
    && item.location === 'self'
    && item.status === 'owned'
    && item.magic?.effectId === 'Жёлтый'
    && item.magic.activeMode === 'yellow');
}

/** Whether the Emerald item recalculates the Stress limit from current Mind. */
export function activeEmeraldMind(character: PsiuCharacterSource): boolean {
  return activeItems(character).some((item) => effectOf(item) === 'Изумруд' && item.magic?.activeMode === 'mind');
}
