// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The PSIU attack profile: Strength penalties, training, enchanted-weapon magic, dedication and
 * the wounds a hit carries. The weapon facts it reads live in `weaponFacts.ts`. Ported from
 * `fame-fortune_charsheet` `src/engine/combat.ts` at commit `f385dae` (MIT); the 3.3.22 XVIII
 * rulebook remains authoritative.
 *
 * The module is pure and read-only. Weapon definitions, the weapon's magic, training values and the
 * fight-side details (helmet, blindness, paralysis, extra conditions, fatigue) are inputs, because
 * the character projection carries none of them; the weapon catalog itself arrives with the item
 * import. Saved weapon mode and distance are explicit parameters here — storing them belongs to the
 * character engine. Sentences a player reads are composed by the interface layer, not here.
 */

import type { PsiuCharacterSource } from './characterTypes';
import { effectiveScores } from './characterValues';
import { berserkActive, weakenedActive } from './health';
import type { DefenseContext, PsiuWeapon, RangeZone, WeaponContext, WeaponMode } from './weaponFacts';
import { countsAsHeavyMelee, isPiercingRanged, strengthCategory, weaponDefenseContext, weaponHoldsTwoHands } from './weaponFacts';

export type DedicationContext = 'base' | 'favored' | 'other';

/** The enchanted-weapon magic the profile reads; the contract's item magic is narrower. */
export interface PsiuWeaponMagic {
  enchanted?: boolean | undefined;
  /** Прибавка зачарованного оружия к броску атаки; отрицательная гасится в ноль. */
  attack?: number | undefined;
  /** Ранения (Б), которые наносит зачарованное оружие. */
  wounds?: number | undefined;
  /** Существа, ради уничтожения которых посвящено оружие; пробельная цель ничего не посвящает. */
  dedicationTarget?: string | undefined;
  /** The character engine has not finished the magic profile yet. */
  profilePending?: boolean | undefined;
}

/** Everything attackProfile needs beyond the character and the weapon. */
export interface AttackProfileOptions extends WeaponContext {
  magic?: PsiuWeaponMagic | undefined;
  /** Значения владения по курсам; курса без значения нет — владение −1. */
  training?: Record<string, number> | undefined;
  /** Закрытый шлем на голове. */
  closedHelmet?: boolean | undefined;
  /**
   * Есть надетая активная броня с защитой 3 и выше; с закрытым шлемом она гасит дальнее оружие.
   * Категорию, активность и защиту считает вызывающая сторона.
   */
  armorGuard?: boolean | undefined;
  /** Правки тела прочих условий: сумма action+physical, как их складывает эталонный движок. */
  conditionPhysical?: number | undefined;
  /** Правки дальности прочих действующих условий. */
  conditionRanged?: number | undefined;
  /** Штраф Усталости (0–2), как его выводит character engine. */
  fatiguePenalty?: number | undefined;
  /** Атака невозможна: персонаж слеп или парализован. */
  blind?: boolean | undefined;
  paralyzed?: boolean | undefined;
  /** Контекст посвящения оружия; по умолчанию базовый. */
  dedication?: DedicationContext | undefined;
}

/** Посвящённое оружие: излюбленное удваивает Б, иное берёт половину с округлением вверх. */
export function dedicatedWeaponBonus(baseB: number, favored: boolean): number {
  if (!Number.isFinite(baseB) || baseB <= 0) return 0;
  return favored ? baseB * 2 : Math.ceil(baseB / 2);
}

/** One attack with one weapon: the modifier, the wounds a hit carries and the defence it provokes. */
export interface PsiuAttackProfile {
  /** Курс владения для этой атаки; полуторный меч в двух руках бьёт курсом двуручного. */
  skill: string;
  training: number;
  strengthPenalty: number;
  heavy: boolean;
  piercing: boolean;
  defenseContext: DefenseContext;
  /** −1, когда закрытый шлем с бронёй 3+ гасит дальнее оружие; иначе 0. */
  helmet: number;
  magic: number;
  rangePenalty: number;
  /** Правки состояния, вошедшие в итог: тело (Ослабление, Усталость, условия) и дальность. */
  statePhysical: number;
  stateRanged: number;
  /** Итоговый модификатор броска атаки. */
  modifier: number;
  /** Ранения за попадание; дубина и боевой посох ран не наносят, берсерк удваивает ближний бой. */
  wounds: number;
  dedication: {
    dedicated: boolean;
    context: DedicationContext;
    baseB: number;
    /** Б излюбленного посвящения. */
    favored: number;
    /** Б посвящения не в излюбленное оружие. */
    other: number;
  };
  canAttack: boolean;
  /** Оружие освоено на 1 и штраф Силы равен нулю. */
  advantages: boolean;
}

