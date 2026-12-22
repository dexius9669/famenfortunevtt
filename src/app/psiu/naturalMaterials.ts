// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The natural-material trait bonus a PSIU projection depends on. Ported from `fame-fortune_charsheet`
 * `src/engine/natural-materials.ts` at commit `f385dae` (MIT). Of the sixteen XVIII materials only
 * Лунная роза changes traits, so only its entry is carried; the other materials have no trait effect
 * and the projection needs no data for them. The rulebook remains authoritative.
 */

import { PSIU_TRAITS, type PsiuCharacterSource, type PsiuItem, type PsiuScores, type PsiuTrait } from './characterTypes';

const ROSE_ID = 'лунная-роза';
const NATURAL_CATALOG_PREFIX = 'natural:';

/** The material id an item carries, as the character engine resolves it. */
function materialIdOf(item: PsiuItem): string {
  return item.naturalMaterialId
    || (item.catalogId?.startsWith(NATURAL_CATALOG_PREFIX) ? item.catalogId.slice(NATURAL_CATALOG_PREFIX.length) : '');
}

/**
 * The Лунная роза in a state that grants its fruit bonus: carried, owned and on the person; the plant
 * needs no awakening, and the Player must choose an explicit fruit mode.
 */
function activeRoseItem(item: PsiuItem): boolean {
  if (materialIdOf(item) !== ROSE_ID) return false;
  if (item.status !== 'owned' || (item.quantity ?? 0) <= 0 || item.location !== 'self') return false;
  return item.naturalMode === 'light-fruit' || item.naturalMode === 'dark-fruit';
}

/**
 * The temporary fruit bonuses: +20% of the permanent trait, rounded up. Light fruit lifts Сила and
 * Здоровье, dark fruit — Ум and Проницательность. Derived limits ignore these bonuses.
 */
export function naturalMaterialTraitModifiers(character: PsiuCharacterSource, permanent: PsiuScores): PsiuScores {
  const result = Object.fromEntries(PSIU_TRAITS.map((trait) => [trait, 0])) as PsiuScores;
  for (const item of character.items) {
    if (!activeRoseItem(item)) continue;
    const affected: readonly PsiuTrait[] =
      item.naturalMode === 'light-fruit' ? ['strength', 'health'] : ['mind', 'insight'];
    for (const trait of affected)
      result[trait] = Math.max(result[trait], Math.ceil(permanent[trait] * 0.2));
  }
  return result;
}
