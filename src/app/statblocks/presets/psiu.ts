// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The PSIU creature of Appendix I: its wound limit, attacks per round, morale
 * modifier and speed per six-second round, plus the attack and defence rolls
 * and Предел Напряжения where a creature has one. The book lists no level,
 * creature type, challenge rating or armour class, so those header parts stay
 * off the card.
 */

import type { BuiltInTemplate } from '../model/templateTypes';
import { builtIn, hiddenParts, runInStat } from './presetParts';

export const PSIU_CREATURE: BuiltInTemplate = builtIn('builtin:psiu-creature', 'Поиски Славы и Удачи', 1, {
  fields: [
    // Built-in templates keep the header's own name field exactly as Atlas reads it.
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'image', label: 'Portrait', type: 'image' },
    { key: 'wound_limit', label: 'Предел ранений', type: 'number' },
    // Both are modifiers added to 2к6, not the target numbers 8+ and 9+.
    { key: 'attack_roll', label: 'БА', type: 'number', prompt: 'Поправка к 2к6, успех на 8+' },
    { key: 'defense_roll', label: 'БЗ', type: 'number', prompt: 'Поправка к 2к6, успех на 9+' },
    { key: 'attacks', label: 'Атаки', type: 'text', prompt: '1–3 (когти, укус)' },
    { key: 'morale', label: 'Мораль', type: 'text', prompt: '0 или «не проверяет»' },
    { key: 'speed', label: 'Скорость', type: 'text', meaning: 'speed', prompt: '12 м (бег 24 м)' },
    { key: 'stress_limit', label: 'Предел Напряжения', type: 'number', prompt: 'Только у существ, владеющих сверхъестественными искусствами' },
    { key: 'traits', label: 'Особые способности', type: 'entries' },
  ],
  ...hiddenParts('level', 'type', 'hp', 'description'),
  layout: {
    maxColumns: 2,
    columnWidth: 22,
    blocks: [
      { id: 'psiuwnd0', type: 'track', field: 'wound_limit', label: 'Ранения', resource: 'wounds', look: 'boxes', counts: 'up' },
      {
        id: 'psiurow0', type: 'row', blocks: [
          { id: 'psiuatk0', type: 'stat', field: 'attack_roll', label: 'БА', look: 'stacked', display: 'signed' },
          { id: 'psiudef0', type: 'stat', field: 'defense_roll', label: 'БЗ', look: 'stacked', display: 'signed' },
        ],
      },
      runInStat('psiuattk', 'attacks'),
      runInStat('psiumor0', 'morale'),
      runInStat('psiuspd0', 'speed'),
      { id: 'psiustr0', type: 'track', field: 'stress_limit', label: 'Напряжение', resource: 'stress', look: 'gauge', counts: 'up' },
      { id: 'psiutrt0', type: 'entries', field: 'traits', heading: 'Особые способности', addLabel: 'Добавить способность' },
    ],
  },
  sample: { name: 'Creature name' },
});
