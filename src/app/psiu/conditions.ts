// SPDX-License-Identifier: AGPL-3.0-only

/** The native PSIU condition markers and the one derived marker Atlas adds without storing it. */

import type { ResourceHolder } from '../resources/resourceTypes';
import type { TokenConditionState } from '../utils/conditionValues';
import { PSIU_WEAKENING_IMMUNITY_CONDITION_ID } from '../gameSystems/psiuConditionMarkers';

export {
  PSIU_WEAKENING_IMMUNITY_CONDITION,
  PSIU_WEAKENING_IMMUNITY_CONDITION_ID,
  PSIU_WEAKENING_IMMUNITY_COLOR,
  PSIU_WEAKENING_IMMUNITY_ICON,
  PSIU_WEAKENING_IMMUNITY_NAME,
} from '../gameSystems/psiuConditionMarkers';

/** The stored Ослабление condition; its id is fixed because tokens record it. */
export const PSIU_WEAKENED_CONDITION_ID = 'psiu-ослабление';

/** Whether the token carries the Referee's explicit immunity marker. */
export function weakeningSuppressed(token: TokenConditionState): boolean {
  return token.conditions?.includes(PSIU_WEAKENING_IMMUNITY_CONDITION_ID) === true;
}

/**
 * Whether a living token is weakened from its own wounds: wounded, still below the limit, and no more
 * than a third of the current limit remains. A dead token shows its defeat presentation instead.
 */
export function weakeningApplies(token: TokenConditionState & ResourceHolder): boolean {
  if (weakeningSuppressed(token)) return false;
  const wounds = token.resources?.wounds;
  if (!wounds || wounds.max <= 0 || wounds.current <= 0 || wounds.current >= wounds.max) return false;
  return wounds.max - wounds.current <= Math.ceil(wounds.max / 3);
}
