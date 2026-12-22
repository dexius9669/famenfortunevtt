// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The weapon facts an attack profile reads: its catalog shape, how this attack holds or throws it,
 * and the defence class the weapon provokes. Ported from `fame-fortune_charsheet` `src/engine/combat.ts`
 * at commit `f385dae` (MIT); the 3.3.22 XVIII rulebook remains authoritative. The weapon catalog
 * itself arrives with the item import; until then the caller hands in one weapon at a time.
 */

export type RangeZone = 'close' | 'medium' | 'far';
export type ArmorClass = 'light' | 'medium' | 'heavy' | 'superheavy';
export type DefenseContext = 'melee' | 'heavy' | 'ranged' | 'piercing-close' | 'special-piercing';
export type WeaponMode = 'melee' | 'throw' | 'ranged';

/** The weapon facts the profile reads; a PsiuWeapon is a weapon by type, the catalog decides the rest. */
export interface PsiuWeapon {
  id: string;
  /** Оружейная ступень (0–2); от неё считается штраф Силы для тяжёлого оружия. */
  grade?: number | undefined;
  twoHanded?: boolean | undefined;
  /** Оружие «считается тяжёлым», когда его держат в двух руках. */
  heavyWhenTwoHands?: boolean | undefined;
  /** Против сверхтяжёлой брони это оружие считается тяжёлым. */
  heavyVsArmor?: 'superheavy' | undefined;
  ranged?: boolean | undefined;
  piercing?: boolean | undefined;
  /** Дальности из каталога в метрах: ближняя, средняя, предельная; каталог хранит null. */
  ranges?: readonly number[] | null | undefined;
  /** Курс владения; метательные курсы начинаются с «throw-». */
  training?: string | undefined;
}

/** How this attack uses the weapon. */
export interface WeaponContext {
  /** Оружие метают вместо ближнего боя. */
  throwing?: boolean | undefined;
  range?: RangeZone | undefined;
  /** Броня цели: от неё зависит «считается тяжёлым». */
  targetArmor?: ArmorClass | null | undefined;
  /** Предмет держат в двух руках, хотя каталог этого не говорит. */
  twoHands?: boolean | undefined;
}

/** The Strength grade heavy weapons penalise against: below 5 — 0, below 10 — 1, 10 and above — 2. */
export function strengthCategory(strength: number): number {
  return strength < 5 ? 0 : strength < 10 ? 1 : 2;
}

export function weaponHoldsTwoHands(weapon: PsiuWeapon, heldTwoHands = false): boolean {
  return !!weapon.twoHanded || heldTwoHands;
}

/**
 * «Считается тяжёлым» меняет только спор пронзания и БЗ с защитой цели; категорию оружия
 * и штраф Силы оно не трогает: меч и bastard остаются ступени 1.
 */
export function countsAsHeavyMelee(weapon: PsiuWeapon, context: WeaponContext = {}): boolean {
  if (weapon.ranged || (context.throwing ?? false)) return false;
  const twoHands = context.twoHands ?? weaponHoldsTwoHands(weapon);
  if ((weapon.grade ?? 0) >= 2) return true;
  if (weapon.heavyWhenTwoHands && twoHands) return true;
  return weapon.heavyVsArmor === 'superheavy' && context.targetArmor === 'superheavy';
}

export function isPiercingRanged(weapon: PsiuWeapon, context: WeaponContext = {}): boolean {
  return !!weapon.ranged && !(context.throwing ?? false) && !!weapon.piercing;
}

export function weaponDefenseContext(weapon: PsiuWeapon, context: WeaponContext = {}): DefenseContext {
  if (isPiercingRanged(weapon, context))
    return (context.range ?? 'close') === 'close' ? 'piercing-close' : 'ranged';
  if (countsAsHeavyMelee(weapon, context)) return 'heavy';
  if (weapon.ranged || context.throwing) return 'ranged';
  return 'melee';
}