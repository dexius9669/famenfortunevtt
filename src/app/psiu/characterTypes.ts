// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The part of a PSIU character an Atlas projection reads. It is a contract, not another character model:
 * the character engine validates and owns the full record, and only these fields decide its limits and
 * health. See `docs/psiu/RESOURCE_ADAPTER.md` for the source commit and the copied functions.
 */

export const PSIU_TRAITS = ['strength', 'dexterity', 'health', 'mind', 'insight', 'courage', 'appearance'] as const;

export type PsiuTrait = (typeof PSIU_TRAITS)[number];
export type PsiuScores = Record<PsiuTrait, number>;

/** The Усталость states, as the character engine names them. */
export type PsiuFatigue = 'rested' | 'tired' | 'exhausted';

/** How fully the character eats and drinks. */
export type PsiuProvisionRate = 'full' | 'half' | 'none';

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
  /** The natural-material fields the trait bonus reads; only Лунная роза changes traits. */
  catalogId?: string | undefined;
  naturalMaterialId?: string | undefined;
  naturalAwakened?: boolean | undefined;
  naturalActive?: boolean | undefined;
  naturalMode?: string | undefined;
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

/** One condition of the stored record; the projection reads only whether it is active and its kind. */
export interface PsiuCondition {
  active: boolean;
  kind: string;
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
  /** The creation-time strength training the engine adds to permanent Strength. */
  generation?: { strengthTraining?: { levels?: number } | undefined } | undefined;
  vitals: {
    initialWoundLimit: number | null;
    naturalRaised: boolean;
    woundAdjustment: number;
    wounds: number;
    lifeSaviorTriggered: boolean;
    dead: boolean;
    // Records saved before these fields existed project with the defaults in characterAdapter.ts.
    fatigue?: PsiuFatigue | undefined;
    fatigueReason?: string | undefined;
    foodLackHours?: number | undefined;
    waterLackHours?: number | undefined;
    foodRate?: PsiuProvisionRate | undefined;
    waterRate?: PsiuProvisionRate | undefined;
    foodDamageApplied?: number | undefined;
    waterDamageApplied?: number | undefined;
    conditions?: readonly PsiuCondition[] | undefined;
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
  /** The active Ослабление: the threshold is reached and Ярость берсерка does not suppress it. */
  weakened: boolean;
  health: PsiuHealthState;
  /** Истощение of magic: the strain reached the limit. This is not the body's Усталость. */
  exhausted: boolean;
  /** The body's Усталость, as the character engine names it; independent of the strain above. */
  fatigue: PsiuFatigue;
  fatigueReason: string;
  foodRate: PsiuProvisionRate;
  waterRate: PsiuProvisionRate;
  foodLackHours: number;
  waterLackHours: number;
  foodDamageApplied: number;
  waterDamageApplied: number;
  dead: boolean;
  lifeSaviorTriggered: boolean;
}
