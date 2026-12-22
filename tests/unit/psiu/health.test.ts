import { describe, expect, it } from 'vitest';
import { berserkActive, canRaiseWounds, healthStatus, lifeSavior, weakened, weakenedActive, woundFormula, woundLimit, woundsWouldKill } from '../../../src/app/psiu/health';
import { item, character } from './characterFixtures';

const sorcery = { id: 'sorcery', initialLimit: 3, acquiredMind: 10 };

describe('the PSIU wound limit', () => {
  it('follows the initial human formula: one wound per 36 weighted points, never below two', () => {
    // Values checked against fame-fortune_charsheet tests/core.test.ts at the reference commit.
    expect(woundFormula(2, 2, 2)).toBe(2);
    expect(woundFormula(11, 9, 8)).toBe(4);
    expect(woundFormula(12, 12, 12)).toBe(5);
  });

  it('keeps the recorded limit when ordinary traits change later', () => {
    const c = character({ base: { strength: 11, health: 9, dexterity: 8 }, vitals: { initialWoundLimit: 4 } });
    expect(woundLimit(c)).toBe(4);
    c.traits.base.strength = 3;
    c.traits.temporary.strength = 5;
    expect(woundLimit(c)).toBe(4);
  });

  it('raises a recorded 2 to 3 once, from permanent traits only', () => {
    const c = character({
      base: { strength: 5, health: 4, dexterity: 7 },
      vitals: { initialWoundLimit: 2 },
    });
    expect(canRaiseWounds(c)).toBe(false);
    c.traits.temporary.strength = 10;
    expect(canRaiseWounds(c)).toBe(false);
    expect(woundLimit(c)).toBe(2);
    c.traits.permanent.strength = 1;
    expect(canRaiseWounds(c)).toBe(true);
    c.vitals.naturalRaised = true;
    expect(woundLimit(c)).toBe(3);
    expect(canRaiseWounds(c)).toBe(false);
  });

  it('does not offer the natural raise outside a campaign or without a recorded initial 2', () => {
    const creation = character({ base: { strength: 12, health: 12, dexterity: 12 }, mode: 'creation', vitals: { initialWoundLimit: 2 } });
    expect(canRaiseWounds(creation)).toBe(false);
    const unrecorded = character({ base: { strength: 12, health: 12, dexterity: 12 }, vitals: { initialWoundLimit: null } });
    expect(canRaiseWounds(unrecorded)).toBe(false);
  });

  it('keeps explicit adjustments, never cuts taken wounds, and lets the limit reach zero', () => {
    const c = character({ vitals: { initialWoundLimit: 3, woundAdjustment: 2, wounds: 1.5 } });
    expect(woundLimit(c)).toBe(5);
    c.vitals.woundAdjustment = -5;
    expect(woundLimit(c)).toBe(0);
    expect(c.vitals.wounds).toBe(1.5);
    expect(healthStatus(c)).toBe('dead');
  });

  it('recalculates from effective scores only for a sorcerer with the enchanted Yellow item', () => {
    // Values measured on the XVIII engine (f385dae): recalculation needs both the sorcery art and an enchanted item.
    const c = character({
      base: { strength: 3, health: 3, dexterity: 3 },
      arts: [sorcery],
      vitals: { initialWoundLimit: 2, naturalRaised: true, woundAdjustment: 1 },
      items: [item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    expect(woundLimit(c)).toBe(6);
    c.items[0]!.magic!.enchanted = false;
    expect(woundLimit(c)).toBe(4);
    const untrained = character({
      base: { strength: 3, health: 3, dexterity: 3 },
      vitals: { initialWoundLimit: 2, naturalRaised: true, woundAdjustment: 1 },
      items: [item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    expect(woundLimit(untrained)).toBe(4);
  });

  it('counts creation strength training as permanent Strength', () => {
    const c = character({
      base: { strength: 5, health: 4, dexterity: 7 },
      vitals: { initialWoundLimit: null },
      generation: { strengthTraining: { levels: 1 } },
    });
    expect(woundLimit(c)).toBe(3);
    const raised = character({
      base: { strength: 5, health: 4, dexterity: 7 },
      vitals: { initialWoundLimit: 2 },
      generation: { strengthTraining: { levels: 1 } },
    });
    expect(canRaiseWounds(raised)).toBe(true);
    expect(woundLimit(raised)).toBe(2);
  });
});

describe('the Ослабление threshold', () => {
  it.each([
    [1, 0, false],
    [2, 0, false],
    [2, 1, true],
    [3, 1, false],
    [3, 2, true],
    [4, 1, false],
    [4, 2, true],
    [3, 1.5, false],
  ])('limit %s with %s wounds is %s', (limit, wounds, expected) => {
    expect(weakened(character({ vitals: { initialWoundLimit: limit, wounds } }))).toBe(expected);
  });

  it('still reports the threshold at or above the limit; death is a separate state', () => {
    const c = character({ vitals: { initialWoundLimit: 4, wounds: 4 } });
    expect(weakened(c)).toBe(true);
    expect(healthStatus(c)).toBe('dead');
  });
});

describe('PSIU health and exceptional survival', () => {
  it('is healthy, wounded or dead from the wounds and the current limit', () => {
    expect(healthStatus(character())).toBe('healthy');
    expect(healthStatus(character({ vitals: { wounds: 1 } }))).toBe('wounded');
    expect(healthStatus(character({ vitals: { wounds: 3 } }))).toBe('dead');
    expect(healthStatus(character({ vitals: { dead: true } }))).toBe('dead');
    expect(healthStatus(character({ vitals: { initialWoundLimit: 0 } }))).toBe('dead');
  });

  it('needs an equipped enchanted Спаситель жизни for the incapacitated state', () => {
    // The XVIII engine reads the sword only while its magic is enchanted.
    const savior = item({ name: 'Спаситель жизни', magic: { enchanted: true, gift: 'Спаситель жизни' } });
    const saved = character({ vitals: { wounds: 3, lifeSaviorTriggered: true }, items: [savior] });
    expect(lifeSavior(saved)).toBe(true);
    expect(healthStatus(saved)).toBe('life-savior-incapacitated');

    const unequipped = character({ vitals: { wounds: 3, lifeSaviorTriggered: true }, items: [{ ...savior, equipped: false }] });
    expect(healthStatus(unequipped)).toBe('dead');
    const gone = character({ vitals: { wounds: 3, lifeSaviorTriggered: true }, items: [{ ...savior, quantity: 0 }] });
    expect(healthStatus(gone)).toBe('dead');
    const plain = character({ vitals: { wounds: 3, lifeSaviorTriggered: true }, items: [item({ name: 'Спаситель жизни', magic: { gift: 'Спаситель жизни' } })] });
    expect(lifeSavior(plain)).toBe(false);
    expect(healthStatus(plain)).toBe('dead');
    const without = character({ vitals: { wounds: 3, lifeSaviorTriggered: true } });
    expect(healthStatus(without)).toBe('dead');
  });

  it('lets a berserk condition suppress the weakening display but not the threshold', () => {
    // Measured on the XVIII engine: Ярость берсерка игнорирует Ослабление.
    const c = character({ vitals: { initialWoundLimit: 2, wounds: 1 } });
    expect(weakened(c)).toBe(true);
    expect(weakenedActive(c)).toBe(true);
    expect(berserkActive(c)).toBe(false);
    c.vitals.conditions = [{ active: true, kind: 'berserk' }];
    expect(weakened(c)).toBe(true);
    expect(weakenedActive(c)).toBe(false);
    expect(berserkActive(c)).toBe(true);
    c.vitals.conditions = [{ active: false, kind: 'berserk' }];
    expect(weakenedActive(c)).toBe(true);
  });

  it('previews whether adding wounds would kill, without changing anything', () => {
    // Measured on the XVIII engine; the preview matches addWounds without mutating the record.
    const c = character({ vitals: { initialWoundLimit: 3, wounds: 2 } });
    expect(woundsWouldKill(c, 1)).toBe(true);
    expect(woundsWouldKill(c, 0)).toBe(false);
    expect(() => woundsWouldKill(c, -1)).toThrow(/неотрицательное/);
    expect(() => woundsWouldKill(c, Number.NaN)).toThrow(/неотрицательное/);
    const saved = character({
      vitals: { initialWoundLimit: 3, wounds: 2 },
      items: [item({ name: 'Спаситель жизни', magic: { enchanted: true, gift: 'Спаситель жизни' } })],
    });
    expect(woundsWouldKill(saved, 1)).toBe(false);
    const triggered = character({
      vitals: { initialWoundLimit: 3, wounds: 1, lifeSaviorTriggered: true },
      items: [item({ name: 'Спаситель жизни', magic: { enchanted: true, gift: 'Спаситель жизни' } })],
    });
    expect(woundsWouldKill(triggered, 1)).toBe(true);
    const zeroLimit = character({ vitals: { initialWoundLimit: 0, wounds: 0 } });
    expect(woundsWouldKill(zeroLimit, 1)).toBe(true);
    const before = JSON.stringify(c);
    woundsWouldKill(c, 1);
    expect(JSON.stringify(c)).toBe(before);
  });
});
