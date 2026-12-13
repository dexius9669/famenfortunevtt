import { describe, expect, it } from 'vitest';
import { collectionResources, legacyCollectionResources, mapResources } from '../../../src/app/resources/collectionResources';
import { parseResourceDefinitions } from '../../../src/app/resources/resourceDefinitions';
import { BUILT_IN_SYSTEM_PRESETS } from '../../../src/app/gameSystems/builtInPresets';
import { PSIU_STRESS_RESOURCE, PSIU_WOUNDS_RESOURCE } from '../../../src/app/gameSystems/presets/psiu';
import { parseCollectionFile } from '../../../src/app/services/library/collectionFile';
import { withPsiuCollectionDefaults } from '../../../src/app/psiu/compatibility';

describe('legacyCollectionResources', () => {
  it('takes the recorded preset first', () => {
    const keys = legacyCollectionResources({ systemPresetId: 'builtin:cairn' }, BUILT_IN_SYSTEM_PRESETS).map((d) => d.key);
    expect(keys).toEqual(['hp', 'str']);
  });

  it('drops broken definitions when a collection index is loaded', () => {
    expect(parseResourceDefinitions([{ key: 'hp', name: 'HP', field: 'hp', direction: 'drains', color: '#22c55e', visibleToPlayers: true }, { key: 'hp', name: 'Dup' }, null]).map((d) => d.key)).toEqual(['hp']);
  });

  it('adds the secondary bar the old default widgets switched on', () => {
    expect(legacyCollectionResources({ defaultWidgets: { hpBar: true, stressBar: true } }, []).map((d) => d.key)).toEqual(['hp', 'stress']);
    expect(legacyCollectionResources({ defaultWidgets: { initiativeTracker: true } }, []).map((d) => d.key)).toEqual(['hp']);
    expect(legacyCollectionResources({}, []).map((d) => d.key)).toEqual(['hp']);
  });

  it('keeps hit points where the old HP bar was switched off: Edit token and the DM screen still showed them', () => {
    expect(legacyCollectionResources({ defaultWidgets: { hpBar: false, stressBar: true } }, []).map((d) => d.key)).toEqual(['hp', 'stress']);
    expect(legacyCollectionResources({ systemPresetId: 'builtin:dnd5e', defaultWidgets: { hpBar: false } }, BUILT_IN_SYSTEM_PRESETS).map((d) => d.key)).toEqual(['hp']);
  });

  it('keeps the bars the collection itself switched on or off, whatever its preset lists', () => {
    const keys = (systemPresetId: string, defaultWidgets: Record<string, boolean>): string[] =>
      legacyCollectionResources({ systemPresetId, defaultWidgets }, BUILT_IN_SYSTEM_PRESETS).map((d) => d.key);
    expect(keys('builtin:coc7e', { hpBar: true, stressBar: true })).toEqual(['hp', 'stress']);
    expect(keys('builtin:daggerheart', { hpBar: true, stressBar: false })).toEqual(['hp']);
    expect(keys('builtin:cairn', { hpBar: true })).toEqual(['hp', 'str']);
  });

  it('adds the secondary bar a scene shows, though the collection never switched it on', () => {
    const names = (settings: Parameters<typeof legacyCollectionResources>[0]): string[] =>
      legacyCollectionResources(settings, BUILT_IN_SYSTEM_PRESETS, true).map((d) => d.name);
    expect(names({ systemPresetId: 'builtin:dnd5e', defaultWidgets: { hpBar: true } })).toEqual(['HP', 'Secondary resource']);
    expect(names({ defaultWidgets: { hpBar: true, stressBar: false } })).toEqual(['HP', 'Secondary resource']);
    // The preset names it
    expect(names({ systemPresetId: 'builtin:daggerheart', defaultWidgets: { hpBar: true, stressBar: false } })).toEqual(['HP', 'Stress']);
  });

  it('calls the secondary bar what the old settings called it, and keeps its key', () => {
    const [, secondary] = legacyCollectionResources({ defaultWidgets: { stressBar: true } }, []);
    expect(secondary).toMatchObject({ key: 'stress', name: 'Secondary resource', field: 'stress', direction: 'fills' });
  });

  it('reads a collection that never stored resources the same way', () => {
    expect(collectionResources({ conditions: [], systemPresetId: 'builtin:daggerheart' }).map((d) => d.key)).toEqual(['hp', 'stress']);
    expect(collectionResources({ conditions: [] }).map((d) => d.key)).toEqual(['hp']);
    expect(collectionResources({ conditions: [], resources: [] })).toEqual([]);
  });

  it('adds the PSIU resource behaviour to a collection saved before 0.4, idempotently', () => {
    const withoutBehaviour = (definition: typeof PSIU_WOUNDS_RESOURCE) => {
      const copy = { ...definition };
      delete copy.fractional;
      delete copy.keepsOverflow;
      delete copy.zeroIsLimit;
      return copy;
    };
    const old = [
      withoutBehaviour(PSIU_WOUNDS_RESOURCE),
      withoutBehaviour(PSIU_STRESS_RESOURCE),
      { key: 'luck', name: 'Удача', field: 'luck', direction: 'drains' as const, color: '#22c55e', visibleToPlayers: false },
    ];
    const once = collectionResources({ conditions: [], systemPresetId: 'builtin:psiu', resources: old });
    expect(once.slice(0, 2)).toMatchObject([
      { key: 'wounds', fractional: true, keepsOverflow: true, zeroIsLimit: true },
      { key: 'stress', keepsOverflow: true, zeroIsLimit: true },
    ]);
    expect(once[2]).toEqual(old[2]);
    const twice = collectionResources({ conditions: [], systemPresetId: 'builtin:psiu', resources: once });
    expect(twice).toEqual(once);
    expect(old[0]).not.toHaveProperty('fractional');
  });

  it('keeps parseCollectionFile() lossless, then upgrades PSIU settings outside the parser', () => {
    const oldResources = [PSIU_WOUNDS_RESOURCE, PSIU_STRESS_RESOURCE].map((definition) => {
      const copy = { ...definition };
      delete copy.fractional;
      delete copy.keepsOverflow;
      delete copy.zeroIsLimit;
      return copy;
    });
    const futureResource = { ...oldResources[0]!, futureResourceField: 'kept' };
    const text = JSON.stringify({
      format: 1, uid: 'uid', version: 1, tags: {}, createdAt: 1, modifiedAt: 1, futureTopField: 'kept',
      settings: {
        conditions: [{ id: 'psiu-ослабление', name: 'Ослабление', color: '#b45309' }],
        systemPresetId: 'builtin:psiu',
        gridDefaults: { unitType: 'meters', unitDistance: 1.5, measurementMode: 'metric' },
        resources: [futureResource, oldResources[1]!],
        futureSettingField: 'kept',
      },
    });
    const parsed = parseCollectionFile(text, 'PSIU Test');
    expect(parsed?.value).toMatchObject({ futureTopField: 'kept' });
    expect((parsed?.value.settings as unknown as Record<string, unknown>).futureSettingField).toBe('kept');
    expect(parsed?.value.settings.resources).toEqual([futureResource, oldResources[1]]);
    expect(parsed?.value.settings.resources?.[0]).not.toHaveProperty('fractional');

    const upgraded = withPsiuCollectionDefaults(parsed!.value.settings);
    expect(upgraded.resources).toMatchObject([
      { key: 'wounds', fractional: true, keepsOverflow: true, zeroIsLimit: true, futureResourceField: 'kept' },
      { key: 'stress', keepsOverflow: true, zeroIsLimit: true },
    ]);
    expect((upgraded as unknown as Record<string, unknown>).futureSettingField).toBe('kept');
    expect(upgraded.conditions.map((condition) => condition.id)).toEqual([
      'psiu-ослабление', 'psiu-невосприимчивость-к-ослаблению',
    ]);
  });

  it('never reads more resources than a token shows, wherever the settings came from', () => {
    const seven = ['hp', 'str', 'ammo', 'luck', 'mana', 'grit', 'fuel'].map((key) => ({ key, name: key, field: key, direction: 'drains' as const, color: '#22c55e', visibleToPlayers: false }));
    expect(collectionResources({ conditions: [], resources: seven }).map((d) => d.key)).toEqual(['hp', 'str', 'ammo', 'luck', 'mana', 'grit']);
  });

  it('gives a map outside every collection the two bars every map had', () => {
    const assets = { getCollectionForMap: () => null, getCollectionSettings: () => ({ conditions: [] }), playedSystem: () => null };
    expect(mapResources(assets, 'maps/old cave.atlasmap').map((d) => d.name)).toEqual(['HP', 'Secondary resource']);
    expect(mapResources(assets, null).map((d) => d.name)).toEqual(['HP', 'Secondary resource']);
  });

  it('reads a collection\'s map as HP alone while the index does not know the collection yet', () => {
    const assets = { getCollectionForMap: () => null, getCollectionSettings: () => ({ conditions: [] }), playedSystem: () => null };
    expect(mapResources(assets, 'atlas-vtt/collections/Own/scenes/Cave.atlasmap').map((d) => d.name)).toEqual(['HP']);
  });
});
