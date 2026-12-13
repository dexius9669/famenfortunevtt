import type { ResourceDefinition, ResourceHolder, ResourceValue } from './resourceTypes';

export function clampValue(value: ResourceValue): ResourceValue {
  const max = Math.max(0, value.max);
  return { current: Math.max(0, Math.min(max, value.current)), max };
}

/** `clampValue` as the definition counts: a value that keeps overflow may stay above its maximum. */
export function clampValueFor(definition: Pick<ResourceDefinition, 'keepsOverflow'>, value: ResourceValue): ResourceValue {
  return definition.keepsOverflow
    ? { current: Math.max(0, value.current), max: Math.max(0, value.max) }
    : clampValue(value);
}

export function withCurrent(value: ResourceValue, current: number, keepsOverflow = false): ResourceValue {
  const next = Number.isFinite(current) ? current : value.current;
  return clampValueFor({ keepsOverflow }, { current: next, max: value.max });
}

/** `withCurrent` for a resource: a value that keeps overflow is not cut by a lower maximum. */
export function withCurrentFor(definition: Pick<ResourceDefinition, 'keepsOverflow'>, value: ResourceValue, current: number): ResourceValue {
  return withCurrent(value, current, definition.keepsOverflow === true);
}

/**
 * `value` with `amount` added to its current value. Damage already above a lowered maximum stays, but no
 * ordinary step adds more: a step may bring it down through the maximum, never further above it.
 */
export function addToCurrent(definition: Pick<ResourceDefinition, 'keepsOverflow'>, value: ResourceValue, amount: number): ResourceValue {
  const upper = Math.max(value.max, value.current);
  return clampValueFor(definition, { current: Math.min(upper, value.current + amount), max: value.max });
}

/** A fresh value: full when the resource drains (a static value is that number), empty when it fills. */
export function startingValue(definition: ResourceDefinition, max: number): ResourceValue {
  return { current: definition.direction === 'fills' ? 0 : max, max };
}

/**
 * Whether a value is one to show: a static value may be 0 (an armour class), a counting one needs a maximum
 * above 0 unless the resource says a maximum of 0 is a limit of its own.
 */
export function holdsValue(definition: ResourceDefinition, value: ResourceValue): boolean {
  if (definition.direction === 'static') return value.max >= 0;
  return definition.zeroIsLimit === true ? value.max >= 0 : value.max > 0;
}

/** Used up: 0 when draining, full when filling. A value without a maximum is never spent, unless 0 is its limit. */
export function isSpent(definition: ResourceDefinition, value: ResourceValue): boolean {
  if (definition.direction === 'static') return false;
  if (value.max <= 0 && definition.zeroIsLimit !== true) return false;
  return definition.direction === 'drains' ? value.current <= 0 : value.current >= value.max;
}

export function isDefeated(token: ResourceHolder, definitions: readonly ResourceDefinition[]): boolean {
  return definitions.some((definition) => {
    const value = token.resources?.[definition.key];
    return definition.defeatedWhenSpent === true && value !== undefined && isSpent(definition, value);
  });
}

const defeatTests = new Map<string, (token: ResourceHolder) => boolean>();

/**
 * `isDefeated` by `definitions` as one function, or undefined where none defeats a token. Definitions that defeat
 * alike (the same keys and directions) give the same function, so rules that hold it compare by identity.
 */
export function defeatTest(definitions: readonly ResourceDefinition[]): ((token: ResourceHolder) => boolean) | undefined {
  const defeating = definitions.filter((definition) => definition.defeatedWhenSpent === true);
  if (defeating.length === 0) return undefined;
  const key = JSON.stringify(defeating.map(({ key: resource, direction, zeroIsLimit }) =>
    [resource, direction, zeroIsLimit === true]));
  let test = defeatTests.get(key);
  if (!test) defeatTests.set(key, test = (token) => isDefeated(token, defeating));
  return test;
}

/** Whether the token holds a resource that defeats it when spent. */
export function isKillable(token: ResourceHolder, definitions: readonly ResourceDefinition[]): boolean {
  return definitions.some((definition) => definition.defeatedWhenSpent === true && token.resources?.[definition.key] !== undefined);
}

/**
 * The token update that sets one resource, bounded by its definition: a resource that keeps overflow may stand
 * above its maximum. A hand-set maximum is remembered in `overriddenMax`. It carries the whole `resources`
 * record, so `token` is the one the store holds now: one read earlier writes its other values back.
 */
export function resourceUpdate(
  token: ResourceHolder,
  key: string,
  next: ResourceValue,
  maxEdited: boolean,
  definition: Pick<ResourceDefinition, 'keepsOverflow'> = {},
): { resources: Record<string, ResourceValue>; overriddenMax?: string[] } {
  const bounded = clampValueFor(definition, next);
  const resources = { ...token.resources, [key]: bounded };
  const overridden = token.overriddenMax ?? [];
  if (!maxEdited || overridden.includes(key)) return { resources };
  return { resources, overriddenMax: [...overridden, key] };
}

function mapDefined(
  token: ResourceHolder,
  definitions: readonly ResourceDefinition[],
  change: (definition: ResourceDefinition, value: ResourceValue) => ResourceValue,
): Record<string, ResourceValue> | undefined {
  if (!token.resources) return undefined;
  const next = { ...token.resources };
  for (const definition of definitions) {
    const value = next[definition.key];
    if (value) next[definition.key] = change(definition, value);
  }
  return next;
}

/** The token's resources with every one that defeats it spent. */
export function defeatedResources(token: ResourceHolder, definitions: readonly ResourceDefinition[]): Record<string, ResourceValue> | undefined {
  return mapDefined(token, definitions, (definition, value) => (definition.defeatedWhenSpent
    ? { current: definition.direction === 'drains' ? 0 : value.max, max: value.max }
    : value));
}

/** The token's resources with every defined one back at its start: full when draining, empty when filling. */
export function restedResources(token: ResourceHolder, definitions: readonly ResourceDefinition[]): Record<string, ResourceValue> | undefined {
  return mapDefined(token, definitions, (definition, value) => startingValue(definition, value.max));
}
