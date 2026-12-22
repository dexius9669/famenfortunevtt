import { describe, expect, it } from 'vitest';
import { attackProfile, weaponUse, weaponRangeProfiles, dedicatedWeaponBonus } from '../../../src/app/psiu/attack';
import { countsAsHeavyMelee, isPiercingRanged, weaponDefenseContext, weaponHoldsTwoHands, strengthCategory } from '../../../src/app/psiu/weaponFacts';
import type { PsiuWeapon } from '../../../src/app/psiu/weaponFacts';
import { character } from './characterFixtures';

/**
 * Weapon definitions copied from the reference catalog (`fame-fortune_charsheet` @ `f385dae`,
 * `src/data/catalogs.json`) and every expected value measured on the reference engine's
 * `attackProfile`/`weaponUse`/`weaponRangeProfiles` at the same commit. The 3.3.22 XVIII
 * rulebook remains authoritative.
 */

const weapons: Record<string, PsiuWeapon> = {
  mace: { id: 'mace', grade: 1, twoHanded: false, heavyVsArmor: 'superheavy', ranged: false, piercing: false, ranges: null, training: 'mace' },
  javelins: { id: 'javelins', grade: 1, twoHanded: false, ranged: false, piercing: false, ranges: [10, 20, 30], training: 'throw-javelin' },
  greatsword: { id: 'greatsword', grade: 2, twoHanded: true, ranged: false, piercing: false, ranges: null, training: 'greatsword' },
  polearm: { id: 'polearm', grade: 2, twoHanded: true, ranged: false, piercing: false, ranges: null, training: 'halberd' },
  bastard: { id: 'bastard', grade: 1, twoHanded: false, heavyWhenTwoHands: true, ranged: false, piercing: false, ranges: null, training: 'sword' },
  club: { id: 'club', grade: 1, twoHanded: false, ranged: false, piercing: false, ranges: null, training: 'club' },
  staff: { id: 'staff', grade: 0, twoHanded: false, ranged: false, piercing: false, ranges: null, training: 'staff' },
  spear: { id: 'spear', grade: 1, twoHanded: false, ranged: false, piercing: false, ranges: [10, 20, 30], training: 'spear' },
  dagger: { id: 'dagger', grade: 0, twoHanded: false, ranged: false, piercing: false, ranges: [5, 10, 15], training: 'dagger' },
  handaxe: { id: 'handaxe', grade: 0, twoHanded: false, ranged: false, piercing: false, ranges: [5, 10, 15], training: 'handaxe' },
  longbow: { id: 'longbow', grade: 2, twoHanded: true, ranged: true, piercing: true, ranges: [60, 120, 240], training: 'longbow' },
  crossbow: { id: 'crossbow', grade: 1, twoHanded: true, ranged: true, piercing: true, ranges: [50, 100, 200], training: 'crossbow' },
  sling: { id: 'sling', grade: 0, twoHanded: false, ranged: true, piercing: false, ranges: [30, 60, 120], training: 'sling' },
  warhammer: { id: 'warhammer', grade: 2, twoHanded: true, ranged: false, piercing: false, ranges: null, training: 'warhammer' },
  greataxe: { id: 'greataxe', grade: 2, twoHanded: true, ranged: false, piercing: false, ranges: null, training: 'greataxe' },
};

/** The reference measurement characters: seven in every trait, wounds 0, limit 3, no conditions. */
const healthy = () => character();
const berserk = () => character({ vitals: { conditions: [{ active: true, kind: 'berserk' }] } });
const weakened = () => character({ vitals: { wounds: 2 } }); // limit 3: 3 − 2 = 1 ≤ ⌈3/3⌉
const berserkWeakened = () => character({ vitals: { wounds: 2, conditions: [{ active: true, kind: 'berserk' }] } });
const strong = () => character({ base: { strength: 10 } });
const feeble = () => character({ base: { strength: 4 } });

