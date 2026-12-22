import { describe, expect, it } from 'vitest';
import { projectCharacter } from '../../../src/app/psiu/characterAdapter';
import type { PsiuCharacterSource, PsiuItem } from '../../../src/app/psiu/characterTypes';
import { item, fixture } from './characterFixtures';

/** Expected values re-measured on the XVIII reference engine (`feat/rules-3.3.22-xviii` @ `f385dae`); the fixtures are unchanged, so the projections agree. */
describe('projecting the reference engine fixtures', () => {
  it.each([
    ['albert-v3', 3, 3, null, false, false, 'healthy'],
    ['erzhan-v2', 3, 3, null, false, false, 'healthy'],
  ] as const)('%s projects its recorded wound limit and no invented Stress', (name, limit, initial, stressLimit, hasStress, weakened, health) => {
    const projection = projectCharacter(fixture(name));
    expect(projection).toMatchObject({
      woundLimit: limit, initialWoundLimit: initial, stressLimit, hasStressResource: hasStress, weakened, health,
      wounds: 0, naturalWoundRaised: false, woundAdjustment: 0,
      fatigue: 'rested', fatigueReason: '', foodRate: 'full', waterRate: 'full',
      foodLackHours: 0, waterLackHours: 0, foodDamageApplied: 0, waterDamageApplied: 0,
    });
  });

  it('maguss-v3 projects its sorcery limit and current Stress', () => {
    const projection = projectCharacter(fixture('maguss-v3'));
    expect(projection).toMatchObject({
      woundLimit: 3, initialWoundLimit: 3, stressLimit: 3, hasStressResource: true,
      stress: 1, exhausted: false, weakened: false, health: 'healthy',
    });
  });

  it('refuses a character still in creation: education-derived arts are not materialized', () => {
    const creating = { ...fixture('maguss-v3'), mode: 'creation' as const };
    expect(() => projectCharacter(creating)).toThrow(/заверш|creation|campaign/i);
  });

  it('reads the same real-schema record without writing to it', () => {
    const c = fixture('albert-v3');
    const before = JSON.stringify(c);
    projectCharacter(c);
    expect(JSON.stringify(c)).toBe(before);
  });
});

