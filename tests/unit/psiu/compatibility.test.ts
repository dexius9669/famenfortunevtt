import { describe, expect, it } from 'vitest';
import { Component } from 'obsidian';
import { withPsiuCampaignDefaults, withPsiuCollectionDefaults } from '../../../src/app/psiu/compatibility';
import { PSIU_WEAKENING_IMMUNITY_CONDITION_ID } from '../../../src/app/psiu/conditions';
import { registerPsiuCampaignUpgrade, upgradePsiuCampaignSystems } from '../../../src/app/campaigns/psiuCampaignUpgrade';
import type { CollectionSettings } from '../../../src/app/types/collectionSettingsTypes';
import { PSIU_STRESS_RESOURCE, PSIU_WOUNDS_RESOURCE } from '../../../src/app/gameSystems/presets/psiu';
import { memoryCampaigns } from '../../mocks/memoryCampaigns';

const oldCollection = (): CollectionSettings => {
  const resources = [PSIU_WOUNDS_RESOURCE, PSIU_STRESS_RESOURCE].map((definition) => {
    const copy = { ...definition };
    delete copy.fractional;
    delete copy.keepsOverflow;
    delete copy.zeroIsLimit;
    return copy;
  });
  return {
    conditions: [{ id: 'homebrew-condition', name: 'Домашнее условие', color: '#123456' }],
    systemPresetId: 'builtin:psiu',
    gridDefaults: { unitType: 'meters', unitDistance: 1.5, measurementMode: 'metric' },
    resources,
  };
};

describe('PSIU settings saved before 0.4', () => {
  it('adds the immunity marker to a collection, keeping existing conditions and settings', () => {
    const old = oldCollection();
    const once = withPsiuCollectionDefaults(old);
    expect(once.conditions.map((condition) => condition.id)).toEqual(['homebrew-condition', PSIU_WEAKENING_IMMUNITY_CONDITION_ID]);
    expect(once.conditions[0]).toBe(old.conditions[0]);
    expect(once.gridDefaults).toBe(old.gridDefaults);
    expect(once.resources).toMatchObject([
      { key: 'wounds', fractional: true, keepsOverflow: true, zeroIsLimit: true },
      { key: 'stress', keepsOverflow: true, zeroIsLimit: true },
    ]);
    expect(withPsiuCollectionDefaults(once)).toBe(once);
  });

  it('leaves another game system and an already marked campaign untouched', () => {
    const others = { ...oldCollection(), systemPresetId: 'builtin:dnd5e' };
    expect(withPsiuCollectionDefaults(others)).toBe(others);
    const marked = {
      systemPresetId: 'builtin:psiu',
      conditions: [{ id: PSIU_WEAKENING_IMMUNITY_CONDITION_ID, name: 'Невосприимчивость к Ослаблению', color: '#334155' }],
      futureField: 'kept',
    };
    expect(withPsiuCampaignDefaults(marked)).toBe(marked);
  });

  it('upgrades old PSIU campaigns once, preserving conditions, ids, unknown fields and other campaigns', () => {
    const oldSystem = {
      systemPresetId: 'builtin:psiu',
      conditions: [{ id: 'psiu-ослабление', name: 'Ослабление', color: '#b45309' }],
      futureSystemField: 'kept',
      resources: [PSIU_WOUNDS_RESOURCE],
    };
    const storage = memoryCampaigns([
      { id: 'psiu-legacy', name: 'PSIU Legacy', createdAt: 1, system: oldSystem },
      { id: 'other', name: 'Other', createdAt: 2, system: { systemPresetId: 'builtin:dnd5e', conditions: [], future: 'kept' } },
      { id: 'newer', name: 'Newer', createdAt: 3, format: 2, system: oldSystem },
    ]);
    expect(upgradePsiuCampaignSystems(storage)).toBe(1);
    const [legacy] = storage.entries();
    expect(legacy?.system).toMatchObject({
      systemPresetId: 'builtin:psiu',
      futureSystemField: 'kept',
      conditions: [
        { id: 'psiu-ослабление' },
        { id: PSIU_WEAKENING_IMMUNITY_CONDITION_ID },
      ],
    });
    expect(storage.entries()[2]?.system).toEqual(oldSystem);
    expect(upgradePsiuCampaignSystems(storage)).toBe(0);
  });

  it('hooks the upgrade into campaign changes, and the plugin lifecycle takes the hook back', () => {
    const storage = memoryCampaigns([
      { id: 'psiu-legacy', name: 'PSIU Legacy', createdAt: 1, system: { systemPresetId: 'builtin:psiu', conditions: [] } },
    ]);
    const plugin = new Component();
    const hooked = registerPsiuCampaignUpgrade(plugin, storage);
    expect(hooked).toBe(storage);
    storage.update('psiu-legacy', (entry) => ({ ...entry, name: 'PSIU Legacy, renamed' }));
    expect(storage.entries()[0]?.system).toMatchObject({
      systemPresetId: 'builtin:psiu',
      conditions: [{ id: PSIU_WEAKENING_IMMUNITY_CONDITION_ID }],
    });
    plugin.unload();
    storage.update('psiu-legacy', (entry) => ({ ...entry, system: { ...entry.system, conditions: [] } }));
    expect(storage.entries()[0]?.system?.conditions).toEqual([]);
  });
});
