// SPDX-License-Identifier: AGPL-3.0-only

/** Shared PSIU marker identity: the preset and the plugin-side compatibility code must agree. */

import type { ConditionDefinition } from '../types/collectionSettingsTypes';

export const PSIU_WEAKENING_IMMUNITY_CONDITION_ID = 'psiu-невосприимчивость-к-ослаблению';
export const PSIU_WEAKENING_IMMUNITY_NAME = 'Невосприимчивость к Ослаблению';
export const PSIU_WEAKENING_IMMUNITY_COLOR = '#334155';
export const PSIU_WEAKENING_IMMUNITY_ICON = 'guard' as const;

/** The marker added to PSIU collections and campaign systems saved before 0.4. */
export const PSIU_WEAKENING_IMMUNITY_CONDITION: ConditionDefinition = {
  id: PSIU_WEAKENING_IMMUNITY_CONDITION_ID,
  name: PSIU_WEAKENING_IMMUNITY_NAME,
  color: PSIU_WEAKENING_IMMUNITY_COLOR,
  icon: PSIU_WEAKENING_IMMUNITY_ICON,
};
