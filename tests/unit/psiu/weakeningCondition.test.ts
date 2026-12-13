import { describe, expect, it } from 'vitest';
import { PSIU_CONDITIONS } from '../../../src/app/gameSystems/presets/psiu';
import { PSIU_WEAKENED_CONDITION_ID, PSIU_WEAKENING_IMMUNITY_CONDITION_ID } from '../../../src/app/psiu/conditions';
import { resolveActiveConditions } from '../../../src/app/utils/activeConditions';

const weakenedOf = (limit: number, current: number, conditions: string[] = []) =>
  resolveActiveConditions({ conditions, resources: { wounds: { current, max: limit } } }, PSIU_CONDITIONS)
    .filter((condition) => condition.id === PSIU_WEAKENED_CONDITION_ID);

describe('the derived Ослабление marker', () => {
  it('appears at the same thresholds as the rules', () => {
    expect(weakenedOf(2, 0)).toEqual([]);
    expect(weakenedOf(2, 1)).toHaveLength(1);
    expect(weakenedOf(3, 1)).toEqual([]);
    expect(weakenedOf(3, 2)).toHaveLength(1);
    expect(weakenedOf(3, 1.5)).toEqual([]);
    expect(weakenedOf(4, 2)).toHaveLength(1);
    expect(weakenedOf(4, 1)).toEqual([]);
  });

  it('is not shown on a dead token: its defeat presentation takes over', () => {
    expect(weakenedOf(2, 2)).toEqual([]);
    expect(weakenedOf(0, 1.5)).toEqual([]);
  });

  it('yields to the Referee immunity marker without touching the marker', () => {
    const shown = resolveActiveConditions(
      { conditions: [PSIU_WEAKENING_IMMUNITY_CONDITION_ID], resources: { wounds: { current: 2, max: 3 } } },
      PSIU_CONDITIONS,
    );
    expect(shown.map((condition) => condition.id)).toEqual([PSIU_WEAKENING_IMMUNITY_CONDITION_ID]);
  });

  it('keeps a manually assigned marker and unrelated conditions, without duplicating it', () => {
    const shown = resolveActiveConditions(
      { conditions: ['psiu-утомление', PSIU_WEAKENED_CONDITION_ID], resources: { wounds: { current: 2, max: 3 } } },
      PSIU_CONDITIONS,
    );
    expect(shown.map((condition) => condition.id)).toEqual(['psiu-утомление', PSIU_WEAKENED_CONDITION_ID]);
  });

  it('adds the marker without storing it and recomputes it after reopening', () => {
    const token = { conditions: ['psiu-утомление'], resources: { wounds: { current: 1, max: 2 } } };
    const before = JSON.stringify(token);
    expect(resolveActiveConditions(token, PSIU_CONDITIONS).map((condition) => condition.id))
      .toEqual(['psiu-утомление', PSIU_WEAKENED_CONDITION_ID]);
    expect(JSON.stringify(token)).toBe(before);
    const reopened = JSON.parse(before) as typeof token;
    expect(resolveActiveConditions(reopened, PSIU_CONDITIONS).map((condition) => condition.id))
      .toEqual(['psiu-утомление', PSIU_WEAKENED_CONDITION_ID]);
  });

  it('leaves tokens of other systems alone', () => {
    const definitions = [{ id: 'frightened', name: 'Frightened', color: '#7c3aed' }];
    expect(resolveActiveConditions({ resources: { wounds: { current: 1, max: 2 } } }, definitions)).toEqual([]);
  });
});