describe('projecting a changed character', () => {
  it('keeps wounds above a lowered limit and reports weakening and death separately', () => {
    const c = fixture('albert-v3');
    c.vitals.woundAdjustment = -1;
    c.vitals.wounds = 1.5;
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 2, wounds: 1.5, weakened: true, health: 'wounded' });
    c.vitals.woundAdjustment = -3;
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 0, wounds: 1.5, weakened: true, health: 'dead' });
  });

  it('raises a recorded 2 to 3 once, from permanent traits only', () => {
    const c: PsiuCharacterSource = {
      ...fixture('albert-v3'),
      traits: {
        ...fixture('albert-v3').traits,
        base: { ...fixture('albert-v3').traits.base, strength: 5, health: 4, dexterity: 7 },
        permanent: { ...fixture('albert-v3').traits.permanent, strength: 0, health: 0, dexterity: 0 },
        temporary: { ...fixture('albert-v3').traits.temporary, strength: 10 },
        ageLoss: { ...fixture('albert-v3').traits.ageLoss, strength: 0, health: 0, dexterity: 0 },
      },
      vitals: { ...fixture('albert-v3').vitals, initialWoundLimit: 2, naturalRaised: false },
    };
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 2, canRaiseNaturalWoundLimit: false });
    c.traits.permanent.strength = 1;
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 2, canRaiseNaturalWoundLimit: true });
    c.vitals.naturalRaised = true;
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 3, naturalWoundRaised: true, canRaiseNaturalWoundLimit: false });
  });

  it('sums acquired arts, effective increases and adjustment, and ignores pending ones', () => {
    const c = fixture('maguss-v3');
    c.magic.arts = [...c.magic.arts, { id: 'fae', initialLimit: 5, acquiredMind: 12 }];
    c.magic.increases = [
      { amount: 3, effective: true },
      { amount: 3, effective: false },
    ];
    c.magic.adjustment = 1;
    expect(projectCharacter(c)).toMatchObject({ stressLimit: 9, stress: 1 });
    c.magic.strain = 9;
    expect(projectCharacter(c)).toMatchObject({ stressLimit: 9, stress: 9, exhausted: true, health: 'healthy' });
  });

  it('preserves the exceptional life-savior health state in the contract', () => {
    // The XVIII engine reads the sword only while its magic is enchanted.
    const savior: PsiuItem = item({ name: 'Спаситель жизни', magic: { enchanted: true, gift: 'Спаситель жизни' } });
    const saved: PsiuCharacterSource = {
      ...fixture('albert-v3'),
      vitals: { ...fixture('albert-v3').vitals, wounds: 3, lifeSaviorTriggered: true },
      items: [...fixture('albert-v3').items, savior],
    };
    expect(projectCharacter(saved)).toMatchObject({ health: 'life-savior-incapacitated', lifeSaviorTriggered: true });
    const without: PsiuCharacterSource = { ...saved, items: fixture('albert-v3').items };
    expect(projectCharacter(without)).toMatchObject({ health: 'dead', lifeSaviorTriggered: true });
  });

  it('follows the character engine when an enchanted magic item recalculates the limits', () => {
    const c = fixture('maguss-v3');
    const yellow = item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } });
    const projection = projectCharacter({ ...c, items: [...c.items, yellow], vitals: { ...c.vitals, wounds: 2 } });
    expect(projection).toMatchObject({ woundLimit: 5, stressLimit: 5, health: 'wounded', weakened: false });
    const plain = item({ name: 'Жёлтый', magic: { effectId: 'Жёлтый', activeMode: 'yellow' } });
    expect(projectCharacter({ ...c, items: [...c.items, plain] })).toMatchObject({ woundLimit: 3, stressLimit: 3 });
  });

  it('projects the fatigue and provision state without confusing it with strain exhaustion', () => {
    const c = fixture('maguss-v3');
    c.vitals.fatigue = 'tired';
    c.vitals.fatigueReason = 'Долгий путь';
    c.vitals.foodRate = 'half';
    const projection = projectCharacter(c);
    expect(projection).toMatchObject({ fatigue: 'tired', fatigueReason: 'Долгий путь', foodRate: 'half', exhausted: false });
    c.magic.strain = 3;
    expect(projectCharacter(c)).toMatchObject({ exhausted: true, fatigue: 'tired' });
  });

  it('hides the weakening from the projection while a berserk condition is active', () => {
    const c = fixture('albert-v3');
    c.vitals.woundAdjustment = -1;
    c.vitals.wounds = 1;
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 2, weakened: true });
    c.vitals.conditions = [{ active: true, kind: 'berserk' }];
    expect(projectCharacter(c)).toMatchObject({ woundLimit: 2, weakened: false });
  });
});

describe('projecting a record saved before the XVIII vitals fields', () => {
  it('projects an older record with the engine defaults', () => {
    const reference = fixture('albert-v3');
    const legacy: PsiuCharacterSource = {
      mode: 'campaign',
      traits: reference.traits,
      vitals: {
        initialWoundLimit: 3,
        naturalRaised: false,
        woundAdjustment: 0,
        wounds: 0,
        lifeSaviorTriggered: false,
        dead: false,
      },
      magic: reference.magic,
      items: reference.items,
    };
    const projection = projectCharacter(legacy);
    expect(projection).toMatchObject({
      woundLimit: 3, health: 'healthy', weakened: false,
      fatigue: 'rested', fatigueReason: '', foodRate: 'full', waterRate: 'full',
      foodLackHours: 0, waterLackHours: 0, foodDamageApplied: 0, waterDamageApplied: 0,
    });
  });
});
