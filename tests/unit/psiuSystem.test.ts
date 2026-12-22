import { describe, expect, it } from 'vitest';
import { BUILT_IN_DICE_SETS, PSIU_DICE_SET_ID } from '../../src/app/gameSystems/builtInDiceSets';
import { BUILT_IN_SYSTEM_PRESETS } from '../../src/app/gameSystems/builtInPresets';
import { PSIU, PSIU_CONDITIONS, PSIU_STRESS_RESOURCE, PSIU_WOUNDS_RESOURCE } from '../../src/app/gameSystems/presets/psiu';
import { findDiceSet } from '../../src/app/gameSystems/diceSetResolution';
import { rollingRules, sameRolling } from '../../src/app/gameSystems/diceSets';
import { parseSystemRules } from '../../src/app/gameSystems/presetValidation';
import { findActivePreset, rulesOfPreset, sameSystemRules } from '../../src/app/gameSystems/systemRules';
import { formatDistance, resolveMeasurementSettings } from '../../src/app/grid/measurementFormat';
import { isDefeated } from '../../src/app/resources/resourceValues';
import { startingResources } from '../../src/app/resources/statblockResourceValues';
import { visibleResources } from '../../src/app/resources/visibleResources';
import { meaningsOf } from '../../src/app/statblocks/resolve/fieldMeanings';
import { BUILT_IN_TEMPLATES } from '../../src/app/statblocks/presets';
import { PSIU_CREATURE } from '../../src/app/statblocks/presets/psiu';
import { statblockSpeeds } from '../../src/app/creatures/statblockSpeeds';
import { getDiceCrit } from '../../src/app/tools/diceCrit';
import type { GridState } from '../../src/app/types/gridTypes';
import type { ResourceDefinition } from '../../src/app/resources/resourceTypes';

const PRESET = BUILT_IN_SYSTEM_PRESETS.find((preset) => preset.id === 'builtin:psiu')!;
const RESOURCES: readonly ResourceDefinition[] = PRESET.rules.resources!;
const MEANINGS = meaningsOf(PSIU_CREATURE.template.fields);

describe('the PSIU preset', () => {
  it('is registered beside the other built-in systems under its stable id', () => {
    expect(PRESET).toBe(PSIU);
    expect(PRESET.name).toBe('Поиски Славы и Удачи');
    expect(PRESET.builtIn).toBe(true);
    expect(BUILT_IN_SYSTEM_PRESETS).toContain(PRESET);
    expect(PRESET.rules.statblockRoles).toEqual([{ id: 'creature', name: 'Существо', templateId: 'builtin:psiu-creature' }]);
  });

  it('rolls 2к6 with no critical rule, no advantage and no exploding dice', () => {
    expect(PRESET.rules.dice).toEqual({ defaultRoll: '2d6', crit: 'none' });
    expect(PRESET.rules.diceSetId).toBe(PSIU_DICE_SET_ID);
    const set = findDiceSet([], PSIU_DICE_SET_ID)!;
    expect(set.name).toBe('2к6');
    expect(set.advantage).toBeUndefined();
    expect(set.disadvantage).toBeUndefined();
    expect(set.explode).toBeUndefined();
    expect(sameRolling(set, rollingRules(PRESET.rules.dice!))).toBe(true);
    expect(BUILT_IN_DICE_SETS.filter((builtIn) => builtIn.id === PSIU_DICE_SET_ID)).toHaveLength(1);
    expect(getDiceCrit([{ value: 6, max: 6 }, { value: 6, max: 6 }], PRESET.rules.dice!)).toBeNull();
    expect(getDiceCrit([{ value: 1, max: 6 }, { value: 1, max: 6 }], PRESET.rules.dice!)).toBeNull();
  });

  it('measures in metres, one close-combat square to ordinary melee reach, and lets a scene set 25 m cells', () => {
    expect(PRESET.rules.gridDefaults).toMatchObject({
      unitType: 'meters', unitDistance: 1.5, measurementMode: 'metric', diagonalRule: 'euclidean', abstractRangeBands: [],
    });
    const settings = resolveMeasurementSettings(PRESET.rules.gridDefaults, null);
    expect(formatDistance(1, settings)).toBe('1.5m');
    expect(formatDistance(8, settings)).toBe('12m');
    const wilderness = resolveMeasurementSettings(PRESET.rules.gridDefaults, { unitDistanceOverride: 25 } as GridState);
    expect(formatDistance(1, wilderness)).toBe('25m');
    expect(PRESET.rules.movement).toMatchObject({ speed: 12, countPerTurn: true });
    expect(PRESET.rules.movement?.steps.map((step) => [step.name, step.multiple])).toEqual([['Передвижение', 1], ['Бег', 2]]);
  });

  it('reads a creature speed written in metres per round', () => {
    const settings = resolveMeasurementSettings(PRESET.rules.gridDefaults, null);
    expect(statblockSpeeds({ speed: '12 м (бег 24 м)' }, MEANINGS, settings)).toEqual([
      { name: null, speed: 12 }, { name: 'бег', speed: 24 },
    ]);
  });

  it('names the rulebook conditions and one explicit immunity marker, with stable ids and existing icons', () => {
    expect(PSIU_CONDITIONS.map((condition) => condition.name)).toEqual([
      'Ослабление', 'Утомление', 'Изнурение', 'Паника', 'Оглушение', 'Потеря сознания', 'Паралич', 'Слепота',
      'Ярость берсерка',
      'Невосприимчивость к Ослаблению',
    ]);
    expect(PSIU_CONDITIONS.map((condition) => condition.id)).toEqual([
      'psiu-ослабление', 'psiu-утомление', 'psiu-изнурение', 'psiu-паника', 'psiu-оглушение',
      'psiu-потеря-сознания', 'psiu-паралич', 'psiu-слепота', 'psiu-ярость-берсерка',
      'psiu-невосприимчивость-к-ослаблению',
    ]);
    expect(PSIU_CONDITIONS.find((condition) => condition.name === 'Слепота')?.effect).toBe('blinded');
  });
});

