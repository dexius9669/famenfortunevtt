import { describe, expect, it } from 'vitest';
import { clampValue, clampValueFor, defeatTest, defeatedResources, holdsValue, isDefeated, isSpent, resourceUpdate, restedResources, startingValue, withCurrent } from '../../../src/app/resources/resourceValues';
import type { ResourceDefinition } from '../../../src/app/resources/resourceTypes';
import { ARMOR, HP, STR, STRESS } from '../../mocks/resourceFixtures';

const drains: ResourceDefinition = { key: 'hp', name: 'HP', field: 'hp', direction: 'drains', color: '#22c55e', defeatedWhenSpent: true, visibleToPlayers: true };
const fills: ResourceDefinition = { ...drains, key: 'stress', name: 'Stress', field: 'stress', direction: 'fills', defeatedWhenSpent: false };

describe('resource values', () => {
  it('starts draining resources full and filling resources empty', () => {
    expect(startingValue(drains, 8)).toEqual({ current: 8, max: 8 });
    expect(startingValue(fills, 6)).toEqual({ current: 0, max: 6 });
  });

  it('clamps current into 0..max', () => {
    expect(clampValue({ current: 12, max: 8 })).toEqual({ current: 8, max: 8 });
    expect(clampValue({ current: -3, max: 8 })).toEqual({ current: 0, max: 8 });
    expect(withCurrent({ current: 4, max: 8 }, 9)).toEqual({ current: 8, max: 8 });
  });

  it('is spent at 0 when draining and at max when filling', () => {
    expect(isSpent(drains, { current: 0, max: 8 })).toBe(true);
    expect(isSpent(drains, { current: 1, max: 8 })).toBe(false);
    expect(isSpent(fills, { current: 6, max: 6 })).toBe(true);
    expect(isSpent(fills, { current: 0, max: 6 })).toBe(false);
  });

  it('never counts a resource without a maximum as spent', () => {
    expect(isSpent(drains, { current: 0, max: 0 })).toBe(false);
  });

  it('counts a zero limit as spent where the resource says zero is a limit', () => {
    const wounds: ResourceDefinition = { ...fills, key: 'wounds', zeroIsLimit: true, keepsOverflow: true, defeatedWhenSpent: true };
    expect(holdsValue(wounds, { current: 0, max: 0 })).toBe(true);
    expect(isSpent(wounds, { current: 0, max: 0 })).toBe(true);
    expect(isDefeated({ resources: { wounds: { current: 1.5, max: 0 } } }, [wounds])).toBe(true);
  });

  it('keeps current above the maximum only where the resource says so', () => {
    const wounds: ResourceDefinition = { ...fills, key: 'wounds', keepsOverflow: true };
    expect(withCurrent({ current: 4, max: 4 }, 5, true)).toEqual({ current: 5, max: 4 });
    expect(withCurrent({ current: 4, max: 4 }, 5)).toEqual({ current: 4, max: 4 });
    expect(clampValueFor(wounds, { current: 4.5, max: 3 })).toEqual({ current: 4.5, max: 3 });
    expect(clampValueFor(fills, { current: 4.5, max: 3 })).toEqual({ current: 3, max: 3 });
  });

  it('caches zero-limit defeat apart from an ordinary maximum, in either registration order', () => {
    const ordinary: ResourceDefinition = { ...fills, key: 'wounds', defeatedWhenSpent: true };
    const zero: ResourceDefinition = { ...ordinary, zeroIsLimit: true };
    const token = { resources: { wounds: { current: 0, max: 0 } } };
    const first = defeatTest([ordinary])!;
    const second = defeatTest([zero])!;
    expect(first(token)).toBe(false);
    expect(second(token)).toBe(true);
    expect(defeatTest([ordinary])).toBe(first);
    expect(defeatTest([zero])).toBe(second);
  });

  it('marks a token defeated when a defeating resource is spent', () => {
    expect(isDefeated({ resources: { hp: { current: 0, max: 8 } } }, [drains, fills])).toBe(true);
    expect(isDefeated({ resources: { stress: { current: 6, max: 6 } } }, [drains, fills])).toBe(false);
    expect(isDefeated({}, [drains])).toBe(false);
  });

  it('keeps a wound above a lower hand-set maximum, and clamps every other resource', () => {
    const wounds: ResourceDefinition = { ...fills, key: 'wounds', keepsOverflow: true };
    expect(resourceUpdate({ resources: { wounds: { current: 4, max: 4 } } }, 'wounds', { current: 4, max: 2 }, true, wounds))
      .toEqual({ resources: { wounds: { current: 4, max: 2 } }, overriddenMax: ['wounds'] });
    expect(resourceUpdate({ resources: { hp: { current: 5, max: 8 } } }, 'hp', { current: 5, max: 3 }, true))
      .toEqual({ resources: { hp: { current: 3, max: 3 } }, overriddenMax: ['hp'] });
  });

  it('records a hand-set maximum once and keeps other values', () => {
    const token = { resources: { hp: { current: 5, max: 8 }, str: { current: 12, max: 12 } }, overriddenMax: ['str'] };
    expect(resourceUpdate(token, 'hp', { current: 5, max: 10 }, true)).toEqual({
      resources: { hp: { current: 5, max: 10 }, str: { current: 12, max: 12 } },
      overriddenMax: ['str', 'hp'],
    });
    expect(resourceUpdate(token, 'hp', { current: 3, max: 8 }, false)).toEqual({
      resources: { hp: { current: 3, max: 8 }, str: { current: 12, max: 12 } },
    });
  });

  it('kills a token by spending every resource that defeats it', () => {
    const token = { resources: { hp: { current: 5, max: 8 }, stress: { current: 2, max: 6 }, mana: { current: 1, max: 4 } } };
    expect(defeatedResources(token, [drains, fills])).toEqual({ hp: { current: 0, max: 8 }, stress: { current: 2, max: 6 }, mana: { current: 1, max: 4 } });
    const marked = { ...fills, key: 'hp', defeatedWhenSpent: true };
    expect(defeatedResources({ resources: { hp: { current: 1, max: 6 } } }, [marked])).toEqual({ hp: { current: 6, max: 6 } });
  });

  it('rests a token by returning every defined resource to its start', () => {
    const token = { resources: { hp: { current: 1, max: 8 }, stress: { current: 5, max: 6 }, mana: { current: 1, max: 4 } } };
    expect(restedResources(token, [drains, fills])).toEqual({ hp: { current: 8, max: 8 }, stress: { current: 0, max: 6 }, mana: { current: 1, max: 4 } });
  });

  it('leaves a token without resources without any', () => {
    expect(defeatedResources({}, [drains])).toBeUndefined();
    expect(restedResources({}, [drains])).toBeUndefined();
  });
});

describe('a static value', () => {
  it('starts at its value and is never spent, whatever a stored flag says', () => {
    expect(startingValue(ARMOR, 15)).toEqual({ current: 15, max: 15 });
    expect(isSpent(ARMOR, { current: 15, max: 15 })).toBe(false);
    expect(isSpent(ARMOR, { current: 0, max: 15 })).toBe(false);
    expect(isDefeated({ resources: { armor: { current: 15, max: 15 } } }, [{ ...ARMOR, defeatedWhenSpent: true }])).toBe(false);
  });
});
