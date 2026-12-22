// SPDX-License-Identifier: AGPL-3.0-only

/**
 * «Поиски Славы и Удачи» (PSIU). The book measures in real distances: a
 * wilderness tactical square is 25 m and a wilderness hex is 1 × 1 km, so a
 * collection's default square is the ordinary melee reach of 1.5 m and a scene
 * sets its own distance per cell where it maps a wargame table (25 m) instead.
 * Range bands (Рядом, Близко, Неподалёку, Далеко) are scene guidance, not a
 * collection-wide abstract mode.
 */

import { PSIU_WEAKENING_IMMUNITY_COLOR, PSIU_WEAKENING_IMMUNITY_ICON, PSIU_WEAKENING_IMMUNITY_NAME } from '../psiuConditionMarkers';
import type { ResourceDefinition } from '../../resources/resourceTypes';
import type { SystemPreset } from '../../types/systemPresetTypes';
import { PSIU_DICE_SET_ID } from '../builtInDiceSets';
import { builtInPresetId, conditionsOf } from './presetHelpers';

/** Statblock fields the wound and stress resources read their maximum from. */
export const PSIU_WOUND_LIMIT_FIELD = 'wound_limit';
export const PSIU_STRESS_LIMIT_FIELD = 'stress_limit';

/** Accumulated wounds: 0 at the start, the creature's wound limit at defeat. */
export const PSIU_WOUNDS_RESOURCE: ResourceDefinition = {
  key: 'wounds',
  name: 'Ранения',
  field: PSIU_WOUND_LIMIT_FIELD,
  direction: 'fills',
  color: '#dc2626',
  defeatedWhenSpent: true,
  // Wounds may be fractional, already-taken wounds survive a lower limit, and a limit of 0 still means death.
  fractional: true,
  keepsOverflow: true,
  zeroIsLimit: true,
  visibleToPlayers: false,
};

/** Accumulated Stress: 0 at the start, the Предел Напряжения at exhaustion, never at defeat. */
export const PSIU_STRESS_RESOURCE: ResourceDefinition = {
  key: 'stress',
  name: 'Напряжение',
  field: PSIU_STRESS_LIMIT_FIELD,
  direction: 'fills',
  color: '#a855f7',
  // Stress gathered before a lower Предел Напряжения is kept; the limit itself never marks defeat.
  keepsOverflow: true,
  zeroIsLimit: true,
  visibleToPlayers: false,
};

/**
 * The states the rules name for play at the table. Effects its magic engine
 * will eventually compute (Напряжение, Ослабление thresholds, recovery) are
 * markers only here.
 */
export const PSIU_CONDITIONS = conditionsOf('psiu', [
  { name: 'Ослабление', color: '#b45309', icon: 'cracked-shield' },
  { name: 'Утомление', color: '#78716c', icon: 'tired-eye' },
  { name: 'Изнурение', color: '#57534e', icon: 'falling' },
  { name: 'Паника', color: '#7c3aed', icon: 'terror' },
  { name: 'Оглушение', color: '#f59e0b', icon: 'knocked-out-stars' },
  { name: 'Потеря сознания', color: '#1e3a8a', icon: 'sleepy' },
  { name: 'Паралич', color: '#38bdf8', icon: 'frozen-body' },
  { name: 'Слепота', color: '#475569', icon: 'blindfold', effect: 'blinded' },
  // The book's berserk rage (Паника result 5 or called on purpose): it ignores Ослабление and doubles melee wounds; those effects arrive with the combat engine, the marker is set by hand for now.
  { name: 'Ярость берсерка', color: '#b91c1c', icon: 'flame' },
  // A table marker for a bestiary immunity, not a PSIU condition: it suppresses the derived Ослабление badge.
  { name: PSIU_WEAKENING_IMMUNITY_NAME, color: PSIU_WEAKENING_IMMUNITY_COLOR, icon: PSIU_WEAKENING_IMMUNITY_ICON },
]);

export const PSIU: SystemPreset = {
  id: builtInPresetId('psiu'),
  name: 'Поиски Славы и Удачи',
  builtIn: true,
  rules: {
    gridDefaults: {
      unitType: 'meters',
      unitDistance: 1.5,
      measurementMode: 'metric',
      // The book gives real distances, not square counts: the ruler measures the straight line.
      diagonalRule: 'euclidean',
      abstractRangeBands: [],
    },
    // A round of about six seconds: a person walks 12 m or runs 24 m.
    movement: {
      steps: [{ name: 'Передвижение', multiple: 1, color: '#22c55e' }, { name: 'Бег', multiple: 2, color: '#f59e0b' }],
      countPerTurn: true,
      speed: 12,
    },
    // A general 2d6 check has no critical result: double six and double one matter on attack rolls only.
    dice: { defaultRoll: '2d6', crit: 'none' },
    diceSetId: PSIU_DICE_SET_ID,
    // PSIU declares a whole round and resolves it in four phases; Atlas has no such tracker yet, so the preset names no initiative rules. The collection keeps the default tracker, which a PSIU fight leaves closed (documented in docs/psiu/SYSTEM_PRESET.md).
    conditions: PSIU_CONDITIONS,
    resources: [{ ...PSIU_WOUNDS_RESOURCE }, { ...PSIU_STRESS_RESOURCE }],
    statblockRoles: [{ id: 'creature', name: 'Существо', templateId: 'builtin:psiu-creature' }],
  },
};
