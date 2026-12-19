import { useEffect, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import {
  DEFAULT_ALERTS,
  loadAlertSettings,
  saveAlertSettings,
  sendTelegramMessage,
  telegramStatus,
  type AlertSettings,
} from './model.ts';

export function AlertDialog({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<AlertSettings>(loadAlertSettings);
  const [targetText, setTargetText] = useState(() => loadAlertSettings().targetMultiples.join(', '));
  const [configured, setConfigured] = useState(false);
  const [status, setStatus] = useState('Checking Telegram backend…');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    telegramStatus().then((result) => {
      setConfigured(result.configured);
      setStatus(result.configured ? 'Telegram bot is configured' : (result.message || 'Telegram bot is not configured'));
    }).catch(() => setStatus('Telegram backend unavailable'));
  }, []);

  const update = (patch: Partial<AlertSettings>) => setSettings((current) => ({ ...current, ...patch }));
  const save = () => {
    const targetMultiples = targetText.split(',').map((value) => Number(value.trim()))
      .filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
    saveAlertSettings({ ...settings, targetMultiples: targetMultiples.length ? targetMultiples : DEFAULT_ALERTS.targetMultiples });
    onClose();
  };
  const test = async () => {
    setBusy(true);
    try {
      await sendTelegramMessage('deriv-chartview · Telegram alert test');
      setStatus('Test message sent');
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Alerts & Telegram" onClose={onClose} footer={<><button className="btn sm" onClick={() => { setSettings(DEFAULT_ALERTS); saveAlertSettings(DEFAULT_ALERTS); }}>Defaults</button><span className="grow" /><button className="btn sm" onClick={onClose}>Cancel</button><button className="btn sm on" onClick={save}>Save</button></>}>
      <label className="row"><span>Enable signal alerts</span><input type="checkbox" checked={settings.enabled} onChange={(event) => update({ enabled: event.target.checked })} /></label>
      <label className="row"><span>Send to Telegram</span><input type="checkbox" checked={settings.telegramEnabled} onChange={(event) => update({ telegramEnabled: event.target.checked })} /></label>
      <label className="row"><span>Long confirmations</span><input type="checkbox" checked={settings.longSignals} onChange={(event) => update({ longSignals: event.target.checked })} /></label>
      <label className="row"><span>Short confirmations</span><input type="checkbox" checked={settings.shortSignals} onChange={(event) => update({ shortSignals: event.target.checked })} /></label>
      <h3 className="alert-heading">Follow-up events</h3>
      <label className="row"><span>Signal alert</span><input type="checkbox" checked={settings.signalAlerts} onChange={(event) => update({ signalAlerts: event.target.checked })} /></label>
      <label className="row"><span>Target alerts</span><input type="checkbox" checked={settings.targetAlerts} onChange={(event) => update({ targetAlerts: event.target.checked })} /></label>
      <label className="row"><span>Stop-loss alerts</span><input type="checkbox" checked={settings.stopAlerts} onChange={(event) => update({ stopAlerts: event.target.checked })} /></label>
      <label className="row"><span>Target levels (R)</span><input className="alert-text" value={targetText} onChange={(event) => setTargetText(event.target.value)} placeholder="1, 2, 3, 4" /></label>
      <p className="muted small">Example: 1,2,3,4 sends TP1 through TP4. R is the distance from entry to stop.</p>
      <h3 className="alert-heading">Message templates</h3>
      <label className="alert-template"><span>Signal</span><textarea value={settings.signalTemplate} onChange={(event) => update({ signalTemplate: event.target.value })} /></label>
      <label className="alert-template"><span>Target</span><textarea value={settings.targetTemplate} onChange={(event) => update({ targetTemplate: event.target.value })} /></label>
      <label className="alert-template"><span>Stop</span><textarea value={settings.stopTemplate} onChange={(event) => update({ stopTemplate: event.target.value })} /></label>
      <p className="muted small">Placeholders: {'{symbol}'}, {'{timeframe}'}, {'{side}'}, {'{entry}'}, {'{stop}'}, {'{price}'}, {'{r}'}, {'{target1}'}.</p>
      <div className={`alert-status ${configured ? 'ok' : ''}`}>{status}</div>
      <p className="muted small">Telegram credentials stay on the backend. Configure <code>TELEGRAM_BOT_TOKEN</code> and <code>TELEGRAM_CHAT_ID</code> before enabling delivery.</p>
      <button className="btn sm" onClick={test} disabled={busy || !configured}>{busy ? 'Sending…' : 'Send test message'}</button>
    </Modal>
  );
}