describe('attackProfile', () => {
  it('counts an untrained weapon at −1 and a trained one at +1', () => {
    const untrained = attackProfile(healthy(), weapons.mace);
    expect(untrained).toMatchObject({
      // −Math.max(0, …) yields −0 for a grade-equal weapon; the reference formula does the same.
      skill: 'mace', training: -1, strengthPenalty: -0, modifier: -1, wounds: 1,
      defenseContext: 'melee', canAttack: true, advantages: false,
    });
    const trained = attackProfile(healthy(), weapons.mace, { training: { mace: 1 } });
    expect(trained).toMatchObject({ training: 1, modifier: 1, advantages: true });
    // The reference engine pins training at −1 and +1; 0 is the same sum with the middle value.
    expect(attackProfile(healthy(), weapons.mace, { training: { mace: 0 } }).modifier).toBe(0);
  });

  it('splits javelins into the throwing and the melee course', () => {
    // The only weapon whose training id already carries the throwing prefix.
    const thrown = attackProfile(healthy(), weapons.javelins, { throwing: true });
    expect(thrown).toMatchObject({ skill: 'throw-javelin', training: -1, modifier: -1, defenseContext: 'ranged' });
    const melee = attackProfile(healthy(), weapons.javelins);
    expect(melee).toMatchObject({ skill: 'javelin', training: -1, modifier: -1, defenseContext: 'melee' });
    // Throwing training does not leak into the melee course.
    expect(attackProfile(healthy(), weapons.javelins, { training: { 'throw-javelin': 1 } })).toMatchObject({ skill: 'javelin', training: -1 });
  });

  it('penalises heavy weapons by Strength grade and never by «считается тяжёлым»', () => {
    expect(attackProfile(healthy(), weapons.greatsword)).toMatchObject({
      skill: 'greatsword', strengthPenalty: -1, heavy: true, defenseContext: 'heavy', modifier: -2,
    });
    expect(attackProfile(healthy(), weapons.polearm)).toMatchObject({ skill: 'halberd', strengthPenalty: -1, heavy: true });
    expect(attackProfile(strong(), weapons.greatsword)).toMatchObject({ strengthPenalty: -0 });
    expect(attackProfile(strong(), weapons.warhammer)).toMatchObject({ strengthPenalty: -0, modifier: -1 });
    expect(attackProfile(feeble(), weapons.warhammer)).toMatchObject({ strengthPenalty: -2, modifier: -3 });
    // Training does not cancel the penalty: advantages stays false.
    expect(attackProfile(healthy(), weapons.greatsword, { training: { greatsword: 1 } })).toMatchObject({
      training: 1, modifier: 0, advantages: false,
    });
  });

  it('reads a two-handed bastard sword as the greatsword course and a heavy weapon', () => {
    expect(attackProfile(healthy(), weapons.bastard)).toMatchObject({
      skill: 'sword', heavy: false, defenseContext: 'melee', modifier: -1,
    });
    expect(attackProfile(healthy(), weapons.bastard, { twoHands: true })).toMatchObject({
      skill: 'greatsword', heavy: true, defenseContext: 'heavy', modifier: -1,
    });
  });

  it('gives clubs and staves no wounds, even under берсерк', () => {
    expect(attackProfile(healthy(), weapons.club).wounds).toBe(0);
    expect(attackProfile(healthy(), weapons.staff).wounds).toBe(0);
    expect(attackProfile(berserk(), weapons.club).wounds).toBe(0);
    // The Б of an enchantment does not resurrect the club's zero.
    expect(attackProfile(healthy(), weapons.club, { magic: { enchanted: true, wounds: 2 } })).toMatchObject({
      wounds: 0, dedication: { baseB: 2 },
    });
  });

  it('doubles melee wounds under берсерк but not ranged or thrown attacks', () => {
    expect(attackProfile(berserk(), weapons.mace).wounds).toBe(2);
    expect(attackProfile(berserk(), weapons.longbow).wounds).toBe(1);
    expect(attackProfile(berserk(), weapons.javelins, { throwing: true }).wounds).toBe(1);
  });

  it('applies Ослабление as −2, and берсерк does not lift the wound doubling', () => {
    expect(attackProfile(weakened(), weapons.mace)).toMatchObject({ modifier: -3 });
    // Ярость гасит правку Ослабления (weakenedActive) but the melee wounds still double.
    expect(attackProfile(berserkWeakened(), weapons.mace)).toMatchObject({ modifier: -1, wounds: 2 });
  });

  it('subtracts the Усталость penalty the character engine reports', () => {
    expect(attackProfile(healthy(), weapons.mace, { fatiguePenalty: 1 })).toMatchObject({ modifier: -2 });
    expect(attackProfile(healthy(), weapons.mace, { fatiguePenalty: 2 })).toMatchObject({ modifier: -3 });
    expect(attackProfile(healthy(), weapons.longbow, { range: 'medium', fatiguePenalty: 2 })).toMatchObject({
      modifier: -5, rangePenalty: -1, defenseContext: 'ranged',
    });
  });

  it('adds condition modifiers the projection does not carry, per reach', () => {
    expect(attackProfile(healthy(), weapons.mace, { conditionPhysical: -1 })).toMatchObject({ modifier: -2 });
    expect(attackProfile(healthy(), weapons.longbow, { conditionPhysical: -1, conditionRanged: -1 })).toMatchObject({ modifier: -4 });
    // The ranged modifier never enters a melee attack.
    expect(attackProfile(healthy(), weapons.mace, { conditionPhysical: -1, conditionRanged: -1 })).toMatchObject({ modifier: -2 });
  });

  it('lets a closed helmet over armor of defense 3+ cancel ranged weapons only', () => {
    expect(attackProfile(healthy(), weapons.longbow, { closedHelmet: true, armorGuard: true })).toMatchObject({ helmet: -1, modifier: -3 });
    expect(attackProfile(healthy(), weapons.mace, { closedHelmet: true, armorGuard: true }).helmet).toBe(0);
    // Without the armor the helmet does not cancel anything.
    expect(attackProfile(healthy(), weapons.longbow, { closedHelmet: true }).helmet).toBe(0);
    // A thrown weapon is ranged for the helmet too.
    expect(attackProfile(healthy(), weapons.javelins, { throwing: true, closedHelmet: true, armorGuard: true })).toMatchObject({
      helmet: -1, modifier: -2, defenseContext: 'ranged',
    });
  });

  it('refuses the attack while blind, paralyzed or the magic profile is pending', () => {
    expect(attackProfile(healthy(), weapons.mace, { blind: true }).canAttack).toBe(false);
    expect(attackProfile(healthy(), weapons.mace, { paralyzed: true }).canAttack).toBe(false);
    expect(attackProfile(healthy(), weapons.mace, { magic: { enchanted: true, profilePending: true } }).canAttack).toBe(false);
    // A pending profile blocks the attack even without an enchantment.
    expect(attackProfile(healthy(), weapons.mace, { magic: { profilePending: true } }).canAttack).toBe(false);
  });

  it('reads enchanted-weapon magic: the attack bonus clamps at zero, Б adds to wounds', () => {
    expect(attackProfile(healthy(), weapons.mace, { magic: { enchanted: true, attack: 2, wounds: 1 } })).toMatchObject({
      magic: 2, modifier: 1, wounds: 2, dedication: { dedicated: false, baseB: 1 },
    });
    expect(attackProfile(healthy(), weapons.mace, { magic: { enchanted: true, attack: -5, wounds: 3 } })).toMatchObject({
      magic: 0, wounds: 4,
    });
    // Magic numbers on a non-enchanted weapon are not read at all.
    expect(attackProfile(healthy(), weapons.mace, { magic: { attack: 3, wounds: 2 } })).toMatchObject({
      magic: 0, wounds: 1, modifier: -1,
    });
    expect(attackProfile(healthy(), weapons.mace, { magic: { enchanted: true } })).toMatchObject({ magic: 0, wounds: 1 });
  });

  it('rescales the Б of a dedicated weapon: favored doubles, other halves', () => {
    const magic = { enchanted: true, wounds: 2, dedicationTarget: 'меч' };
    expect(attackProfile(healthy(), weapons.mace, { magic })).toMatchObject({
      wounds: 3, dedication: { dedicated: true, context: 'base', baseB: 2, favored: 4, other: 1 },
    });
    expect(attackProfile(healthy(), weapons.mace, { magic, dedication: 'favored' }).wounds).toBe(5);
    expect(attackProfile(healthy(), weapons.mace, { magic, dedication: 'other' }).wounds).toBe(2);
    // A blank target dedicates nothing; the Б of the enchantment still applies.
    expect(attackProfile(healthy(), weapons.mace, { magic: { enchanted: true, wounds: 2, dedicationTarget: '   ' } })).toMatchObject({
      wounds: 3, dedication: { dedicated: false, favored: 0, other: 0 },
    });
    expect(attackProfile(healthy(), weapons.mace, { magic: { wounds: 2, dedicationTarget: 'меч' } })).toMatchObject({
      wounds: 1, dedication: { dedicated: false, baseB: 0 },
    });
    // The dedication option does nothing to a weapon that is not dedicated.
    expect(attackProfile(healthy(), weapons.mace, { dedication: 'favored' })).toMatchObject({
      wounds: 1, dedication: { dedicated: false, context: 'favored', favored: 0, other: 0 },
    });
  });

  it('stacks training, enchantment and dedication in one profile', () => {
    const magic = { enchanted: true, attack: 1, wounds: 3, dedicationTarget: 'меч' };
    const base = attackProfile(healthy(), weapons.mace, { training: { mace: 1 }, magic });
    expect(base).toMatchObject({
      modifier: 2, wounds: 4, advantages: true,
      dedication: { dedicated: true, baseB: 3, favored: 6, other: 2 },
    });
    expect(attackProfile(healthy(), weapons.mace, { training: { mace: 1 }, magic, dedication: 'favored' }).wounds).toBe(7);
  });

  it('penalises distance: medium −1, far −2', () => {
    expect(attackProfile(healthy(), weapons.longbow, { range: 'medium' })).toMatchObject({ rangePenalty: -1, modifier: -3, defenseContext: 'ranged' });
    expect(attackProfile(healthy(), weapons.longbow, { range: 'far' })).toMatchObject({ rangePenalty: -2, modifier: -4 });
    expect(attackProfile(healthy(), weapons.crossbow, { range: 'far' })).toMatchObject({ rangePenalty: -2, modifier: -3, defenseContext: 'ranged' });
    expect(attackProfile(healthy(), weapons.dagger, { throwing: true, range: 'medium' })).toMatchObject({
      skill: 'throw-dagger', rangePenalty: -1, modifier: -2, defenseContext: 'ranged',
    });
  });

  it('falls back to the unarmed course for a weapon without training', () => {
    const fists: PsiuWeapon = { id: 'fists' };
    expect(attackProfile(healthy(), fists)).toMatchObject({ skill: 'unarmed', training: -1, modifier: -1 });
    expect(attackProfile(healthy(), fists, { training: { unarmed: 1 } })).toMatchObject({ modifier: 1, advantages: true });
    // Throwing a weapon without any course keeps the reference's bare prefix.
    expect(attackProfile(healthy(), fists, { throwing: true })).toMatchObject({
      skill: 'throw-', training: -1, modifier: -1, defenseContext: 'ranged',
    });
  });

  it('reads a thrown bow as a thrown weapon: no wound doubling, helmet still applies', () => {
    expect(attackProfile(healthy(), weapons.longbow, { throwing: true })).toMatchObject({
      skill: 'throw-longbow', wounds: 1, defenseContext: 'ranged', modifier: -2,
    });
    expect(attackProfile(healthy(), weapons.longbow, { throwing: true, closedHelmet: true, armorGuard: true })).toMatchObject({
      helmet: -1, modifier: -3,
    });
  });

});

