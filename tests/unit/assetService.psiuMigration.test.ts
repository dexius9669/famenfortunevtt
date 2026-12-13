import { beforeEach, describe, expect, it } from 'vitest';
import { AssetService } from '../../src/app/services/AssetService';
import { createInMemoryApp, type InMemoryApp } from '../mocks/inMemoryVault';

const METADATA_PATH = 'atlas-vtt/.atlas-data/assets-metadata.json';
const COLLECTION = 'PSIU Test';

function seeded(): InMemoryApp {
  return createInMemoryApp({
    folders: ['atlas-vtt/collections'],
    files: {
      [METADATA_PATH]: JSON.stringify({
        defaultCollectionId: COLLECTION,
        collections: {
          [COLLECTION]: {
            id: COLLECTION, uid: 'psiu-legacy', version: 1, name: COLLECTION, tags: {}, createdAt: 1, modifiedAt: 1,
            settings: {
              systemPresetId: 'builtin:psiu',
              conditions: [{ id: 'psiu-ослабление', name: 'Ослабление', color: '#b45309' }],
              gridDefaults: { unitType: 'meters', unitDistance: 1.5, measurementMode: 'metric' },
              resources: [
                {
                  key: 'wounds', name: 'Ранения', field: 'wound_limit', direction: 'fills', color: '#dc2626',
                  visibleToPlayers: false, futureResourceField: 'kept',
                },
                { key: 'stress', name: 'Напряжение', field: 'stress_limit', direction: 'fills', color: '#a855f7', visibleToPlayers: false },
              ],
            },
          },
        },
        assets: {},
        version: 2,
      }),
    },
  });
}

const resourcesOf = (vault: InMemoryApp): Array<Record<string, unknown>> =>
  JSON.parse(vault.files.get(METADATA_PATH)!).collections[COLLECTION].settings.resources;

describe('the cached index migration', () => {
  beforeEach(() => { AssetService.resetInstance(); });

  it('keeps unknown resource fields through migration, save, restart and another save', async () => {
    const vault = seeded();
    let service = AssetService.getInstance(vault.app as any);
    await service.initialize();
    await service.updateCollectionSettings(COLLECTION, {});
    expect(resourcesOf(vault)[0]).toMatchObject({
      key: 'wounds', fractional: true, keepsOverflow: true, zeroIsLimit: true, futureResourceField: 'kept',
    });

    AssetService.resetInstance();
    service = AssetService.getInstance(vault.app as any);
    await service.initialize();
    await service.updateCollectionSettings(COLLECTION, {});
    expect(resourcesOf(vault)[0]).toMatchObject({
      key: 'wounds', fractional: true, keepsOverflow: true, zeroIsLimit: true, futureResourceField: 'kept',
    });
  });
});
