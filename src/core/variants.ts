/* Options belong to the Studio project. Only a resolved Theme reaches the firmware codec. */
import { idOK, pack, validate } from './core';
import type { Assets, Layer, Theme } from './types';

export const MAX_OPTIONS = 2, MAX_CHOICES = 4;
export interface Option {
  id: string;
  name: string;
  choices: { value: string; label: string }[];
}
export type StudioLayer = Layer & { show?: { source: string; in: string[] } };
export interface StudioTheme extends Theme {
  options?: Option[];
  layers: StudioLayer[];
}

export function shown(layer: StudioLayer, options: Option[] = [], picks: number[] = []): boolean {
  const rule = layer.show;
  if (!rule) return true;
  const i = options.findIndex(o => 'option.' + o.id === rule.source);
  return i >= 0 && rule.in.includes(options[i].choices[picks[i] ?? 0].value);
}

export function variant(project: StudioTheme, picks: number[] = []): Theme {
  if (!project.options?.length) return project;
  const { options, ...theme } = project;
  const choices = options.map((o, i) => o.choices[picks[i] ?? 0]);
  const values = choices.map(c => c.value);
  theme.theme = {
    ...theme.theme,
    id: theme.theme.id + '-' + values.join('-'),
    name: theme.theme.name + ' ' + choices.map(c => c.label).join(', '),
  };
  theme.layers = theme.layers.filter(l => shown(l, options, picks)).map(({ show, ...layer }) => layer);
  if (theme.data) theme.data = theme.data.map(source => ({
    ...source, url: source.url.replace(/\{option\.([^{}]+)\}/g, (token, id) => values[options.findIndex(o => o.id === id)] ?? token),
  }));
  return theme;
}

function checkOptions(project: StudioTheme) {
  const options = project.options ?? [];
  if (!Array.isArray(options) || options.length > MAX_OPTIONS) throw Error('Use at most two options.');
  if (!idOK(project.theme?.id)) throw Error('theme.id: enter a valid base ID.');
  if (new Set(project.layers.map(l => l.id)).size !== project.layers.length) throw Error('Layer IDs must be unique across variants.');
  const ids = new Set<string>();
  const named = (v: string) => typeof v === 'string' && v.trim().length > 0;
  if (!named(project.theme.name)) throw Error('theme.name: enter a base name.');
  for (const o of options) {
    if (!idOK(o?.id) || ids.has(o.id) || !named(o.name)) throw Error('Give each option a unique ID and a name.');
    ids.add(o.id);
    if (!Array.isArray(o.choices) || !o.choices.length || o.choices.length > MAX_CHOICES) throw Error(o.name + ' needs 1–4 choices.');
    const values = new Set<string>();
    for (const c of o.choices) {
      if (!idOK(c?.value) || values.has(c.value) || !named(c.label)) throw Error(o.name + ' needs distinct choice values and non-empty labels.');
      values.add(c.value);
    }
  }
  project.layers.forEach(({ show }, i) => {
    if (show === undefined) return;
    const o = options.find(opt => 'option.' + opt.id === show?.source);
    if (!o || !Array.isArray(show.in) || !show.in.length || !show.in.every(v => o.choices.some(c => c.value === v)))
      throw Error('layers[' + i + '].show: select at least one declared choice.');
  });
  project.data?.forEach(({ url }, i) => {
    const rest = url.replace(/\{option\.([^{}]+)\}/g, (token, id) => ids.has(id) ? '' : token);
    if (rest.includes('{option.')) throw Error('data[' + i + '].url: unknown or incomplete option placeholder.');
  });
}

/* Check every resolved URL and manifest, including choices outside the current preview. */
export function variants(project: StudioTheme, assets: Assets | null = null): Theme[] {
  checkOptions(project);
  let combinations: number[][] = [[]];
  for (const o of project.options ?? [])
    combinations = combinations.flatMap(picks => o.choices.map((_, i) => [...picks, i]));
  const ids = new Set<string>();
  return combinations.map(picks => {
    const theme = variant(project, picks), id = theme.theme.id;
    if (ids.has(id.toLowerCase())) throw Error('Duplicate variant file name: ' + id + '.stheme. Change a choice value.');
    ids.add(id.toLowerCase());
    const errors = validate(theme, assets);
    if (errors.length) throw Error(id + ': ' + errors[0]);
    return theme;
  });
}

export function variantFiles(project: StudioTheme, assets: Assets): [string, Uint8Array][] {
  return variants(project).map(theme => [theme.theme.id + '.stheme', pack(theme, assets)]);
}
