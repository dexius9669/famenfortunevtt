// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Wound limit, Ослабление and health status of a PSIU character. Ported from `fame-fortune_charsheet`
 * `src/engine/core.ts` and `src/engine/health.ts` at commit `f385dae` (MIT). The rulebook remains
 * authoritative.
 */

import type { PsiuCharacterSource, PsiuHealthState } from './characterTypes';
import { activeItems, activeYellow, effectiveScoresWithoutNaturalMaterials, permanentScores, weightedPhysicalScores } from './characterValues';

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
  const scores = yellow ? effectiveScoresWithoutNaturalMaterials(character) : permanentScores(character);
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

/** An active condition of kind berserk; the only source of truth for Ярость. */
export function berserkActive(character: PsiuCharacterSource): boolean {
  return (character.vitals.conditions ?? []).some((condition) => condition.active && condition.kind === 'berserk');
}

/**
 * Действующее Ослабление: the wound threshold is reached and Ярость берсерка does not suppress it.
 * The summary and the condition marker show the limitation only when this is true.
 */
export function weakenedActive(character: PsiuCharacterSource): boolean {
  return weakened(character) && !berserkActive(character);
}

/** Whether an active enchanted «Спаситель жизни» sword can prevent the death already triggered. */
export function lifeSavior(character: PsiuCharacterSource): boolean {
  return activeItems(character).some((item) => item.magic?.enchanted === true && item.magic.gift === 'Спаситель жизни');
}

/** The health state the character engine reports, as an Atlas projection. */
export function healthStatus(character: PsiuCharacterSource): PsiuHealthState {
  const limit = woundLimit(character);
  if (character.vitals.dead || limit <= 0) return 'dead';
  if (character.vitals.lifeSaviorTriggered) return lifeSavior(character) ? 'life-savior-incapacitated' : 'dead';
  if (character.vitals.wounds >= limit) return 'dead';
  return character.vitals.wounds > 0 ? 'wounded' : 'healthy';
}

/**
 * Whether «+amount wounds» would kill the character, without changing anything: the same calculation
 * `addWounds` makes in the character engine. Fractional wounds, a zero limit and the enchanted
 * life-savior sword are accounted for; a false answer means the press needs no confirmation.
 */
export function woundsWouldKill(character: PsiuCharacterSource, amount: number): boolean {
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Укажите неотрицательное число ранений.');
  const triggered = character.vitals.lifeSaviorTriggered;
  if (amount > 0 && triggered) return true;
  const limit = woundLimit(character);
  const wounds = character.vitals.wounds + amount;
  if (wounds < limit) return character.vitals.dead;
  // The first addWounds branch: the limit is positive and the life-savior sword has not triggered yet.
  if (limit > 0 && lifeSavior(character) && !character.vitals.dead) return false;
  return character.vitals.dead || !triggered;
}
