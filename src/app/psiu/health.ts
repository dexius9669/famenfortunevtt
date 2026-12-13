// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Wound limit, Ослабление and health status of a PSIU character. Ported from `fame-fortune_charsheet`
 * `src/engine/core.ts`, `src/engine/health.ts` and `src/engine/equipment.ts` at commit
 * `deda1982aaa2172d40a9b4be2d18c0500a3e3298` (MIT). The rulebook remains authoritative.
 */

import type { PsiuCharacterSource, PsiuHealthState } from './characterTypes';
import { activeItems, activeYellow, effectiveScores, permanentScores, weightedPhysicalScores } from './characterValues';

/** The initial human wound formula: one wound per 36 weighted points, never below two. */
export function woundFormula(strength: number, health: number, dexterity: number): number {
  return Math.max(2, Math.ceil((6 * strength + 4 * health + 3 * dexterity) / 36));
}

/** The recorded initial limit, or the formula the character engine uses before creation records one. */
export function initialWoundLimit(character: PsiuCharacterSource): number {
  const recorded = character.vitals.initialWoundLimit;
  if (recorded !== null) return recorded;
  const scores = permanentScores(character);
  return woundFormula(scores.strength, scores.health, scores.dexterity);
}

/**
 * The current wound limit. Ordinary trait changes never rewrite the recorded limit; the Yellow item
 * recalculates it from effective scores, and the one-time natural raise and explicit adjustment are kept.
 */
export function woundLimit(character: PsiuCharacterSource): number {
  const yellow = activeYellow(character);
  const scores = yellow ? effectiveScores(character) : permanentScores(character);
  const initial = yellow
    ? woundFormula(scores.strength, scores.health, scores.dexterity)
    : initialWoundLimit(character);
  const raised = character.vitals.naturalRaised && !yellow ? 1 : 0;
  return Math.max(0, initial + raised + character.vitals.woundAdjustment);
}

/** The one-time natural raise: campaign mode, a recorded initial limit of 2, and 73 weighted permanent points. */
export function canRaiseWounds(character: PsiuCharacterSource): boolean {
  return character.mode === 'campaign'
    && character.vitals.initialWoundLimit === 2
    && !character.vitals.naturalRaised
    && weightedPhysicalScores(permanentScores(character)) >= 73;
}

/** The general Ослабление threshold: wounded, and no more than a third of the current limit remains, rounded up. */
export function weakened(character: PsiuCharacterSource): boolean {
  const limit = woundLimit(character);
  return character.vitals.wounds > 0 && limit - character.vitals.wounds <= Math.ceil(limit / 3);
}

/** Whether an active magic sword «Спаситель жизни» can prevent the death already triggered. */
export function lifeSavior(character: PsiuCharacterSource): boolean {
  return activeItems(character).some((item) => item.magic?.gift === 'Спаситель жизни');
}

/** The health state the character engine reports, as an Atlas projection. */
export function healthStatus(character: PsiuCharacterSource): PsiuHealthState {
  const limit = woundLimit(character);
  if (character.vitals.dead || limit <= 0) return 'dead';
  if (character.vitals.lifeSaviorTriggered) return lifeSavior(character) ? 'life-savior-incapacitated' : 'dead';
  if (character.vitals.wounds >= limit) return 'dead';
  return character.vitals.wounds > 0 ? 'wounded' : 'healthy';
}
