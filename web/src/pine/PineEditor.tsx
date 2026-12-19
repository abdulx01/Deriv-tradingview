import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../components/Modal.tsx';
import type { ChartEngine } from '../chart/ChartEngine.ts';
import {
  createPineScript,
  loadPineScripts,
  savePineScripts,
  validatePine,
  type PineDiagnostic,
  type PineScript,
} from './model.ts';

function Diagnostic({ item }: { item: PineDiagnostic }) {
  return (
    <div className={`pine-diagnostic ${item.severity}`}>
      <span>{item.severity === 'error' ? '×' : item.severity === 'warning' ? '!' : 'i'}</span>
      <b>Line {item.line}</b>
      <span>{item.message}</span>
    </div>
  );
}

export function PineEditor({ e, onClose }: { e: ChartEngine; onClose: () => void }) {
  const [scripts, setScripts] = useState<PineScript[]>(loadPineScripts);
  const [activeId, setActiveId] = useState('');
  const [dirty, setDirty] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const lineRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const active = scripts.find((script) => script.id === activeId) ?? scripts[0];
  const diagnostics = useMemo(() => validatePine(active?.code ?? ''), [active?.code]);
  const errors = diagnostics.filter((item) => item.severity === 'error').length;
  const warnings = diagnostics.filter((item) => item.severity === 'warning').length;

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      savePineScripts(scripts);
      setDirty(false);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [dirty, scripts]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        savePineScripts(scripts);
        setDirty(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [scripts]);

  const updateActive = (patch: Partial<PineScript>) => {
    if (!active) return;
    setScripts((current) => current.map((script) => script.id === active.id
      ? { ...script, ...patch, updatedAt: Date.now() }
      : script));
    setDirty(true);
  };

  const create = () => {
    const script = createPineScript();
    setScripts((current) => [...current, script]);
    setActiveId(script.id);
    setDirty(true);
  };

  const duplicate = () => {
    if (!active) return;
    const script = createPineScript(`${active.name} copy`, active.code);
    setScripts((current) => [...current, script]);
    setActiveId(script.id);
    setDirty(true);
  };

  const remove = () => {
    if (!active || scripts.length === 1) return;
    if (!window.confirm(`Delete "${active.name}"?`)) return;
    const remaining = scripts.filter((script) => script.id !== active.id);
    setScripts(remaining);
    setActiveId(remaining[0].id);
    setDirty(true);
  };

  const save = () => {
    savePineScripts(scripts);
    setDirty(false);
  };
  const close = () => {
    save();
    onClose();
  };
  const launch = () => {
    if (!active) return;
    const inst = e.addPineScript(active);
    if (inst) {
      save();
      onClose();
      e.toast(`${active.name || 'Pine script'} added to chart`);
      window.setTimeout(() => e.toast(''), 1800);
    }
  };

  const syncScroll = () => {
    if (lineRef.current && editorRef.current) lineRef.current.scrollTop = editorRef.current.scrollTop;
  };

  return (
    <Modal title="Pine Script Editor" onClose={close} className="pine-dialog">
      <div className="pine-shell">
        <aside className="pine-library">
          <div className="pine-library-head">
            <div>
              <strong>My scripts</strong>
              <small>{scripts.length} saved</small>
            </div>
            <button className="btn sm on" onClick={create}>+ New</button>
          </div>
          <div className="pine-script-list">
            {scripts.map((script) => (
              <button key={script.id} className={script.id === active?.id ? 'selected' : ''} onClick={() => setActiveId(script.id)}>
                <span className="pine-script-icon">&lt;/&gt;</span>
                <span className="pine-script-copy">
                  <b>{script.name || 'Untitled indicator'}</b>
                  <small>{new Date(script.updatedAt).toLocaleDateString()}</small>
                </span>
              </button>
            ))}
          </div>
          <div className="pine-library-note">
            <span className="pine-tip-icon">✓</span>
            <p>Scripts are saved to this workspace and mirrored to the backend, so they will be here next time.</p>
          </div>
        </aside>

        <section className="pine-workspace">
          <div className="pine-editor-toolbar">
            <input
              className="pine-name"
              value={active?.name ?? ''}
              aria-label="Script name"
              placeholder="Script name"
              onChange={(event) => updateActive({ name: event.target.value })}
            />
            <span className={`pine-save-state ${dirty ? 'dirty' : ''}`}>
              <span className="pine-save-dot" /> {dirty ? 'Saving…' : 'Saved'}
            </span>
            <span className="grow" />
            <button className="btn sm" onClick={duplicate} disabled={!active} title="Duplicate this script">Duplicate</button>
            <button className="btn sm" onClick={remove} disabled={scripts.length === 1} title="Delete this script">Delete</button>
            <button className="btn sm" onClick={() => setShowHelp((value) => !value)}>{showHelp ? 'Editor' : 'Pine help'}</button>
            <button className="btn sm on" onClick={launch} disabled={!active} title="Run this supported Pine script on the chart">▶ Run on chart</button>
            <button className="btn sm on" onClick={save}>Save <kbd>Ctrl S</kbd></button>
          </div>

          {showHelp ? (
            <div className="pine-help">
              <h2>Quick Pine reference</h2>
              <p className="muted">Write Pine Script v5 in the editor. Your source is stored as-is for later editing.</p>
              <div className="pine-help-grid">
                <div><code>indicator("Name", overlay=true)</code><span>Declare an indicator</span></div>
                <div><code>input.int(20, "Length")</code><span>Add a user input</span></div>
                <div><code>ta.sma(close, length)</code><span>Calculate a moving average</span></div>
                <div><code>plot(value, "Line")</code><span>Draw a series</span></div>
              </div>
              <p className="pine-help-callout">Validation checks the script structure and common editor errors. It does not execute arbitrary code in the browser.</p>
            </div>
          ) : (
            <>
              <div className="pine-code-frame">
                <div className="pine-line-numbers" ref={lineRef} aria-hidden="true">
                  {(active?.code ?? '').split('\n').map((_, index) => <span key={index}>{index + 1}</span>)}
                </div>
                <textarea
                  ref={editorRef}
                  className="pine-code"
                  value={active?.code ?? ''}
                  spellCheck={false}
                  aria-label="Pine Script source"
                  onChange={(event) => updateActive({ code: event.target.value })}
                  onScroll={syncScroll}
                  onKeyDown={(event) => {
                    if (event.key === 'Tab') {
                      event.preventDefault();
                      const target = event.currentTarget;
                      const start = target.selectionStart;
                      const end = target.selectionEnd;
                      updateActive({ code: `${target.value.slice(0, start)}  ${target.value.slice(end)}` });
                      requestAnimationFrame(() => { target.selectionStart = target.selectionEnd = start + 2; });
                    }
                  }}
                />
              </div>
              <div className="pine-diagnostics">
                <div className="pine-diagnostics-head">
                  <b>Diagnostics</b>
                  <span className={errors ? 'dn' : 'up'}>{errors ? `${errors} error${errors > 1 ? 's' : ''}` : 'No errors'}</span>
                  {!!warnings && <span className="pine-warning-count">{warnings} warning{warnings > 1 ? 's' : ''}</span>}
                </div>
                {diagnostics.map((item, index) => <Diagnostic key={`${item.line}-${index}`} item={item} />)}
              </div>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}
