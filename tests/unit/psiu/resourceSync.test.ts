import { describe, expect, it } from 'vitest';
import { PSIU_STRESS_RESOURCE, PSIU_WOUNDS_RESOURCE } from '../../../src/app/gameSystems/presets/psiu';
import { buildResourceEdits } from '../../../src/app/resources/resourceEdits';
import { parseResourceValue } from '../../../src/app/resources/resourceFields';
import { isDefeated, isSpent } from '../../../src/app/resources/resourceValues';
import { startingResources } from '../../../src/app/resources/statblockResourceValues';
import { syncedResources } from '../../../src/app/resources/statblockResourceSync';

const RESOURCES = [PSIU_WOUNDS_RESOURCE, PSIU_STRESS_RESOURCE];

describe('PSIU resources through statblock changes', () => {
  it('keeps taken wounds above a lower wound limit, where an ordinary resource clamps', () => {
    const token = { resources: { wounds: { current: 4, max: 4 }, stress: { current: 5, max: 12 } } };
    expect(syncedResources(token, { wound_limit: 3, stress_limit: 10 }, RESOURCES)).toEqual({
      wounds: { current: 4, max: 3 }, stress: { current: 5, max: 10 },
    });
    const hp = { key: 'hp', name: 'HP', field: 'hp', direction: 'drains' as const, color: '#22c55e', defeatedWhenSpent: true, visibleToPlayers: false };
    expect(syncedResources({ resources: { hp: { current: 5, max: 8 } } }, { hp: 3 }, [hp])).toEqual({ hp: { current: 3, max: 3 } });
  });

  it('keeps accumulated Stress when its limit falls, without defeating the token', () => {
    const next = syncedResources({ resources: { stress: { current: 5, max: 12 } } }, { stress_limit: 3 }, [PSIU_STRESS_RESOURCE]);
    expect(next).toEqual({ stress: { current: 5, max: 3 } });
    expect(isDefeated({ resources: next }, [PSIU_STRESS_RESOURCE])).toBe(false);
  });

  it('reads a limit of zero as a real limit and still defeats at it', () => {
    expect(startingResources({ wound_limit: 0 }, RESOURCES)).toEqual({ wounds: { current: 0, max: 0 } });
    expect(isSpent(PSIU_WOUNDS_RESOURCE, { current: 0, max: 0 })).toBe(true);
    expect(isDefeated({ resources: { wounds: { current: 0, max: 0 } } }, RESOURCES)).toBe(true);
  });

  it('does not invent a resource the statblock does not state', () => {
    expect(startingResources({ name: 'Гоблин' }, RESOURCES)).toEqual({});
  });

  it('keeps a stated current above a stated maximum only for an overflow resource', () => {
    expect(parseResourceValue('5/3', false, true)).toEqual({ current: 5, max: 3 });
    expect(parseResourceValue('5/3')).toEqual({ current: 3, max: 3 });
  });

  it('keeps taken wounds when the maximum is edited by hand', () => {
    const edits = buildResourceEdits(
      { resources: { wounds: { current: 4, max: 4 } } },
      [{ definition: PSIU_WOUNDS_RESOURCE, max: 3 }],
      {},
    );
    expect(edits).toEqual({ resources: { wounds: { current: 4, max: 3 } }, overriddenMax: ['wounds'] });
  });
});
