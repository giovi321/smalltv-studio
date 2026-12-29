import { MAX_CHOICES, MAX_OPTIONS, type Option, type StudioLayer } from '../core/variants';
import * as S from '../store/studio';
import { useStudio } from '../store/studio';
import { Check, Field, IdInput, Section } from './controls';
import { Icon } from './Icon';

const defaults: Option[] = [
  { id: 'clock', name: 'Clock', choices: [{ value: '24', label: '24 hours' }, { value: '12', label: '12 hours' }] },
  { id: 'unit', name: 'Temperature', choices: [{ value: 'celsius', label: 'Celsius' }, { value: 'fahrenheit', label: 'Fahrenheit' }] },
];

export function Options() {
  const options = useStudio(s => s.theme.options) ?? [];
  function add() {
    const next = defaults.find(o => !options.some(other => other.id === o.id))!;
    S.edit(d => { d.theme.options = [...options, next]; });
  }
  return (
    <>
      <div className="panel-heading spaced"><h2>Options</h2><span className="badge">{options.length} / {MAX_OPTIONS}</span></div>
      <p className="hint">Use choices to show layers or fill data URLs. Each combination exports as a separate theme.</p>
      <div className="sources">
        {options.map((o, i) => <OptionCard key={i} option={o} i={i} options={options} />)}
      </div>
      <button type="button" className="dashed" disabled={options.length >= MAX_OPTIONS} onClick={add}><Icon name="plus" />Add option</button>
    </>
  );
}

function OptionCard({ option, i, options }: { option: Option; i: number; options: Option[] }) {
  function change(fn: (o: Option) => void, key = '') {
    S.edit(d => fn(d.theme.options![i]), key && 'option:' + i + ':' + key);
  }
  function addChoice() {
    let n = 1;
    while (option.choices.some(c => c.value === String(n))) n++;
    change(o => o.choices.push({ value: String(n), label: 'Choice ' + n }));
  }
  return (
    <article className="source-card">
      <header>
        <code>{'{option.' + option.id + '}'}</code>
        <button type="button" className="icon-btn mini danger" aria-label={'Remove option ' + option.id} onClick={() => S.removeOption(i)}><Icon name="trash" /></button>
      </header>
      <div className="field-grid">
        <Field label="Option ID">
          <IdInput value={option.id} taken={options.filter(o => o !== option).map(o => o.id)} what="Option" label="Option ID" maxLength={48} onCommit={id => S.renameOption(i, id)} />
        </Field>
        <Field label="Name">
          <input value={option.name} maxLength={48} onChange={e => change(o => { o.name = e.target.value; }, 'name')} />
        </Field>
      </div>
      {option.choices.map((c, j) => (
        <div className="choice-row" key={j}>
          <Field label="Value">
            <IdInput value={c.value} taken={option.choices.filter(v => v !== c).map(v => v.value)} what="Choice" label="Choice value" maxLength={48} onCommit={v => S.renameChoice(i, j, v)} />
          </Field>
          <Field label="Label">
            <input value={c.label} maxLength={48} onChange={e => change(o => { o.choices[j].label = e.target.value; }, 'label:' + j)} />
          </Field>
          <button type="button" className="icon-btn mini" aria-label={'Remove choice ' + c.label} disabled={option.choices.length === 1} onClick={() => S.removeChoice(i, j)}><Icon name="close" /></button>
        </div>
      ))}
      <button type="button" className="small" disabled={option.choices.length >= MAX_CHOICES} onClick={addChoice}><Icon name="plus" />Add choice</button>
    </article>
  );
}

export function VariantPicker() {
  const options = useStudio(s => s.theme.options), picks = useStudio(s => s.picks);
  if (!options?.length) return null;
  return (
    <div className="variant-picker">
      {options.map((o, i) => (
        <Field key={i} label={o.name}>
          <select value={picks[i]} onChange={e => S.pickChoice(i, Number(e.target.value))}>
            {o.choices.map((c, j) => <option key={j} value={j}>{c.label}</option>)}
          </select>
        </Field>
      ))}
    </div>
  );
}

export function OptionRule({ layer }: { layer: StudioLayer }) {
  const options = useStudio(s => s.theme.options), picks = useStudio(s => s.picks);
  if (!options?.length) return null;
  const rule = layer.show, option = options.find(o => rule?.source === 'option.' + o.id);
  function set(show?: StudioLayer['show']) {
    S.edit(d => {
      const l = d.theme.layers[d.selected];
      if (show) l.show = show; else delete l.show;
    });
  }
  return (
    <Section title="Variant visibility">
      <Field label="Show layer for">
        <select value={option?.id ?? ''} onChange={e => {
          const i = options.findIndex(o => o.id === e.target.value);
          set(i < 0 ? undefined : { source: 'option.' + options[i].id, in: [options[i].choices[picks[i]].value] });
        }}>
          <option value="">All variants</option>
          {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </Field>
      {rule && option?.choices.map(c => (
        <Check key={c.value} label={c.label} checked={rule.in.includes(c.value)}
          onChange={on => set({ ...rule, in: on ? [...rule.in, c.value] : rule.in.filter(v => v !== c.value) })} />
      ))}
    </Section>
  );
}