describe('weaponRangeProfiles', () => {
  it('reports the catalog meters and the penalty of each zone', () => {
    expect(weaponRangeProfiles(healthy(), weapons.javelins, { throwing: true })).toEqual([
      { zone: 'close', meters: 10, penalty: 0, modifier: -1, defenseContext: 'ranged' },
      { zone: 'medium', meters: 20, penalty: -1, modifier: -2, defenseContext: 'ranged' },
      { zone: 'far', meters: 30, penalty: -2, modifier: -3, defenseContext: 'ranged' },
    ]);
    expect(weaponRangeProfiles(healthy(), weapons.mace)[0]).toMatchObject({ meters: null, penalty: 0, modifier: -1 });
    expect(weaponRangeProfiles(healthy(), weapons.longbow).map((x) => x.meters)).toEqual([60, 120, 240]);
    // Fewer catalog meters than zones: the missing zones report null, never a wrong distance.
    const short: PsiuWeapon = { id: 'handaxe', grade: 0, ranges: [10] };
    expect(weaponRangeProfiles(healthy(), short).map((x) => [x.zone, x.meters, x.modifier])).toEqual([
      ['close', 10, -1], ['medium', null, -1], ['far', null, -1],
    ]);
  });
});

describe('weaponUse', () => {
  it('throws a javelin by default and keeps the thrown course', () => {
    const use = weaponUse(healthy(), weapons.javelins);
    expect(use).toMatchObject({
      mode: 'throw', range: 'close', throwable: true, ranged: true,
      profile: { skill: 'throw-javelin', training: -1, modifier: -1 },
    });
    const trained = weaponUse(healthy(), weapons.javelins, { training: { 'throw-javelin': 1 } });
    expect(trained.profile).toMatchObject({ training: 1, modifier: 1 });
    expect(trained.rangeProfiles.map((x) => [x.meters, x.penalty, x.modifier])).toEqual([[10, 0, 1], [20, -1, 0], [30, -2, -1]]);
  });

  it('lets training decide between throwing and melee, and the caller override it', () => {
    // Both courses untrained: neither beats the other, melee wins.
    expect(weaponUse(healthy(), weapons.spear).mode).toBe('melee');
    expect(weaponUse(healthy(), weapons.spear, { training: { 'throw-spear': 1 } })).toMatchObject({
      mode: 'throw', profile: { skill: 'throw-spear', training: 1, modifier: 1 },
    });
    // Melee training beats the −1 throwing course.
    const meleeTrained = weaponUse(healthy(), weapons.spear, { training: { spear: 1 } });
    expect(meleeTrained).toMatchObject({ mode: 'melee', profile: { skill: 'spear', training: 1, modifier: 1 } });
    expect(meleeTrained.rangeProfiles.map((x) => x.modifier)).toEqual([1, 1, 1]);
    // An explicit melee mode on a throwing weapon.
    const forced = weaponUse(healthy(), weapons.javelins, { training: { 'throw-javelin': 1 }, mode: 'melee' });
    expect(forced).toMatchObject({ mode: 'melee', ranged: false, profile: { skill: 'javelin', training: -1, modifier: -1 } });
  });

  it('keeps melee weapons melee and ranged weapons ranged', () => {
    const mace = weaponUse(healthy(), weapons.mace);
    expect(mace).toMatchObject({ mode: 'melee', throwable: false, ranged: false, profile: { modifier: -1 } });
    expect(mace.rangeProfiles.map((x) => x.meters)).toEqual([null, null, null]);
    const bow = weaponUse(healthy(), weapons.longbow);
    expect(bow).toMatchObject({ mode: 'ranged', throwable: false, ranged: true, profile: { modifier: -2 } });
    expect(weaponUse(healthy(), weapons.polearm)).toMatchObject({ mode: 'melee', throwable: false });
    // A ranged weapon ignores the mode: it is never thrown or held melee.
    expect(weaponUse(healthy(), weapons.longbow, { mode: 'melee' })).toMatchObject({ mode: 'ranged', ranged: true });
    // An explicit throw on an untrained throwing weapon.
    expect(weaponUse(healthy(), weapons.javelins, { mode: 'throw' })).toMatchObject({ mode: 'throw', ranged: true });
    // Ranges without a single meter leave nothing to throw.
    const noRanges: PsiuWeapon = { id: 'spear', grade: 1, ranges: [], training: 'spear' };
    expect(weaponUse(healthy(), noRanges)).toMatchObject({ mode: 'melee', throwable: false, ranged: false });
  });

  it('passes the fight context into the profile of weaponUse', () => {
    expect(weaponUse(healthy(), weapons.mace, { targetArmor: 'superheavy' }).profile).toMatchObject({
      heavy: true, defenseContext: 'heavy',
    });
    const dedicated = weaponUse(healthy(), weapons.mace, {
      magic: { enchanted: true, wounds: 2, dedicationTarget: 'меч' }, dedication: 'favored',
    });
    expect(dedicated.profile).toMatchObject({ wounds: 5, dedication: { dedicated: true, context: 'favored' } });
  });

  it('treats the chosen distance as a preference only', () => {
    const use = weaponUse(healthy(), weapons.javelins, { training: { 'throw-javelin': 1 }, range: 'medium' });
    expect(use.range).toBe('medium');
    expect(use.profile).toMatchObject({ rangePenalty: 0, modifier: 1 });
  });

  it('throws the handaxe and dagger when their throwing course is trained', () => {
    expect(weaponUse(healthy(), weapons.handaxe).mode).toBe('melee');
    expect(weaponUse(healthy(), weapons.handaxe, { training: { 'throw-handaxe': 1 } })).toMatchObject({
      mode: 'throw', profile: { skill: 'throw-handaxe', training: 1, modifier: 1 },
    });
    expect(weaponUse(healthy(), weapons.dagger)).toMatchObject({ mode: 'melee', throwable: true });
  });
});

