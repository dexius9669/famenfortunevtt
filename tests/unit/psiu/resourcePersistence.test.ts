// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { waitFor } from '@testing-library/react';
import { createInMemoryApp } from '../../mocks/inMemoryVault';
import { createViewAtlasStore } from '../../../src/app/storeFactory';
import { getDataFilePath } from '../../../src/app/utils/dataFileMigration';

describe('PSIU resource persistence', () => {
  it('reopens fractional wounds and values above a lowered limit unchanged', async () => {
    const { app, files } = createInMemoryApp();
    app.vault.getFileByPath = app.vault.getAbstractFileByPath;
    app.vault.getFolderByPath = app.vault.getAbstractFileByPath;
    const path = 'maps/psiu-resources.atlasmap';
    const store = createViewAtlasStore(app, 'psiu-resource-test');
    store.setState({ mapPath: path, mapLoaded: true });
    const resources = { wounds: { current: 1.5, max: 3 }, stress: { current: 5, max: 3 } };
    const overflow = { wounds: { current: 5, max: 2 } };
    const [id, overflowId] = store.getState().addTokens([
      { kind: 'character', x: 10, y: 20, imagePath: 'psiu-creature.png', name: 'Гоблин', resources } as never,
      { kind: 'character', x: 70, y: 20, imagePath: 'psiu-creature.png', name: 'Гоблин 2', resources: overflow } as never,
    ]);

    await (store as typeof store & { flushStorage: () => Promise<void> }).flushStorage();
    await waitFor(() => expect(files.has(getDataFilePath(path))).toBe(true));
    const saved = JSON.parse(files.get(getDataFilePath(path))!);
    expect(saved.state.objects.tokens[id!]).toMatchObject({
      statblockResources: { wounds: resources.wounds },
      stress: resources.stress,
      maxStress: resources.stress.max,
    });
    expect(saved.state.objects.tokens[overflowId!]).toMatchObject({ statblockResources: { wounds: overflow.wounds } });

    const reopened = createViewAtlasStore(app, 'psiu-resource-reopened');
    reopened.getState().setPersistenceEnabled(false);
    reopened.getState().setMapPath(path);
    await reopened.persist.rehydrate();
    expect(reopened.getState().objects.tokens[id!]!.resources).toEqual(resources);
    expect(reopened.getState().objects.tokens[overflowId!]!.resources).toEqual(overflow);
  });
});
