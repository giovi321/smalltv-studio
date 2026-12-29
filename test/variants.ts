import type { StudioTheme } from '../src/core/variants';

export function clockProject(): StudioTheme {
  return {
    spec: 2, theme: { id: 'weather', name: 'Weather', author: 'Studio', version: '1' },
    display: { width: 240, height: 240, background: '#112233' },
    options: [
      { id: 'clock', name: 'Clock', choices: [{ value: '24', label: '24 hours' }, { value: '12', label: '12 hours' }] },
      { id: 'unit', name: 'Temperature', choices: [{ value: 'celsius', label: 'Celsius' }, { value: 'fahrenheit', label: 'Fahrenheit' }] },
    ],
    data: [{ id: 'weather', url: 'http://example.invalid/?unit={option.unit}', interval: 600, fields: [{ id: 'temp', path: 'temp' }] }],
    layers: [
      { id: 'day', type: 'text', x: 10, y: 80, size: 32, color: '#ffffff', value: '{HH}:{MM}', show: { source: 'option.clock', in: ['24'] } },
      { id: 'half', type: 'text', x: 10, y: 80, size: 32, color: '#ffffff', value: '{hh}:{MM} {AMPM}', show: { source: 'option.clock', in: ['12'] } },
      { id: 'temp', type: 'text', x: 10, y: 140, size: 16, color: '#ffffff', value: '{weather.temp}' },
    ],
  };
}