describe('weapon facts', () => {
  it('dedicatedWeaponBonus doubles the favored Б and halves the rest', () => {
    expect([
      dedicatedWeaponBonus(2, true), dedicatedWeaponBonus(2, false),
      dedicatedWeaponBonus(3, true), dedicatedWeaponBonus(3, false),
      dedicatedWeaponBonus(0, false), dedicatedWeaponBonus(0, true),
      dedicatedWeaponBonus(-1, true), dedicatedWeaponBonus(5, false),
      dedicatedWeaponBonus(1, true), dedicatedWeaponBonus(1, false),
      dedicatedWeaponBonus(2.5, false),
      dedicatedWeaponBonus(Number.NaN, true),
      dedicatedWeaponBonus(Number.POSITIVE_INFINITY, false),
    ]).toEqual([4, 1, 6, 2, 0, 0, 0, 3, 2, 1, 2, 0, 0]);
  });

  it('strengthCategory follows the measured grades', () => {
    expect(strengthCategory(4)).toBe(0);
    expect(strengthCategory(7)).toBe(1);
    expect(strengthCategory(10)).toBe(2);
  });

  it('weaponHoldsTwoHands reads the catalog and the held-in-two-hands input', () => {
    expect(weaponHoldsTwoHands(weapons.greatsword)).toBe(true);
    expect(weaponHoldsTwoHands(weapons.mace)).toBe(false);
    expect(weaponHoldsTwoHands(weapons.mace, true)).toBe(true);
    expect(weaponHoldsTwoHands(weapons.bastard)).toBe(false);
    expect(weaponHoldsTwoHands(weapons.bastard, true)).toBe(true);
  });

  it('«считается тяжёлым» covers grade 2, two-handed specials and superheavy targets', () => {
    expect(countsAsHeavyMelee(weapons.mace)).toBe(false);
    expect(countsAsHeavyMelee(weapons.mace, { targetArmor: 'superheavy' })).toBe(true);
    expect(countsAsHeavyMelee(weapons.mace, { targetArmor: 'heavy' })).toBe(false);
    expect(countsAsHeavyMelee(weapons.mace, { targetArmor: null })).toBe(false);
    expect(countsAsHeavyMelee(weapons.warhammer)).toBe(true);
    expect(countsAsHeavyMelee(weapons.polearm)).toBe(true);
    expect(countsAsHeavyMelee(weapons.greataxe)).toBe(true);
    expect(countsAsHeavyMelee(weapons.club)).toBe(false);
    expect(countsAsHeavyMelee(weapons.bastard)).toBe(false);
    expect(countsAsHeavyMelee(weapons.bastard, { twoHands: true })).toBe(true);
    expect(countsAsHeavyMelee(weapons.bastard, { twoHands: false })).toBe(false);
    expect(countsAsHeavyMelee(weapons.javelins, { throwing: true })).toBe(false);
    expect(countsAsHeavyMelee(weapons.longbow)).toBe(false);
  });

  it('piercing belongs to ranged weapons that are not thrown', () => {
    expect(isPiercingRanged(weapons.longbow)).toBe(true);
    expect(isPiercingRanged(weapons.longbow, { throwing: true })).toBe(false);
    expect(isPiercingRanged(weapons.crossbow)).toBe(true);
    expect(isPiercingRanged(weapons.sling)).toBe(false);
    expect(isPiercingRanged(weapons.mace)).toBe(false);
    expect(isPiercingRanged(weapons.javelins)).toBe(false);
  });

  it('weaponDefenseContext names the defense each weapon provokes', () => {
    expect(weaponDefenseContext(weapons.mace)).toBe('melee');
    expect(weaponDefenseContext(weapons.mace, { targetArmor: 'superheavy' })).toBe('heavy');
    expect(weaponDefenseContext(weapons.warhammer)).toBe('heavy');
    expect(weaponDefenseContext(weapons.greatsword)).toBe('heavy');
    expect(weaponDefenseContext(weapons.bastard, { twoHands: true })).toBe('heavy');
    expect(weaponDefenseContext(weapons.club)).toBe('melee');
    expect(weaponDefenseContext(weapons.longbow)).toBe('piercing-close');
    expect(weaponDefenseContext(weapons.longbow, { range: 'medium' })).toBe('ranged');
    expect(weaponDefenseContext(weapons.longbow, { range: 'far' })).toBe('ranged');
    expect(weaponDefenseContext(weapons.crossbow, { range: 'far' })).toBe('ranged');
    expect(weaponDefenseContext(weapons.sling)).toBe('ranged');
    expect(weaponDefenseContext(weapons.javelins, { throwing: true })).toBe('ranged');
    expect(weaponDefenseContext(weapons.spear, { throwing: true })).toBe('ranged');
    expect(weaponDefenseContext(weapons.dagger, { throwing: true, range: 'medium' })).toBe('ranged');
    // A thrown bow loses its piercing context and becomes an ordinary ranged weapon.
    expect(weaponDefenseContext(weapons.longbow, { throwing: true })).toBe('ranged');
  });
});