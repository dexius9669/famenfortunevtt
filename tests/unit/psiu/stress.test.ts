import { describe, expect, it } from 'vitest';
import { exhausted, hasStressResource, initialStrainLimit, strainLimit } from '../../../src/app/psiu/stress';
import { healthStatus } from '../../../src/app/psiu/health';
import { character, item } from './characterFixtures';

const sorcery = { id: 'sorcery', initialLimit: 3, acquiredMind: 10 };

describe('the initial Предел Напряжения', () => {
  it.each([
    [2, 0], [9, 0], [10, 3], [11, 4], [12, 5], [15, 5],
  ])('Mind %s gives %s', (mind, limit) => {
    expect(initialStrainLimit(mind)).toBe(limit);
  });

  it('is recorded when the art is acquired and survives a later Mind change', () => {
    const c = character({ base: { mind: 11 }, arts: [{ ...sorcery, initialLimit: 4, acquiredMind: 11 }] });
    expect(strainLimit(c)).toBe(4);
    c.traits.permanent.mind = -5;
    expect(strainLimit(c)).toBe(4);
  });
});

describe('the current Предел Напряжения', () => {
  it('uses the highest recorded initial limit of several arts, all effective increases and adjustments', () => {
    const c = character({
      base: { mind: 10 },
      arts: [sorcery, { id: 'fae', initialLimit: 5, acquiredMind: 12 }],
      increases: [
        { amount: 3, effective: true },
        { amount: 3, effective: false },
      ],
      magicAdjustment: 1,
    });
    expect(strainLimit(c)).toBe(9);
  });

  it('waits for the full rest before a completed increase is effective', () => {
    const c = character({ arts: [sorcery], increases: [{ amount: 3, effective: false }] });
    expect(strainLimit(c)).toBe(3);
    c.magic.increases[0]!.effective = true;
    expect(strainLimit(c)).toBe(6);
  });

  it('recalculates the initial part from effective Mind only while an enchanted Yellow or Emerald is active', () => {
    // Values measured on the XVIII engine (f385dae): the items must be enchanted to recalculate.
    const emerald = character({
      base: { mind: 10 },
      arts: [sorcery],
      items: [item({ name: 'Изумруд', magic: { enchanted: true, effectId: 'Изумруд', activeMode: 'mind' } })],
    });
    expect(strainLimit(emerald)).toBe(5);
    const emeraldPlain = character({
      base: { mind: 10 },
      arts: [sorcery],
      items: [item({ name: 'Изумруд', magic: { effectId: 'Изумруд', activeMode: 'mind' } })],
    });
    expect(strainLimit(emeraldPlain)).toBe(3);
    const yellow = character({
      base: { mind: 3 },
      arts: [sorcery],
      items: [item({ name: 'Жёлтый', magic: { enchanted: true, effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    expect(strainLimit(yellow)).toBe(5);
    const yellowPlain = character({
      base: { mind: 3 },
      arts: [sorcery],
      items: [item({ name: 'Жёлтый', magic: { effectId: 'Жёлтый', activeMode: 'yellow' } })],
    });
    expect(strainLimit(yellowPlain)).toBe(3);
  });

  it('gives no Stress resource and no limit without an acquired art', () => {
    const c = character({ base: { mind: 12 } });
    expect(hasStressResource(c)).toBe(false);
    expect(strainLimit(c)).toBe(0);
    expect(exhausted(c)).toBe(false);
  });
});

describe('exhaustion', () => {
  it('is exhaustion at the limit, not death or unconsciousness', () => {
    const c = character({ arts: [sorcery], strain: 3, vitals: { wounds: 1 } });
    expect(strainLimit(c)).toBe(3);
    expect(exhausted(c)).toBe(true);
    expect(healthStatus(c)).toBe('wounded');
  });

  it('keeps accumulated Stress above a lowered limit and stays exhausted', () => {
    const c = character({ arts: [sorcery], magicAdjustment: -2, strain: 4 });
    expect(strainLimit(c)).toBe(1);
    expect(exhausted(c)).toBe(true);
    expect(c.magic.strain).toBe(4);
  });
});
