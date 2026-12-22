import { describe, expect, it } from 'vitest';
import { activeItems, activeEmeraldMind, activeYellow, effectiveScores, effectiveScoresWithoutNaturalMaterials, hasSorcery, permanentScores } from '../../../src/app/psiu/characterValues';
import { woundLimit } from '../../../src/app/psiu/health';
import { strainLimit } from '../../../src/app/psiu/stress';
import { item, character } from './characterFixtures';

const sorcery = { id: 'sorcery', initialLimit: 3, acquiredMind: 10 };

/** Expected values measured on the XVIII reference engine (`feat/rules-3.3.22-xviii` @ `f385dae`). */
describe('recorded and effective scores', () => {
  it('counts only owned items on the person and in use', () => {
    const c = character({
      items: [item(), item({ equipped: false }), item({ quantity: 0 }), item({ location: 'container' })],
    });
    expect(activeItems(c)).toHaveLength(1);
  });

  it('adds creation strength training to permanent Strength', () => {
    const c = character({ base: { strength: 5 }, generation: { strengthTraining: { levels: 2 } } });
    expect(permanentScores(c).strength).toBe(7);
    const trained = character({ base: { strength: 5 }, permanent: { strength: 1 }, ageLoss: { strength: 2 }, generation: { strengthTraining: { levels: 1 } } });
    expect(permanentScores(trained).strength).toBe(5);
  });

  it('applies only enchanted magic items', () => {
    const ash = character({ base: { strength: 10 }, items: [item({ name: 'Пепел', magic: { enchanted: true, effectId: 'Пепел' } })] });
    expect(effectiveScores(ash).strength).toBe(12);
    const plainAsh = character({ base: { strength: 10 }, items: [item({ name: 'Пепел', magic: { effectId: 'Пепел' } })] });
    expect(effectiveScores(plainAsh).strength).toBe(10);
  });

  it('lifts the trait floor to 12 only for a sorcerer wearing the enchanted Yellow item', () => {
    const sorcerer = character({
      base: { strength: 3, dexterity: 3, health: 3, mind: 3, insight: 3, courage: 3, appearance: 3 },
      arts: [sorcery],
      items: [item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    expect(activeYellow(sorcerer)).toBe(true);
    expect(effectiveScores(sorcerer)).toMatchObject({ strength: 12, health: 12, mind: 12 });
    const plain = character({
      base: { strength: 3 },
      items: [item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    expect(activeYellow(plain)).toBe(false);
    // Measured: without the sorcery art the floor is not lifted at all.
    expect(effectiveScores(plain).strength).toBe(3);
  });

  it('reads the Emerald mind mode only while the item is enchanted', () => {
    const emerald = character({
      base: { mind: 10 },
      items: [item({ name: 'Изумруд', magic: { enchanted: true, effectId: 'Изумруд', activeMode: 'mind' } })],
    });
    expect(activeEmeraldMind(emerald)).toBe(true);
    expect(effectiveScores(emerald).mind).toBe(20);
    const plain = character({
      base: { mind: 10 },
      items: [item({ name: 'Изумруд', magic: { effectId: 'Изумруд', activeMode: 'mind' } })],
    });
    expect(activeEmeraldMind(plain)).toBe(false);
  });

  it('gives the Лунная роза fruit bonuses from permanent traits, and derived limits ignore them', () => {
    // Measured: light fruit lifts Сила and Здоровье by +20% of the permanent values, rounded up;
    // the wound limit stays on the permanent formula because derived limits ignore the bonus.
    const light = character({
      base: { strength: 7, health: 9 },
      vitals: { initialWoundLimit: null },
      items: [item({ catalogId: 'natural:лунная-роза', naturalMode: 'light-fruit' })],
    });
    expect(effectiveScores(light).strength).toBe(9);
    expect(effectiveScores(light).health).toBe(11);
    expect(effectiveScoresWithoutNaturalMaterials(light).strength).toBe(7);
    const byId = character({
      base: { strength: 7, health: 9 },
      items: [item({ naturalMaterialId: 'лунная-роза', naturalMode: 'light-fruit' })],
    });
    expect(effectiveScores(byId).strength).toBe(9);
    const dark = character({
      base: { mind: 10, insight: 5 },
      items: [item({ catalogId: 'natural:лунная-роза', naturalMode: 'dark-fruit' })],
    });
    expect(effectiveScores(dark).mind).toBe(12);
    expect(effectiveScores(dark).insight).toBe(6);
    const unchosen = character({ items: [item({ catalogId: 'natural:лунная-роза' })] });
    expect(effectiveScores(unchosen).strength).toBe(7);
    expect(effectiveScores(unchosen).mind).toBe(7);
  });

  it('keeps derived limits unchanged while the fruit bonus is active', () => {
    // Measured on the engine (f385dae): the bonus lifts effective traits but never the limits —
    // «Предел ранений и Предел Напряжения не изменяются».
    const yellowCase = character({
      base: { strength: 12, dexterity: 12, health: 12, mind: 10 },
      arts: [sorcery],
      items: [item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    const woundBefore = woundLimit(yellowCase);
    const strainBefore = strainLimit(yellowCase);
    expect(woundBefore).toBe(5);
    expect(strainBefore).toBe(5);
    yellowCase.items = [
      ...yellowCase.items,
      item({ catalogId: 'natural:лунная-роза', naturalMode: 'light-fruit' }),
    ];
    expect(effectiveScores(yellowCase).strength).toBeGreaterThan(12);
    expect(woundLimit(yellowCase)).toBe(woundBefore);
    expect(strainLimit(yellowCase)).toBe(strainBefore);

    const emeraldCase = character({
      base: { mind: 5 },
      arts: [sorcery],
      items: [item({ name: 'Изумруд', magic: { enchanted: true, effectId: 'Изумруд', activeMode: 'mind' } })],
    });
    expect(strainLimit(emeraldCase)).toBe(3);
    emeraldCase.items = [
      ...emeraldCase.items,
      item({ catalogId: 'natural:лунная-роза', naturalMode: 'dark-fruit' }),
    ];
    expect(effectiveScores(emeraldCase).mind).toBeGreaterThan(10);
    expect(strainLimit(emeraldCase)).toBe(3);
  });

  it('hasSorcery reads the recorded art', () => {
    expect(hasSorcery(character({ arts: [sorcery] }))).toBe(true);
    expect(hasSorcery(character({ arts: [{ id: 'fae', initialLimit: 3, acquiredMind: 10 }] }))).toBe(false);
    expect(hasSorcery(character())).toBe(false);
  });
});
