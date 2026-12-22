import { readFileSync } from 'node:fs';
import type { PsiuArt, PsiuCharacterSource, PsiuIncrease, PsiuItem, PsiuScores } from '../../../src/app/psiu/characterTypes';

/** All seven traits at one value, then the overrides. */
export function scores(value = 7, overrides: Partial<PsiuScores> = {}): PsiuScores {
  return {
    strength: value, dexterity: value, health: value, mind: value, insight: value, courage: value, appearance: value,
    ...overrides,
  };
}

export interface CharacterPatch {
  mode?: PsiuCharacterSource['mode'];
  base?: Partial<PsiuScores>;
  permanent?: Partial<PsiuScores>;
  temporary?: Partial<PsiuScores>;
  ageLoss?: Partial<PsiuScores>;
  generation?: PsiuCharacterSource['generation'];
  vitals?: Partial<PsiuCharacterSource['vitals']>;
  arts?: readonly PsiuArt[];
  increases?: readonly PsiuIncrease[];
  magicAdjustment?: number;
  strain?: number;
  items?: readonly PsiuItem[];
}

/** A schema-shaped character whose only values are the ones a test states. */
export function character(patch: CharacterPatch = {}): PsiuCharacterSource {
  return {
    mode: patch.mode ?? 'campaign',
    traits: {
      base: scores(7, patch.base),
      permanent: scores(0, patch.permanent),
      temporary: scores(0, patch.temporary),
      ageLoss: scores(0, patch.ageLoss),
    },
    generation: patch.generation,
    vitals: {
      initialWoundLimit: 3,
      naturalRaised: false,
      woundAdjustment: 0,
      wounds: 0,
      lifeSaviorTriggered: false,
      dead: false,
      fatigue: 'rested',
      fatigueReason: '',
      foodLackHours: 0,
      waterLackHours: 0,
      foodRate: 'full',
      waterRate: 'full',
      foodDamageApplied: 0,
      waterDamageApplied: 0,
      conditions: [],
      ...patch.vitals,
    },
    magic: {
      arts: patch.arts ?? [],
      increases: patch.increases ?? [],
      adjustment: patch.magicAdjustment ?? 0,
      strain: patch.strain ?? 0,
    },
    items: patch.items ?? [],
  };
}

export function item(patch: PsiuItem = {}): PsiuItem {
  return { quantity: 1, location: 'self', status: 'owned', equipped: true, ...patch };
}

/** A real exported character from the reference engine's fixture set. */
export function fixture(name: 'albert-v3' | 'erzhan-v2' | 'maguss-v3'): PsiuCharacterSource {
  const raw = JSON.parse(readFileSync(new URL(`../../fixtures/psiu/${name}.json`, import.meta.url), 'utf8')) as {
    character: PsiuCharacterSource;
  };
  return raw.character;
}
