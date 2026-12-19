/**
 * A deliberately small, token-based Pine metadata parser.
 *
 * This is not the execution runtime. It parses declarations and input calls
 * without evaluating user code, so the UI can safely decide whether a script
 * is an indicator, strategy, or library and generate its settings controls.
 */

export type PineKind = 'indicator' | 'strategy' | 'library' | 'unknown';
export type PineInputType = 'int' | 'float' | 'bool' | 'string' | 'source' | 'color' | 'timeframe' | 'symbol' | 'time' | 'session' | 'text_area' | 'enum' | 'input';
export type PineLiteral = string | number | boolean | null;

export interface PineInputMeta {
  id: string;
  variable: string;
  type: PineInputType;
  defaultValue: PineLiteral;
  title: string;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  group?: string;
  inline?: string;
  tooltip?: string;
  confirm?: boolean;
  display?: string;
}

export interface PineDeclaration {
  kind: Exclude<PineKind, 'unknown'>;
  title: string;
  shorttitle?: string;
  properties: Record<string, PineLiteral>;
}

export interface PineMetadata {
  version: number | null;
  kind: PineKind;
  declaration?: PineDeclaration;
  inputs: PineInputMeta[];
  sourceHash: string;
  diagnostics: { line: number; message: string; severity: 'error' | 'warning' }[];
}

interface Token {
  value: string;
  kind: 'id' | 'number' | 'string' | 'punct';
  start: number;
  end: number;
}

interface CallArgument {
  positional: Token[];
  named?: { key: string; value: Token[] };
}

const declarationNames = new Set(['indicator', 'strategy', 'library']);
const inputMethods = new Set<PineInputType>([
  'int', 'float', 'bool', 'string', 'source', 'color', 'timeframe', 'symbol', 'time', 'session', 'text_area', 'enum',
]);

function lineOf(code: string, offset: number) {
  return code.slice(0, offset).split('\n').length;
}

function lex(code: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && code[i + 1] === '/') {
      const end = code.indexOf('\n', i + 2);
      i = end < 0 ? code.length : end;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end < 0 ? code.length : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch, start = i++;
      let value = '';
      while (i < code.length) {
        if (code[i] === '\\' && i + 1 < code.length) { value += code[i + 1]; i += 2; continue; }
        if (code[i] === quote) { i++; break; }
        value += code[i++];
      }
      out.push({ value, kind: 'string', start, end: i });
      continue;
    }
    const number = code.slice(i).match(/^(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?/);
    if (number) {
      out.push({ value: number[0], kind: 'number', start: i, end: i + number[0].length });
      i += number[0].length;
      continue;
    }
    const id = code.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (id) {
      out.push({ value: id[0], kind: 'id', start: i, end: i + id[0].length });
      i += id[0].length;
      continue;
    }
    const two = code.slice(i, i + 2);
    if (two === '=>' || two === '==' || two === '!=') {
      out.push({ value: two, kind: 'punct', start: i, end: i + 2 }); i += 2; continue;
    }
    out.push({ value: ch, kind: 'punct', start: i, end: i + 1 });
    i++;
  }
  return out;
}

function matchingParen(tokens: Token[], open: number): number {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i].value === '(') depth++;
    else if (tokens[i].value === ')' && --depth === 0) return i;
  }
  return -1;
}

function splitArguments(tokens: Token[]): CallArgument[] {
  const out: CallArgument[] = [];
  let start = 0, depth = 0;
  const push = (end: number) => {
    const part = tokens.slice(start, end);
    if (!part.length) return;
    let nested = 0, equals = -1;
    for (let i = 0; i < part.length; i++) {
      if (['(', '[', '{'].includes(part[i].value)) nested++;
      else if ([')', ']', '}'].includes(part[i].value)) nested--;
      else if (part[i].value === '=' && nested === 0) { equals = i; break; }
    }
    if (equals > 0 && part[0].kind === 'id')
      out.push({ positional: [], named: { key: part[0].value, value: part.slice(equals + 1) } });
    else out.push({ positional: part });
  };
  for (let i = 0; i < tokens.length; i++) {
    if (['(', '[', '{'].includes(tokens[i].value)) depth++;
    else if ([')', ']', '}'].includes(tokens[i].value)) depth--;
    else if (tokens[i].value === ',' && depth === 0) { push(i); start = i + 1; }
  }
  push(tokens.length);
  return out;
}

function namedArg(args: CallArgument[], key: string): Token[] | undefined {
  return args.find((arg) => arg.named?.key === key)?.named?.value;
}

function positionalArg(args: CallArgument[], index: number): Token[] | undefined {
  return args.filter((arg) => !arg.named)[index]?.positional;
}

function literal(tokens: Token[] | undefined): PineLiteral {
  if (!tokens?.length) return null;
  if (tokens.length === 1) {
    const token = tokens[0];
    if (token.kind === 'string') return token.value;
    if (token.kind === 'number') return Number(token.value);
    if (token.value === 'true') return true;
    if (token.value === 'false') return false;
    if (token.value === 'na') return null;
  }
  return tokens.map((token) => token.kind === 'string' ? `"${token.value}"` : token.value).join('');
}

function stringLiteral(tokens: Token[] | undefined, fallback: string) {
  const value = literal(tokens);
  return typeof value === 'string' ? value : fallback;
}

