import { LS } from '../lib/storage.ts';
import dailyHighLowCode from './scripts/daily-high-low.pine?raw';
import dailyReversalSignalsCode from './scripts/daily-reversal-signals.pine?raw';
import { parsePine } from './parser.ts';

export interface PineScript {
  id: string;
  name: string;
  code: string;
  createdAt: number;
  updatedAt: number;
}

export interface PineDiagnostic {
  line: number;
  message: string;
  severity: 'error' | 'warning' | 'info';
}

export const PINE_STORAGE_KEY = 'pineScripts';

export const STARTER_PINE = `//@version=5
indicator("My Pine Indicator", overlay=true)

length = input.int(20, "Length", minval=1)
average = ta.sma(close, length)

plot(average, "SMA", color=color.blue, linewidth=2)
`;

const makeId = () => `pine-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function createPineScript(name = 'Untitled indicator', code = STARTER_PINE): PineScript {
  const now = Date.now();
  return { id: makeId(), name, code, createdAt: now, updatedAt: now };
}

export function loadPineScripts(): PineScript[] {
  const saved = LS.get<unknown>(PINE_STORAGE_KEY, null);
  const builtIns = [
    createPineScript('Daily High & Low', dailyHighLowCode),
    createPineScript('Daily Level Reversal Signals', dailyReversalSignalsCode),
  ];
  if (!Array.isArray(saved)) {
    return [
      createPineScript('My Pine Indicator'),
      ...builtIns,
    ];
  }
  const scripts = saved.filter((x): x is PineScript =>
    !!x && typeof x === 'object' &&
    typeof (x as PineScript).id === 'string' &&
    typeof (x as PineScript).name === 'string' &&
    typeof (x as PineScript).code === 'string');
  if (!scripts.length) return [createPineScript('My Pine Indicator'), ...builtIns];
  return [...scripts, ...builtIns.filter((builtIn) => !scripts.some((script) => script.name === builtIn.name))];
}

export function savePineScripts(scripts: PineScript[]) {
  LS.set(PINE_STORAGE_KEY, scripts);
}

function lineOf(code: string, index: number) {
  return code.slice(0, index).split('\n').length;
}

/** Lightweight editor diagnostics. This checks common Pine structure without executing user code. */
export function validatePine(code: string): PineDiagnostic[] {
  const diagnostics: PineDiagnostic[] = [];
  const lines = code.split('\n');
  const firstCode = lines.find((line) => line.trim() && !line.trim().startsWith('//'))?.trim() ?? '';

  if (!firstCode) {
    diagnostics.push({ line: 1, message: 'Add a Pine script to validate.', severity: 'info' });
    return diagnostics;
  }
  const parsed = parsePine(code);
  diagnostics.push(...parsed.diagnostics.map((item) => ({ ...item, severity: item.severity as 'error' | 'warning' })));
  if (/\bstudy\s*\(/.test(code)) {
    diagnostics.push({ line: lineOf(code, code.search(/\bstudy\s*\(/)), message: 'study() is from Pine v4. Prefer indicator() in Pine v5.', severity: 'warning' });
  }
  if (!/\bplot[a-z]*\s*\(/.test(code) && !/\b(bgcolor|barcolor|plotshape|plotchar|hline)\s*\(/.test(code)) {
    diagnostics.push({ line: 1, message: 'No visual output found. Add plot(), plotshape(), hline(), or a color function.', severity: 'warning' });
  }

  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const stack: { char: string; index: number }[] = [];
  let quote = false;
  let escaped = false;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (ch === '"' && !escaped) quote = !quote;
    escaped = ch === '\\' && !escaped;
    if (quote) continue;
    if (pairs[ch]) stack.push({ char: ch, index: i });
    else if (Object.values(pairs).includes(ch)) {
      const last = stack.pop();
      if (!last || pairs[last.char] !== ch) {
        diagnostics.push({ line: lineOf(code, i), message: `Unexpected closing '${ch}'.`, severity: 'error' });
        break;
      }
    }
  }
  if (!quote) {
    const last = stack[stack.length - 1];
    if (last) diagnostics.push({ line: lineOf(code, last.index), message: `Missing closing '${pairs[last.char]}'.`, severity: 'error' });
  } else {
    diagnostics.push({ line: lineOf(code, code.lastIndexOf('"')), message: 'Unclosed string literal.', severity: 'error' });
  }
  return diagnostics;
}
