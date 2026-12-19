// Types for engine.js (the drawing engine ported as plain JS from the first app).
export interface Pt { t: number; p: number }
export interface Drawing { id: string; type: string; pts: Pt[]; props: Record<string, any>; hidden: boolean; locked: boolean }
export interface ToolDef { name: string; pts: number; props: Record<string, any> }

// What the chart gives the engine: coordinate mapping between pixels and time / price, plus hooks.
export interface DrawModel {
  tToX(t: number): number | null; xToT(x: number): number | null; tToL(t: number): number | null;
  pToY(p: number): number | null; yToP(y: number): number | null;
  barAtX(x: number): { t: number; o: number; h: number; l: number; c: number } | null;
  bars(): { b: { t: number; o: number; h: number; l: number; c: number }[]; n: number; tf: number };
  fmt(p: number): string; tf(): number; redraw(): void;
  askText(initial: string, x: number, y: number, cb: (v: string | null) => void): void;
  host: HTMLElement;
}

export class Drawings {
  constructor(m: DrawModel);
  items: Drawing[]; sel: Drawing | null; tool: string;
  magnet: boolean; stay: boolean; lockAll: boolean; hideAll: boolean;
  onTool: (t: string) => void; onChange: () => void; onSelect: (d: Drawing | null) => void;
  load(sym: string): void; setTool(t: string): void; busy(): boolean; select(d: Drawing | null): void;
  remove(d: Drawing): void; clear(): void; duplicate(d: Drawing): void; update(d: Drawing, fn: (d: Drawing) => void): void;
  undo(): void; redo(): void;
  down(x: number, y: number, w: number): boolean; move(x: number, y: number): void; up(x: number, y: number): void;
  key(e: KeyboardEvent): boolean; dbl(x: number, y: number, w: number): boolean; cursor(x: number, y: number, w: number): string;
  render(ctx: CanvasRenderingContext2D, w: number, h: number): void; openSettings(d: Drawing): void;
}
export const TOOLS: Record<string, ToolDef>;
export const GROUPS: { id: string; name: string; tools: string[] }[];
export function rgba(hex: string, a: number): string;
export function esc(s: unknown): string;