describe('PSIU resources', () => {
  it('count accumulated wounds from zero up to the wound limit, and defeat at it', () => {
    expect(PSIU_WOUNDS_RESOURCE).toMatchObject({
      key: 'wounds', direction: 'fills', field: 'wound_limit', defeatedWhenSpent: true, visibleToPlayers: false,
      fractional: true, keepsOverflow: true, zeroIsLimit: true,
    });
    expect(startingResources({ wound_limit: 4, stress_limit: 12 }, RESOURCES, MEANINGS)).toEqual({
      wounds: { current: 0, max: 4 }, stress: { current: 0, max: 12 },
    });
    expect(isDefeated({ resources: { wounds: { current: 3, max: 4 } } }, RESOURCES)).toBe(false);
    expect(isDefeated({ resources: { wounds: { current: 4, max: 4 } } }, RESOURCES)).toBe(true);
  });

  it('count Stress without defeating the creature at the Предел Напряжения', () => {
    expect(PSIU_STRESS_RESOURCE).toMatchObject({ key: 'stress', direction: 'fills', field: 'stress_limit', visibleToPlayers: false });
    expect(PSIU_STRESS_RESOURCE.defeatedWhenSpent).toBeUndefined();
    expect(isDefeated({ resources: { stress: { current: 12, max: 12 } } }, RESOURCES)).toBe(false);
    expect(isDefeated({ resources: { wounds: { current: 4, max: 4 }, stress: { current: 12, max: 12 } } }, RESOURCES)).toBe(true);
  });

  it('gives no value to a creature whose statblock has no applicable limit', () => {
    expect(startingResources({ wound_limit: 3 }, RESOURCES, MEANINGS)).toEqual({ wounds: { current: 0, max: 3 } });
    expect(startingResources({ stress_limit: 9 }, RESOURCES, MEANINGS)).toEqual({ stress: { current: 0, max: 9 } });
    expect(startingResources({ name: 'Гоблин' }, RESOURCES, MEANINGS)).toEqual({});
  });

  it('keeps a fractional maximum the statblock states, rather than rounding it', () => {
    expect(startingResources({ wound_limit: 3.5 }, RESOURCES, MEANINGS)).toEqual({ wounds: { current: 0, max: 3.5 } });
  });

  it('hides both resources from players at large by default while their owner still sees them', () => {
    const token = { side: 'opponents', resources: { wounds: { current: 2, max: 4 }, stress: { current: 5, max: 12 } } };
    expect(visibleResources(token, RESOURCES, 'player')).toEqual([]);
    expect(visibleResources(token, RESOURCES, 'dm').map(({ definition }) => definition.key)).toEqual(['wounds', 'stress']);
    expect(visibleResources(token, RESOURCES, 'owner').map(({ definition }) => definition.key)).toEqual(['wounds', 'stress']);
  });
});

