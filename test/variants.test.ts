import { describe, expect, it } from 'vitest';
import * as C from '../src/core/core';
import { variant, variantFiles, variants, type StudioTheme } from '../src/core/variants';
import { projectFiles } from '../src/lib/files';
import * as S from '../src/store/studio';
import { clockProject } from './variants';

describe('Studio theme options', () => {
  it('exports deterministic ordinary packages with distinct IDs, resolved layers and URLs', () => {
    const project = clockProject(), assets = new Map(), files = variantFiles(project, assets);
    expect(files).toEqual(variantFiles(project, assets));
    expect(files.map(([name]) => name)).toEqual(['weather-24-celsius.stheme', 'weather-24-fahrenheit.stheme', 'weather-12-celsius.stheme', 'weather-12-fahrenheit.stheme']);
    for (const [file, bytes] of files) {
      const { theme } = C.unpack(bytes);
      expect(file).toBe(theme.theme.id + '.stheme');
      const clock = file.includes('-24-') ? '24 hours' : '12 hours';
      const unit = file.includes('celsius') ? 'Celsius' : 'Fahrenheit';
      expect(theme.theme.name).toBe('Weather ' + clock + ', ' + unit);
      expect(theme.layers.map(l => l.id)).toEqual([file.includes('-24-') ? 'day' : 'half', 'temp']);
      expect(theme.data![0].url).toBe('http://example.invalid/?unit=' + (file.includes('celsius') ? 'celsius' : 'fahrenheit'));
      expect(JSON.stringify(theme)).not.toMatch(/"options"|"show"|\{option\./);
    }
    expect(project).toEqual(clockProject());
    expect(() => C.pack(project, assets)).toThrow(/unknown field/);
  });
  it('leaves a theme without options unchanged', () => {
    const { theme, assets } = S.blankProject();
    expect(variant(theme)).toBe(theme);
    expect(variantFiles(theme, assets)).toEqual([['my-theme.stheme', C.pack(theme, assets)]]);
  });
  it('checks multi-value rules and repeated placeholders in every combination', () => {
    const t = clockProject();
    t.layers[0].show!.in.push('12');
    t.data![0].url += '&again={option.unit}&h={option.clock}';
    const last = variants(t).at(-1)!;
    expect(last.layers.length).toBe(3);
    expect(last.data![0].url).toMatch(/unit=fahrenheit&again=fahrenheit&h=12$/);
  });
  it('checks the 200-byte URL after substitution even for unselected choices', () => {
    const t = clockProject();
    t.data![0].url = 'http://a/'.padEnd(190, 'x') + '{option.unit}';
    expect(variants(t)[1].data![0].url.length).toBe(200);
    t.data![0].url += 'x';
    expect(() => variants(t)).toThrow(/fahrenheit.*url/);
  });
  const errors: [string, (t: StudioTheme) => void, RegExp][] = [
    ['third option', t => t.options!.push(t.options![0]), /two options/],
    ['fifth choice', t => t.options![0].choices.push(...Array(3).fill({ value: 'x', label: 'X' })), /1–4/],
    ['empty choices', t => { t.options![0].choices = []; }, /1–4/],
    ['duplicate option', t => { t.options![1].id = 'clock'; }, /unique ID/],
    ['duplicate value', t => { t.options![0].choices[1].value = '24'; }, /distinct/],
    ['bad value', t => { t.options![1].choices[1].value = '../bad'; }, /distinct/],
    ['case-insensitive filename collision', t => { t.options![1].choices[1].value = 'CELSIUS'; }, /Duplicate variant/],
    ['too long ID', t => { t.theme.id = 'x'.repeat(48); }, /theme.id/],
    ['empty base name', t => { t.theme.name = ''; }, /theme.name/],
    ['blank base name', t => { t.theme.name = '  '; }, /theme.name/],
    ['missing option', t => { t.layers[0].show!.source = 'option.none'; }, /show/],
    ['empty rule', t => { t.layers[0].show!.in = []; }, /show/],
    ['unknown choice', t => { t.layers[0].show!.in = ['bad']; }, /show/],
    ['unknown URL token', t => { t.data![0].url += '{option.missing}'; }, /placeholder/],
    ['AMPM in Spec 1', t => { t.spec = 1; }, /AMPM.*Spec 2/],
  ];
  it.each(errors)('rejects %s', (_, mutate, expected) => {
    const t = clockProject(); mutate(t);
    expect(() => variantFiles(t, new Map())).toThrow(expected);
  });
  it('checks assets of other combinations and excludes their images from this one', () => {
    const theme = clockProject(), assets = new Map();
    theme.layers.push({ id: 'sun', type: 'image', x: 0, y: 0, source: 'sun.png', show: { source: 'option.clock', in: ['12'] } });
    S.load({ theme, assets });
    expect(S.useStudio.getState().problems.join()).toMatch(/weather-12-celsius.*missing sun.png/);
    assets.set('sun.png.sti', C.fromRGBA(1, 1, [255, 0, 0, 255]));
    const files = variantFiles(theme, assets);
    expect(C.unpack(files[0][1]).assets.size).toBe(0);
    expect(C.unpack(files[2][1]).assets.has('sun.png.sti')).toBe(true);
    S.load(S.blankProject());
  });
  it('applies package limits to each animation variant when saving the editable project', async () => {
    const theme = clockProject(), assets = new Map(), frame = C.fromRGBA(1, 1, [255, 0, 0, 255]);
    for (const { id, show } of theme.layers.slice(0, 2)) {
      const layer: StudioTheme['layers'][number] = { id: id + '-anim', type: 'animation', source: 'animations/' + id,
        x: 0, y: 0, width: 1, height: 1, fps: 1, loop: true, frames: 130, show };
      theme.layers.push(layer);
      for (const path of C.framePaths(layer)) assets.set(path, frame);
    }
    const files = await projectFiles(theme, assets);
    expect(files[0][0]).toBe('studio.json');
    expect(files.length).toBe(261);
    delete theme.layers.at(-1)!.show;
    await expect(projectFiles(theme, assets)).rejects.toThrow(/256 entries/);
  });
  it('keeps the selected unit, sample and export when an earlier choice is removed', () => {
    const theme = clockProject(), state = S.useStudio.getState;
    theme.options![1].choices.push({ value: 'kelvin', label: 'Kelvin' });
    S.load({ theme, assets: new Map() });
    S.pickChoice(1, 1);
    S.setSample('weather.temp', '68');
    const bytes = state().packed;
    S.removeChoice(1, 0);
    expect(state().picks).toEqual([0, 0]);
    expect(state().packed).toEqual(bytes);
    S.undo();
    expect(state().picks).toEqual([0, 1]);
    S.redo();
    expect(state().packed).toEqual(bytes);
    expect(state().sample['weather.temp']).toBe('68');
    S.load(S.blankProject());
  });
  it('restores a removed selection on undo and keeps the live preview on unrelated edits', () => {
    const state = S.useStudio.getState;
    S.load({ theme: clockProject(), assets: new Map() });
    S.pickChoice(1, 1);
    S.removeChoice(1, 1);
    expect(state().current.theme.id).toBe('weather-24-celsius');
    S.undo();
    expect(state().current.theme.id).toBe('weather-24-fahrenheit');
    S.edit(d => { d.theme.theme.name = 'Forecast'; });
    S.pickChoice(0, 1);
    S.undo();
    expect(state().current.theme.id).toBe('weather-12-fahrenheit');
    S.load(S.blankProject());
  });
  it('protects referenced options and shifts picks with the remaining options', () => {
    const state = S.useStudio.getState;
    S.load({ theme: clockProject(), assets: new Map() });
    S.pickChoice(1, 1);
    S.removeOption(0); S.removeOption(1); S.removeChoice(0, 0);
    expect(state().history).toHaveLength(0);
    S.edit(d => { for (const l of d.theme.layers) delete l.show; });
    S.removeOption(0);
    expect(state().current.theme.id).toBe('weather-fahrenheit');
    expect(state().current.theme.name).toBe('Weather Fahrenheit');
    S.undo();
    expect(state().current.theme.id).toBe('weather-24-fahrenheit');
    S.redo();
    expect(state().current.data![0].url).toContain('unit=fahrenheit');
    S.load(S.blankProject());
  });
  it('discards a sample when editing or undoing a choice changes the resolved URL', () => {
    const state = S.useStudio.getState;
    S.load({ theme: clockProject(), assets: new Map() });
    S.setSample('weather.temp', '20');
    S.renameOption(1, 'units');
    expect(state().sample['weather.temp']).toBe('20');
    S.renameChoice(1, 0, 'kelvin');
    expect(state().sample).toEqual({});
    S.setSample('weather.temp', '293');
    S.undo();
    expect(state().sample).toEqual({});
    S.load(S.blankProject());
  });
  it('expands AMPM at midnight, noon and before sync', () => {
    const hh = (h: number) => C.expand('{hh} {AMPM}', new Date(Date.UTC(2026, 0, 1, h)));
    expect([hh(0), hh(11), hh(12), hh(23)]).toEqual(['12 AM', '11 AM', '12 PM', '11 PM']);
    expect(C.expand('{AMPM}', null)).toBe('--');
  });
  it('previews the actual export, preserves rules on rename and keeps manual hiding local', () => {
    const state = S.useStudio.getState;
    S.load({ theme: clockProject(), assets: new Map() });
    S.setSample('weather.temp', '20');
    S.pickChoice(0, 1);
    expect(state().sample['weather.temp']).toBe('20');
    S.pickChoice(1, 1);
    expect(state().sample).toEqual({});
    expect(state().dirty).toBe(false);
    expect(state().packed).toEqual(variantFiles(state().theme, state().assets)[3][1]);
    expect(S.visible(state(), state().theme.layers[0])).toBe(false);
    const bytes = state().packed;
    S.toggleHidden(1);
    expect(state().packed).toBe(bytes);
    S.renameOption(1, 'units');
    S.renameChoice(0, 1, '12h');
    expect(state().theme.data![0].url).toContain('{option.units}');
    expect(state().current.theme.id).toBe('weather-12h-fahrenheit');
    expect(state().current.layers[0].id).toBe('half');
    S.undo(); S.undo();
    expect(state().packed).toEqual(bytes);
    S.load(S.blankProject());
    expect(state().picks).toEqual([]);
  });
});