export function attackProfile(
  character: PsiuCharacterSource,
  weapon: PsiuWeapon,
  options: AttackProfileOptions = {},
): PsiuAttackProfile {
  const throwing = options.throwing ?? false;
  const range = options.range ?? 'close';
  const rawTraining = weapon.training ?? '';
  // единственное оружие, у которого курс владения уже содержит префикс метания:
  // брошенный дротик идёт курсом метания, обычный ближний остаётся на своём курсе.
  const throwingSkill = rawTraining.startsWith('throw-') ? rawTraining : 'throw-' + rawTraining;
  const meleeSkill = rawTraining.startsWith('throw-') ? rawTraining.slice(6) : rawTraining;
  const twoHands = weaponHoldsTwoHands(weapon, options.twoHands);
  const skill = throwing
    ? throwingSkill
    : weapon.heavyWhenTwoHands && twoHands
      ? 'greatsword'
      : meleeSkill || 'unarmed';
  const training = options.training ?? {};
  const trained = training[skill] ?? -1;
  // «считается тяжёлым» никогда не меняет категорию и штраф Силы.
  const strengthPenalty = -Math.max(
    0,
    (weapon.grade ?? 0) - strengthCategory(effectiveScores(character).strength),
  );
  const helmet =
    (weapon.ranged || throwing) &&
    (options.closedHelmet ?? false) &&
    (options.armorGuard ?? false)
      ? -1
      : 0;
  const magic = options.magic ?? {};
  const enchanted = magic.enchanted === true;
  const attackBonus = enchanted ? Math.max(0, magic.attack ?? 0) : 0;
  const baseB = enchanted ? (magic.wounds ?? 0) : 0;
  const weak = weakenedActive(character) ? -2 : 0;
  const fatigue = -(options.fatiguePenalty ?? 0);
  const statePhysical = weak + fatigue + (options.conditionPhysical ?? 0);
  const stateRanged = options.conditionRanged ?? 0;
  const ranged = weapon.ranged === true || throwing;
  const rangePenalty = ranged
    ? range === 'medium'
      ? -1
      : range === 'far'
        ? -2
        : 0
    : 0;
  const modifier =
    trained + strengthPenalty + attackBonus + statePhysical +
    (ranged ? stateRanged : 0) + helmet + rangePenalty;
  const berserk = berserkActive(character);
  const dedicated = !!magic.dedicationTarget?.trim() && baseB > 0;
  const dedication = options.dedication ?? 'base';
  const woundsB = dedicated && dedication !== 'base'
    ? dedicatedWeaponBonus(baseB, dedication === 'favored')
    : baseB;
  const wounds = weapon.id === 'club' || weapon.id === 'staff'
    ? 0
    : (berserk && !ranged ? 2 : 1) + woundsB;
  return {
    skill,
    training: trained,
    strengthPenalty,
    heavy: countsAsHeavyMelee(weapon, { throwing, twoHands, targetArmor: options.targetArmor }),
    piercing: isPiercingRanged(weapon, { throwing }),
    defenseContext: weaponDefenseContext(weapon, { throwing, range, twoHands, targetArmor: options.targetArmor }),
    helmet,
    magic: attackBonus,
    rangePenalty,
    statePhysical,
    stateRanged,
    modifier,
    wounds,
    dedication: {
      dedicated,
      context: dedication,
      baseB,
      favored: dedicated ? dedicatedWeaponBonus(baseB, true) : 0,
      other: dedicated ? dedicatedWeaponBonus(baseB, false) : 0,
    },
    canAttack: !(options.blind ?? false) && !(options.paralyzed ?? false) && magic.profilePending !== true,
    advantages: trained === 1 && strengthPenalty === 0,
  };
}

/** Three attack values at one weapon distance: meters, the penalty, the total and the defence provoked. */
export interface WeaponRangeProfile {
  zone: RangeZone;
  /** Дальность в метрах из каталога: ближняя, средняя, предельная. */
  meters: number | null;
  penalty: number;
  modifier: number;
  defenseContext: DefenseContext;
}

export function weaponRangeProfiles(
  character: PsiuCharacterSource,
  weapon: PsiuWeapon,
  options: AttackProfileOptions = {},
): WeaponRangeProfile[] {
  const meters = weapon.ranges ?? [];
  return (['close', 'medium', 'far'] as const).map((zone, index) => {
    const profile = attackProfile(character, weapon, { ...options, range: zone });
    return {
      zone,
      meters: meters[index] ?? null,
      penalty: profile.rangePenalty,
      modifier: profile.modifier,
      defenseContext: profile.defenseContext,
    };
  });
}

export interface WeaponUseOptions extends AttackProfileOptions {
  /** Выбранный способ для метательного оружия; без выбора решает владение. */
  mode?: 'melee' | 'throw' | undefined;
}

export interface WeaponUseResult {
  mode: WeaponMode;
  /** Выбранная дистанция — только предпочтение: основной БА от неё не зависит. */
  range: RangeZone;
  throwable: boolean;
  ranged: boolean;
  profile: PsiuAttackProfile;
  rangeProfiles: WeaponRangeProfile[];
}

export function weaponUse(
  character: PsiuCharacterSource,
  weapon: PsiuWeapon,
  options: WeaponUseOptions = {},
): WeaponUseResult {
  const throwable = weapon.ranged !== true && (weapon.ranges?.length ?? 0) > 0;
  const raw = weapon.training ?? '';
  const thrown = raw.startsWith('throw-') ? raw : 'throw-' + raw;
  const melee = raw.startsWith('throw-') ? raw.slice(6) : raw;
  const training = options.training ?? {};
  const preferred =
    raw.startsWith('throw-') || (training[thrown] ?? -1) > (training[melee] ?? -1)
      ? 'throw'
      : 'melee';
  const mode: WeaponMode = weapon.ranged
    ? 'ranged'
    : throwable
      ? (options.mode ?? preferred)
      : 'melee';
  const throwing = mode === 'throw';
  return {
    mode,
    range: options.range ?? 'close',
    throwable,
    ranged: mode !== 'melee',
    // Сохранённая дистанция — только предпочтение: основной БА от неё не зависит.
    profile: attackProfile(character, weapon, { ...options, throwing, range: 'close' }),
    rangeProfiles: weaponRangeProfiles(character, weapon, { ...options, throwing }),
  };
}