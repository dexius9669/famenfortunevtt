/**
 * What a GM types into a resource's value: a number that sets it (`12`), or a change that starts
 * with its sign and may be worked out (`-10-5`, `-9/2`, `-9*2`, `+2+3`). Every input that edits a
 * resource's number reads it here: the token's bar, the tracker's card, the change for a selection.
 */

import { evaluateFormula } from '../tools/evaluateFormula';
import { parseFormula } from '../tools/parseFormula';
import { addToCurrent } from './resourceValues';
import type { ResourceValue } from './resourceTypes';

/** A typed value: a number to set, or an amount to add (negative: to take away). */
export type ResourceInput = { readonly relative: false; readonly value: number } | { readonly relative: true; readonly amount: number };

/** How a resource reads a typed value: whole numbers only, or finite decimals for a fractional resource. */
export interface ResourceInputOptions {
  readonly fractional?: boolean;
}

/** The typographic signs people paste or type on other keyboards, as the formula grammar writes them. */
const SIGNS: Readonly<Record<string, string>> = { '−': '-', '–': '-', '×': '*', '÷': '/', ',': '.' };

const PLAIN_NUMBER = /^\d+$/;
/** A change of one number (`-12000`): read whole, as the formula grammar caps its constants at four digits. */
const PLAIN_CHANGE = /^[+-]\d+$/;
const PLAIN_DECIMAL = /^\d+(?:\.\d+)?$/;
const PLAIN_DECIMAL_CHANGE = /^[+-]\d+(?:\.\d+)?$/;

/** A finite number a resource may hold; whole numbers only unless the resource counts fractions. */
function readableCount(value: number, fractional: boolean): boolean {
  return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER
    && (fractional || Number.isSafeInteger(value));
}

/**
 * Reads a typed value; null where it is none. A number alone sets the value; a change starts with
 * `+` or `-` and is worked out with the formula grammar's arithmetic (`+ - * /`, parentheses, exact
 * fractions), constants only: dice are refused, never rolled. Only the result is cut to a whole
 * number, towards zero, so halved damage rounds down (`-9/2` takes 4).
 */
export function parseResourceInput(raw: string, options: ResourceInputOptions = {}): ResourceInput | null {
  const fractional = options.fractional === true;
  const text = raw.trim().replace(/[−–×÷,]/g, (sign) => SIGNS[sign] ?? sign);
  const number = fractional ? PLAIN_DECIMAL : PLAIN_NUMBER;
  const change = fractional ? PLAIN_DECIMAL_CHANGE : PLAIN_CHANGE;
  if (number.test(text)) {
    const value = Number(text);
    return readableCount(value, fractional) ? { relative: false, value } : null;
  }
  if (change.test(text)) {
    const amount = Number(text);
    return readableCount(amount, fractional) ? { relative: true, amount: amount === 0 ? 0 : amount } : null;
  }
  if (!text.startsWith('+') && !text.startsWith('-')) return null;
  const parsed = parseFormula(text);
  if (!parsed.ok || parsed.terms.some((term) => term.kind !== 'constant')) return null;
  const amount = evaluateFormula(parsed.expression, (term) => (term.kind === 'constant' ? term.value : 0));
  // `-0` is no change, and must not read as a negative zero
  return Number.isSafeInteger(amount) ? { relative: true, amount: amount === 0 ? 0 : amount } : null;
}

export interface ResourceApplyOptions extends ResourceInputOptions {
  /** A resource that keeps damage already taken: a maximum typed below the current value leaves it whole. */
  readonly keepsOverflow?: boolean;
}

/**
 * The value after typing `raw` into its `field` (the current value or the maximum): set, or changed
 * by the typed amount, with the current value clamped into 0..max unless the resource keeps overflow.
 * Null where the input reads as nothing, or the maximum would not be above 0 unless 0 is its limit.
 */
export function applyResourceInput(
  raw: string,
  value: ResourceValue,
  field: keyof ResourceValue = 'current',
  options: ResourceApplyOptions = {},
): ResourceValue | null {
  const fractional = options.fractional === true;
  const input = parseResourceInput(raw, options);
  if (!input) return null;
  const next = input.relative ? value[field] + input.amount : input.value;
  if (!readableCount(next, fractional)) return null;
  const keepsOverflow = options.keepsOverflow === true;
  const max = field === 'max' ? next : value.max;
  if (max < 0) return null;
  if (max === 0 && !keepsOverflow) return null;
  if (field === 'max') {
    return { current: keepsOverflow ? Math.max(0, value.current) : Math.min(max, Math.max(0, value.current)), max };
  }
  // A typed amount is a step: it cannot add more above a lowered maximum, but a typed value may state one.
  const current = input.relative ? addToCurrent({ keepsOverflow }, value, input.amount).current : next;
  return keepsOverflow
    ? { current: Math.max(0, current), max }
    : { current: Math.max(0, Math.min(max, current)), max };
}
