import { BUILT_IN_SYSTEM_PRESETS } from '../gameSystems/builtInPresets';
import { rulesForMap, type RulesLookup } from '../gameSystems/mapRules';
import type { CollectionSettings } from '../types/collectionSettingsTypes';
import type { SystemPreset } from '../types/systemPresetTypes';
import { HP_RESOURCE, withLegacyBars } from './resourceDefinitions';
import { MAX_RESOURCES, type ResourceDefinition } from './resourceTypes';

const BEHAVIOUR_FLAGS = ['fractional', 'keepsOverflow', 'zeroIsLimit'] as const;

/**
 * A stored definition with the behaviour its built-in system added after the collection was saved.
 * Only `true` flags are added; names, colours, sockets, visibility and every other value stay as the
 * user set them, so running this again changes nothing.
 */
export function withBuiltInResourceDefaults(
  resources: readonly ResourceDefinition[],
  systemPresetId: string | undefined,
  presets: readonly SystemPreset[] = BUILT_IN_SYSTEM_PRESETS,
): ResourceDefinition[] {
  const preset = presets.find((candidate) => candidate.id === systemPresetId);
  if (!preset?.rules.resources) return resources as ResourceDefinition[];
  const builtIn = new Map(preset.rules.resources.map((resource) => [resource.key, resource]));
  let changed = false;
  const next = resources.map((resource) => {
    if (!resource || typeof resource !== 'object') return resource;
    const source = builtIn.get(resource.key);
    // A resource renamed or repointed by the user is not the built-in definition any more
    if (!source || source.field !== resource.field || source.direction !== resource.direction) return resource;
    let upgraded = resource;
    for (const flag of BEHAVIOUR_FLAGS) {
      if (source[flag] === true && resource[flag] !== true) {
        upgraded = { ...upgraded, [flag]: true };
        changed = true;
      }
    }
    return upgraded;
  });
  return changed ? next : resources as ResourceDefinition[];
}

/**
 * The resources of a collection. One saved before resources existed reads as its
 * preset's with the secondary bar its default widgets switched on, until
 * `storeLegacyResources` has looked at its scenes and stored the list.
 */
export function collectionResources(
  settings: Pick<CollectionSettings, 'resources' | 'defaultWidgets' | 'systemPresetId'>,
): ResourceDefinition[] {
  const stored = settings.resources ?? legacyCollectionResources(settings, BUILT_IN_SYSTEM_PRESETS);
  // Capped here too: settings can arrive without passing the index's parser (an import in this session)
  return withBuiltInResourceDefaults(stored, settings.systemPresetId).slice(0, MAX_RESOURCES);
}

/**
 * Definitions for a collection saved before resources existed: its recorded
 * preset's (HP without one), with the secondary bar the collection's own default
 * widgets switched on or off, or one of its scenes shows (`usedInScenes`).
 */
export function legacyCollectionResources(
  settings: Pick<CollectionSettings, 'defaultWidgets' | 'systemPresetId'>,
  presets: readonly SystemPreset[],
  usedInScenes = false,
): ResourceDefinition[] {
  const preset = presets.find((p) => p.id === settings.systemPresetId);
  const resources = preset?.rules.resources ? structuredClone(preset.rules.resources) : [{ ...HP_RESOURCE }];
  return withLegacyBars(resources, settings.defaultWidgets, usedInScenes);
}

/**
 * The resources tokens on a map track: those of its rules (the played campaign's system, else its
 * collection's). A map outside every collection keeps the two bars every map had, each shown by the
 * map's own switch. A map in a collection the index does not know (yet) tracks HP.
 */
export function mapResources(lookup: RulesLookup, mapPath: string | null | undefined): ResourceDefinition[] {
  const { source, settings } = rulesForMap(lookup, mapPath);
  if (settings) return collectionResources(settings);
  const outsideCollections = source.kind === 'none' && source.outsideCollections;
  return outsideCollections ? withLegacyBars([{ ...HP_RESOURCE }], undefined, true) : [{ ...HP_RESOURCE }];
}
