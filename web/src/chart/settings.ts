// Every user-adjustable chart setting, its default, and the app themes. Saved as one JSON object.
export type ChartType = 'candles' | 'hollow' | 'bars' | 'line' | 'steps' | 'area' | 'baseline' | 'heikinashi';
export const CHART_TYPES: [ChartType, string][] = [
  ['candles', 'Candles'], ['hollow', 'Hollow candles'], ['bars', 'OHLC bars'], ['heikinashi', 'Heikin Ashi'],
  ['line', 'Line'], ['steps', 'Step line'], ['area', 'Area'], ['baseline', 'Baseline'],
];
export type ThemeId = 'dark' | 'light' | 'amoled' | 'midnight' | 'contrast';

export interface ChartSettings {
  theme: ThemeId;
  chartType: ChartType;
  upColor: string; downColor: string; wickUp: string; wickDown: string; borderUp: string; borderDown: string;
  borders: boolean; wicks: boolean; lineColor: string; lineWidth: number;
  bg: string; text: string; fontSize: number;
  gridV: boolean; gridH: boolean; gridColor: string;
  crosshair: 'normal' | 'magnet' | 'hidden'; crosshairColor: string; crosshairStyle: number;
  scaleMode: number; invert: boolean; scaleSide: 'right' | 'left'; lastPrice: boolean; countdown: boolean; highLow: boolean;
  timezone: string; watermark: boolean; barSpacing: number; rightOffset: number;
  precision: number;   // -1 = from the symbol
}

interface Theme { name: string; ui: Record<string, string>; chart: Pick<ChartSettings, 'bg' | 'text' | 'gridColor' | 'crosshairColor'> }
export const THEMES: Record<ThemeId, Theme> = {
  dark: { name: 'Dark', chart: { bg: '#131722', text: '#b2b5be', gridColor: '#1c2030', crosshairColor: '#758696' },
    ui: { bg: '#131722', panel: '#1e222d', border: '#2a2e39', fg: '#d1d4dc', muted: '#787b86', hover: '#2a2e39', strong: '#ffffff' } },
  light: { name: 'Light', chart: { bg: '#ffffff', text: '#131722', gridColor: '#f0f3fa', crosshairColor: '#9598a1' },
    ui: { bg: '#ffffff', panel: '#f8f9fd', border: '#e0e3eb', fg: '#131722', muted: '#6a6d78', hover: '#e9ecf2', strong: '#000000' } },
  amoled: { name: 'AMOLED black', chart: { bg: '#000000', text: '#a3a6af', gridColor: '#0d0d0d', crosshairColor: '#555555' },
    ui: { bg: '#000000', panel: '#0a0a0a', border: '#1f1f1f', fg: '#d1d4dc', muted: '#6f7280', hover: '#1a1a1a', strong: '#ffffff' } },
  midnight: { name: 'Midnight blue', chart: { bg: '#0b1530', text: '#a9b4d0', gridColor: '#13204a', crosshairColor: '#5b6b99' },
    ui: { bg: '#0b1530', panel: '#101d40', border: '#1d2c5c', fg: '#d6def5', muted: '#7d8bb3', hover: '#1a2853', strong: '#ffffff' } },
  contrast: { name: 'High contrast', chart: { bg: '#000000', text: '#ffffff', gridColor: '#333333', crosshairColor: '#ffffff' },
    ui: { bg: '#000000', panel: '#000000', border: '#ffffff', fg: '#ffffff', muted: '#e0e0e0', hover: '#333333', strong: '#ffff00' } },
};

export const DEFAULTS: ChartSettings = {
  theme: 'dark', chartType: 'candles',
  upColor: '#26a69a', downColor: '#ef5350', wickUp: '#26a69a', wickDown: '#ef5350', borderUp: '#26a69a', borderDown: '#ef5350',
  borders: false, wicks: true, lineColor: '#2962ff', lineWidth: 2,
  ...THEMES.dark.chart, fontSize: 12, gridV: true, gridH: true,
  crosshair: 'normal', crosshairStyle: 3,
  scaleMode: 0, invert: false, scaleSide: 'right', lastPrice: true, countdown: true, highLow: false,
  timezone: 'UTC', watermark: true, barSpacing: 6, rightOffset: 12, precision: -1,
};

// Applying a theme replaces only its colors; the rest of the user's settings stay.
export const withTheme = (s: ChartSettings, id: ThemeId): ChartSettings => ({ ...s, theme: id, ...THEMES[id].chart });

export function applyUiTheme(id: ThemeId) {
  const st = document.documentElement.style;
  for (const [k, v] of Object.entries(THEMES[id].ui)) st.setProperty('--' + k, v);
  document.documentElement.dataset.theme = id;
}

// Loads saved settings, keeping only known keys with the right type (the file may be old or hand-edited).
export function sanitize(raw: unknown): ChartSettings {
  const out: ChartSettings = { ...DEFAULTS };
  if (raw && typeof raw === 'object')
    for (const k of Object.keys(DEFAULTS) as (keyof ChartSettings)[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === typeof DEFAULTS[k]) (out as unknown as Record<string, unknown>)[k] = v;
    }
  if (!(out.theme in THEMES)) out.theme = 'dark';
  if (!CHART_TYPES.some(([t]) => t === out.chartType)) out.chartType = 'candles';
  return out;
}

export const TIMEZONES = ['UTC', 'local', 'Europe/London', 'Europe/Berlin', 'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Kolkata',
  'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'America/New_York', 'America/Chicago', 'America/Sao_Paulo'];
