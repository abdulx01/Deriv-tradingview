import { LS } from '../lib/storage.ts';

export interface AlertSettings {
  enabled: boolean;
  telegramEnabled: boolean;
  longSignals: boolean;
  shortSignals: boolean;
  signalAlerts: boolean;
  targetAlerts: boolean;
  stopAlerts: boolean;
  targetMultiples: number[];
  signalTemplate: string;
  targetTemplate: string;
  stopTemplate: string;
}

export const ALERTS_KEY = 'alerts';
export const DEFAULT_ALERTS: AlertSettings = {
  enabled: false,
  telegramEnabled: false,
  longSignals: true,
  shortSignals: true,
  signalAlerts: true,
  targetAlerts: true,
  stopAlerts: true,
  targetMultiples: [1, 2, 3, 4],
  signalTemplate: '{side} reversal | {symbol} {timeframe}\nEntry: {entry}\nSL: {stop}\nTP1: {target1}',
  targetTemplate: '{symbol} {timeframe} | {side} TP{r} hit\nPrice: {price}\nEntry: {entry}\nSL: {stop}',
  stopTemplate: '{symbol} {timeframe} | {side} STOP LOSS hit\nPrice: {price}\nEntry: {entry}\nSL: {stop}',
};

export function loadAlertSettings(): AlertSettings {
  const saved = LS.get<Partial<AlertSettings>>(ALERTS_KEY, {});
  return {
    enabled: saved.enabled === true,
    telegramEnabled: saved.telegramEnabled === true,
    longSignals: saved.longSignals !== false,
    shortSignals: saved.shortSignals !== false,
    signalAlerts: saved.signalAlerts !== false,
    targetAlerts: saved.targetAlerts !== false,
    stopAlerts: saved.stopAlerts !== false,
    targetMultiples: Array.isArray(saved.targetMultiples) && saved.targetMultiples.length
      ? saved.targetMultiples.filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0).sort((a, b) => a - b)
      : DEFAULT_ALERTS.targetMultiples,
    signalTemplate: typeof saved.signalTemplate === 'string' ? saved.signalTemplate : DEFAULT_ALERTS.signalTemplate,
    targetTemplate: typeof saved.targetTemplate === 'string' ? saved.targetTemplate : DEFAULT_ALERTS.targetTemplate,
    stopTemplate: typeof saved.stopTemplate === 'string' ? saved.stopTemplate : DEFAULT_ALERTS.stopTemplate,
  };
}

export function saveAlertSettings(settings: AlertSettings) {
  LS.set(ALERTS_KEY, settings);
}

export async function telegramStatus(): Promise<{ configured: boolean; message?: string }> {
  const response = await fetch('/api/telegram/status');
  if (!response.ok) return { configured: false, message: 'Backend unavailable' };
  return response.json() as Promise<{ configured: boolean; message?: string }>;
}

export async function sendTelegramMessage(message: string) {
  const response = await fetch('/api/telegram/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  const body = await response.json().catch(() => ({})) as { detail?: string };
  if (!response.ok) throw new Error(body.detail || 'Telegram delivery failed');
}

export function formatSignalAlert(args: {
  symbol: string;
  timeframe: string;
  side: 'LONG' | 'SHORT';
  price: number;
  time: number;
  level: number;
}) {
  return [
    `deriv-chartview · ${args.side} reversal`,
    `${args.symbol} · ${args.timeframe}`,
    `Price: ${args.price}`,
    `Daily level: ${args.level}`,
    `Candle: ${new Date(args.time * 1000).toISOString()}`,
  ].join('\n');
}

export function renderAlertTemplate(template: string, values: Record<string, string | number>) {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => String(values[key] ?? `{${key}}`));
}