describe('the PSIU creature template', () => {
  const template = PSIU_CREATURE.template;
  const field = (key: string) => template.fields.find((candidate) => candidate.key === key);

  it('is registered as a built-in under its stable id', () => {
    expect(PSIU_CREATURE.id).toBe('builtin:psiu-creature');
    expect(BUILT_IN_TEMPLATES).toContain(PSIU_CREATURE);
    expect(template.source).toBeUndefined();
  });

  it('binds the resources to the fields the template defines', () => {
    expect(field('wound_limit')).toMatchObject({ type: 'number', label: 'Предел ранений' });
    expect(field('stress_limit')).toMatchObject({ type: 'number', label: 'Предел Напряжения' });
    for (const resource of RESOURCES) expect(field(resource.field), resource.key).toBeDefined();
  });

  it('keeps an attack or defence modifier apart from its target number', () => {
    expect(field('attack_roll')).toMatchObject({ type: 'number', label: 'БА' });
    expect(field('defense_roll')).toMatchObject({ type: 'number', label: 'БЗ' });
    expect(field('attack_roll')?.prompt).toContain('8+');
    expect(field('defense_roll')?.prompt).toContain('9+');
    const signed = template.layout.blocks.flatMap((block) => (block.type === 'row' ? block.blocks : [block]))
      .filter((block) => block.type === 'stat' && (block.field === 'attack_roll' || block.field === 'defense_roll'))
      .map((block) => block.type === 'stat' && block.display);
    expect(signed).toEqual(['signed', 'signed']);
  });

  it('keeps the attacks, morale, speed and special abilities of Appendix I, and no D&D fields', () => {
    expect(field('attacks')).toMatchObject({ type: 'text', label: 'Атаки' });
    expect(field('morale')).toMatchObject({ type: 'text', label: 'Мораль' });
    expect(field('speed')).toMatchObject({ type: 'text', label: 'Скорость', meaning: 'speed' });
    expect(field('traits')).toMatchObject({ type: 'entries', label: 'Особые способности' });
    for (const forbidden of ['xp', 'level', 'cr', 'ac']) expect(template.fields.map((candidate) => candidate.key)).not.toContain(forbidden);
  });

  it('shows the wound limit as boxes and Stress as a gauge, bound to their resources', () => {
    const tracks = template.layout.blocks.filter((block) => block.type === 'track');
    expect(tracks.map((block) => block.type === 'track' && [block.field, block.resource, block.counts])).toEqual([
      ['wound_limit', 'wounds', 'up'], ['stress_limit', 'stress', 'up'],
    ]);
  });
});

describe('PSIU rules through Atlas storage', () => {
  it('read back from stored collection rules without changing the system', () => {
    const stored = parseSystemRules(JSON.parse(JSON.stringify(PSIU.rules)) as unknown);
    expect(stored).not.toBeNull();
    expect(sameSystemRules(PSIU.rules, stored!)).toBe(true);
  });

  it('apply to a collection and are recognised as the preset it names', () => {
    const rules = rulesOfPreset(PSIU);
    expect(sameSystemRules(PSIU.rules, rules)).toBe(true);
    expect(findActivePreset(BUILT_IN_SYSTEM_PRESETS, PSIU.id, rules)?.id).toBe(PSIU.id);
  });

  it('leave the other systems\' primary resources as they were', () => {
    for (const preset of BUILT_IN_SYSTEM_PRESETS.filter((candidate) => candidate.id !== PSIU.id)) {
      expect(preset.rules.resources?.find((resource) => resource.key === 'hp'), preset.name).toBeDefined();
    }
  });
});