function numberLiteral(tokens: Token[] | undefined): number | undefined {
  const value = literal(tokens);
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function boolLiteral(tokens: Token[] | undefined): boolean | undefined {
  const value = literal(tokens);
  return typeof value === 'boolean' ? value : undefined;
}

function optionsLiteral(tokens: Token[] | undefined): string[] | undefined {
  if (!tokens?.length || tokens[0].value !== '[' || tokens[tokens.length - 1].value !== ']') return undefined;
  return splitArguments(tokens.slice(1, -1)).map((arg) => stringLiteral(arg.positional, '')).filter(Boolean);
}

function stableHash(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function declarationAt(tokens: Token[], index: number) {
  const open = index + 1;
  if (tokens[open]?.value !== '(') return undefined;
  const close = matchingParen(tokens, open);
  if (close < 0) return undefined;
  const args = splitArguments(tokens.slice(open + 1, close));
  const kind = tokens[index].value as Exclude<PineKind, 'unknown'>;
  const title = stringLiteral(positionalArg(args, 0), kind);
  const shorttitle = stringLiteral(namedArg(args, 'shorttitle'), '');
  const properties: Record<string, PineLiteral> = {};
  for (const arg of args) if (arg.named) {
    const value = literal(arg.named.value);
    if (value !== null) properties[arg.named.key] = value;
  }
  return {
    close,
    declaration: {
      kind, title, ...(shorttitle ? { shorttitle } : {}), properties,
    } satisfies PineDeclaration,
  };
}

function inputAt(tokens: Token[], index: number) {
  let method: PineInputType = 'input', open = index + 1;
  if (tokens[index + 1]?.value === '.' && inputMethods.has(tokens[index + 2]?.value as PineInputType)) {
    method = tokens[index + 2].value as PineInputType;
    open = index + 3;
  }
  if (tokens[open]?.value !== '(') return undefined;
  const close = matchingParen(tokens, open);
  if (close < 0) return undefined;
  const args = splitArguments(tokens.slice(open + 1, close));
  const variable = tokens[index - 1]?.value === '=' ? tokens[index - 2]?.value : undefined;
  if (!variable) return { close, input: undefined };
  const defaultValue = literal(namedArg(args, 'defval') ?? positionalArg(args, 0));
  const input: PineInputMeta = {
    id: `input:${variable}`,
    variable,
    type: method,
    defaultValue,
    title: stringLiteral(namedArg(args, 'title') ?? positionalArg(args, 1), variable),
  };
  const min = numberLiteral(namedArg(args, 'minval')), max = numberLiteral(namedArg(args, 'maxval'));
  const step = numberLiteral(namedArg(args, 'step'));
  const group = stringLiteral(namedArg(args, 'group'), ''), inline = stringLiteral(namedArg(args, 'inline'), '');
  const tooltip = stringLiteral(namedArg(args, 'tooltip'), ''), display = stringLiteral(namedArg(args, 'display'), '');
  if (min != null) input.min = min;
  if (max != null) input.max = max;
  if (step != null) input.step = step;
  if (group) input.group = group;
  if (inline) input.inline = inline;
  if (tooltip) input.tooltip = tooltip;
  if (display) input.display = display;
  const confirm = boolLiteral(namedArg(args, 'confirm'));
  if (confirm != null) input.confirm = confirm;
  const options = optionsLiteral(namedArg(args, 'options'));
  if (options?.length) input.options = options;
  return { close, input };
}

export function parsePine(code: string): PineMetadata {
  const tokens = lex(code);
  const diagnostics: PineMetadata['diagnostics'] = [];
  const versionMatch = code.match(/^\s*\/\/@version=(\d+)/m);
  let version = versionMatch ? Number(versionMatch[1]) : null;
  let declaration: PineDeclaration | undefined;
  const inputs: PineInputMeta[] = [];
  const seenInputs = new Set<string>();

  for (let i = 0; i < tokens.length; i++) {
    if (declarationNames.has(tokens[i].value) && tokens[i + 1]?.value === '(') {
      const found = declarationAt(tokens, i);
      if (!found) {
        diagnostics.push({ line: lineOf(code, tokens[i].start), message: `Could not parse ${tokens[i].value} declaration.`, severity: 'error' });
      } else if (declaration) {
        diagnostics.push({ line: lineOf(code, tokens[i].start), message: 'Multiple script declarations found.', severity: 'error' });
      } else {
        declaration = found.declaration;
        i = found.close;
      }
      continue;
    }
    if (tokens[i].value === 'input') {
      const found = inputAt(tokens, i);
      if (found) {
        if (found.input && !seenInputs.has(found.input.id)) {
          inputs.push(found.input);
          seenInputs.add(found.input.id);
        }
        i = found.close;
      }
    }
  }
  if (!version) {
    diagnostics.push({ line: 1, message: 'Missing Pine version header.', severity: 'warning' });
    version = null;
  }
  if (!declaration) diagnostics.push({ line: 1, message: 'No indicator(), strategy(), or library() declaration found.', severity: 'error' });
  return {
    version,
    kind: declaration?.kind ?? 'unknown',
    declaration,
    inputs,
    sourceHash: stableHash(code),
    diagnostics,
  };
}
