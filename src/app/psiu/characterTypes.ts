// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The part of a PSIU character an Atlas projection reads. It is a contract, not another character model:
 * the character engine validates and owns the full record, and only these fields decide its limits and
 * health. See `docs/psiu/RESOURCE_ADAPTER.md` for the source commit and the copied functions.
 */

export const PSIU_TRAITS = ['strength', 'dexterity', 'health', 'mind', 'insight', 'courage', 'appearance'] as const;

export type PsiuTrait = (typeof PSIU_TRAITS)[number];
export type PsiuScores = Record<PsiuTrait, number>;

export interface PsiuMagicEffect {
  enchanted?: boolean | undefined;
  effectId?: string | undefined;
  activeMode?: string | undefined;
  gift?: string | undefined;
}

export interface PsiuItem {
  name?: string | undefined;
  quantity?: number | undefined;
  location?: string | undefined;
  status?: string | undefined;
  equipped?: boolean | undefined;
  magic?: PsiuMagicEffect | undefined;
}

export interface PsiuArt {
  id: string;
  initialLimit: number;
  acquiredMind: number;
}

export interface PsiuIncrease {
  amount: number;
  effective: boolean;
}

/** The character-mode fields the adapter reads; every other field of the stored record is ignored. */
export interface PsiuCharacterSource {
  mode: 'creation' | 'campaign';
  traits: {
    base: PsiuScores;
    permanent: PsiuScores;
    temporary: PsiuScores;
    ageLoss: PsiuScores;
  };
  vitals: {
    initialWoundLimit: number | null;
    naturalRaised: boolean;
    woundAdjustment: number;
    wounds: number;
    lifeSaviorTriggered: boolean;
    dead: boolean;
  };
  magic: {
    arts: readonly PsiuArt[];
    increases: readonly PsiuIncrease[];
    adjustment: number;
    strain: number;
  };
  items: readonly PsiuItem[];
}

/** The authoritative health state of a PSIU character, as the character engine names it. */
export type PsiuHealthState = 'healthy' | 'wounded' | 'dead' | 'life-savior-incapacitated';

/** What Atlas receives from a PSIU Character this iteration; no field is written back to the character. */
export interface PsiuCharacterProjection {
  woundLimit: number;
  /** The limit recorded at creation, or the formula in creation mode before it is recorded. */
  initialWoundLimit: number;
  naturalWoundRaised: boolean;
  woundAdjustment: number;
  canRaiseNaturalWoundLimit: boolean;
  wounds: number;
  /** Absent when the character has no supernatural art, so Atlas gets no invented Stress limit. */
  stressLimit: number | null;
  hasStressResource: boolean;
  stress: number;
  weakened: boolean;
  health: PsiuHealthState;
  exhausted: boolean;
  dead: boolean;
  lifeSaviorTriggered: boolean;
}
