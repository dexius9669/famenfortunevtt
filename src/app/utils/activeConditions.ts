import type { TokenEntity } from '../types';
import type { ConditionDefinition } from '../types/collectionSettingsTypes';
import { PSIU_WEAKENED_CONDITION_ID, weakeningApplies } from '../psiu/conditions';
import { conditionGlyph, type ConditionGlyph } from './conditionGlyph';
import { conditionLabel, conditionValue, type TokenConditionState } from './conditionValues';

const UNKNOWN_COLOR = 0x808080;

/** A condition active on a token, resolved from its collection's definitions, as its badge shows it. */
export interface ActiveCondition {
  id: string;
  /** "Frightened 2" for a valued condition, the plain name otherwise. */
  name: string;
  /** Badge colour as 0xRRGGBB. */
  color: number;
  glyph: ConditionGlyph;
  /** Number of a valued condition, shown in a pip on the badge. */
  value?: number;
}

/** One definition as the badge on a token shows it. */
function activeCondition(token: TokenConditionState, definition: ConditionDefinition): ActiveCondition {
  const color = Number.parseInt(definition.color.replace('#', ''), 16);
  const value = conditionValue(token, definition.id);
  return {
    id: definition.id,
    name: conditionLabel(definition, value),
    color: Number.isNaN(color) ? UNKNOWN_COLOR : color,
    glyph: conditionGlyph(definition),
    ...(definition.valued && { value }),
  };
}

/**
 * The token's conditions in the order it gained them, skipping any its collection no
 * longer defines. Valued conditions carry their number ("Frightened 2"). A PSIU token
 * also shows Ослабление while its own wound resource says so; that marker is derived,
 * never stored, so a lower limit or a changed wound cannot leave a stale badge.
 */
export function resolveActiveConditions(
  token: TokenConditionState,
  definitions: readonly ConditionDefinition[],
): ActiveCondition[] {
  const byId = new Map(definitions.map((definition) => [definition.id, definition]));
  const active = (token.conditions ?? []).flatMap((id) => {
    const definition = byId.get(id);
    return definition ? [activeCondition(token, definition)] : [];
  });
  const weakened = byId.get(PSIU_WEAKENED_CONDITION_ID);
  if (weakened && !active.some((condition) => condition.id === PSIU_WEAKENED_CONDITION_ID) && weakeningApplies(token)) {
    active.push(activeCondition(token, weakened));
  }
  return active;
}

/**
 * The badges a combatant's card shows: those the map draws on its token. The map draws
 * conditions on creature tokens only (`UIManager`), for the GM and the players alike.
 */
export function combatantConditions(token: TokenEntity | undefined, definitions: readonly ConditionDefinition[]): ActiveCondition[] {
  return token?.kind === 'character' ? resolveActiveConditions(token, definitions) : [];
}
