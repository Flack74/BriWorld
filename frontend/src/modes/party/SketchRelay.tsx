import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, Eraser, Film, Heart, Layers, Palette, PenLine, RotateCcw, Send, Sparkles, Undo2 } from 'lucide-react';
import { useArcadeControls, formatArcadeKey } from '@/hooks/useArcadeControls';
import type { PartyModeProps } from './types';
import './SketchRelay.css';

const WIDTH = 48;
const HEIGHT = 32;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const SKETCH_PALETTE = [
  { name: 'Paper', color: '#f7efdc' },
  { name: 'Ink', color: '#233237' },
  { name: 'Coral', color: '#e46a54' },
  { name: 'Ochre', color: '#e9aa47' },
  { name: 'Fern', color: '#659a6c' },
  { name: 'Azure', color: '#4895c5' },
  { name: 'Plum', color: '#8d6bb6' },
  { name: 'Rose', color: '#d9809f' },
] as const;

export function encodeSketch(pixels: Uint8Array): string[] {
  if (pixels.length !== WIDTH * HEIGHT) return [];
  let encoded = '';
  for (let i = 0; i < pixels.length; i += 2) encoded += ALPHABET[(pixels[i] & 7) * 8 + (pixels[i + 1] & 7)];
  return encoded.match(/.{128}/g) ?? [];
}
export function decodeSketch(drawing?: string): Uint8Array {
  const result = new Uint8Array(WIDTH * HEIGHT);
  if (typeof drawing !== 'string' || drawing.length !== result.length / 2) return result;
  for (let i = 0; i < drawing.length; i++) {
    const value = ALPHABET.indexOf(drawing[i]);
    if (value < 0) return new Uint8Array(result.length);
    result[i * 2] = Math.floor(value / 8);
    result[i * 2 + 1] = value % 8;
  }
  return result;
}

type RelayEntry = { kind: 'drawing' | 'caption'; text?: string; drawing?: string; by?: string; passed?: boolean; fidelity?: 'match' | 'twist' | 'restart' };
type RelayChain = { id: string; prompt: string; entries: RelayEntry[]; votes?: number };
type RelayData = {
  stage?: 'draw' | 'guess' | 'vote' | 'reveal';
  step?: number;
  steps?: number;
  prompt?: string;
  input?: RelayEntry;
  own?: RelayEntry;
  gallery?: RelayChain[];
  own_chain?: string;
  own_vote?: string;
  round_points?: Record<string, number>;
};
function validRelayEntry(raw: unknown): raw is RelayEntry {
  if(!raw||typeof raw!=='object')return false;
  const entry=raw as RelayEntry;
  if(entry.kind!=='drawing'&&entry.kind!=='caption')return false;
  if(entry.passed===true)return true;
  if(entry.kind==='caption')return typeof entry.text==='string'&&Array.from(entry.text).length<=100;
  return typeof entry.drawing==='string'&&entry.drawing.length===768&&/^[A-Za-z0-9_-]+$/.test(entry.drawing);
}
function safeGallery(raw: unknown): RelayChain[] {
  if(!Array.isArray(raw)||raw.length>8)return [];
  const ids=new Set<string>();
  for(const item of raw){
    if(!item||typeof item.id!=='string'||ids.has(item.id)||typeof item.prompt!=='string'||item.prompt.length>256||!Array.isArray(item.entries)||item.entries.length>4||!item.entries.every(validRelayEntry))return [];
    ids.add(item.id);
  }
  return raw;
}
type PencilPoint = { x: number; y: number };

const isDrawing = (pixels: Uint8Array) => pixels.reduce((n, pixel) => n + Number(pixel !== 0), 0) >= 4;
const emptyPaper = () => new Uint8Array(WIDTH * HEIGHT);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

// Match the server's actual rune/UTF-8 limits. A caption can be in any
// language but must contain a real letter or number. Reject invalid control
// or format characters before a player discovers the submission was denied.
export function captionValidation(value: string): string {
  const text=value.trim();
  if(Array.from(text).length<2) return 'Write at least two characters.';
  if(Array.from(text).length>100) return 'Use at most 100 characters.';
  let bytes=0;
  for(const ch of text) {
    const code=ch.codePointAt(0)!;
    if(code>=0xd800&&code<=0xdfff) return 'Remove invalid characters.';
    bytes+=code<0x80?1:code<0x800?2:code<0x10000?3:4;
  }
  if(bytes>256) return 'This caption is too long to share. Try a shorter sentence.';
  if(/[\p{Cc}\p{Cf}]/u.test(text)) return 'Use a single line, without invisible control characters.';
  if(!/[\p{L}\p{N}]/u.test(text)) return 'Describe the sketch using at least one letter or number.';
  return '';
}

function StudioMascot() {
  return <svg className="sr-mascot" viewBox="0 0 182 126" aria-hidden="true">
    <defs>
      <linearGradient id="sr-apron" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#dba35b"/><stop offset="1" stopColor="#bd6c48"/></linearGradient>
      <linearGradient id="sr-fur" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b6b5a1"/><stop offset="1" stopColor="#757b75"/></linearGradient>
    </defs>
    <ellipse cx="89" cy="106" rx="68" ry="12" fill="#192d32" opacity=".16"/>
    <path d="M39 97C10 77 19 60 36 68S53 84 53 93" fill="#797d71" stroke="#23343a" strokeWidth="2.5"/>
    <path d="M22 76l13-5m-9 14l17-7" stroke="#394448" strokeWidth="5"/>
    <g className="sr-mascot-bob">
      <path d="M67 65q-17 9-19 34l9 11h65l5-12q1-20-15-33" fill="url(#sr-apron)" stroke="#203038" strokeWidth="2.5"/>
      <path d="M62 78q30 25 58 0v29H60Z" fill="#e4ac61" stroke="#203038" strokeWidth="2.5"/>
      <path d="M73 94h34v12H73Z" rx="4" fill="#ca804d"/><path d="M76 97h28" stroke="#f5cb92" strokeWidth="2" strokeDasharray="2 3"/>
      <path d="M56 41Q38 7 66 17l14 19M101 36l16-22q26-6 14 30" fill="#707a76" stroke="#203038" strokeWidth="2.5"/>
      <path d="M54 29l8 7 9-2-7-10m52-1-10 12 14 4" fill="#edb1a1"/>
      <path d="M51 48Q65 23 92 26q34-2 44 29 5 21-18 33-29 13-54-5T51 48" fill="url(#sr-fur)" stroke="#203038" strokeWidth="2.5"/>
      <path d="M58 54q7-17 21-11l12 10 12-9q17-7 25 9l-8 17-17 2-12-8-11 8-16-4Z" fill="#344349"/>
      <path d="M76 65q14-4 17 1 2-5 14-2 15 3 12 13-14 16-41 6-10-5-9-11 1-4 7-7" fill="#f4e9d0"/>
      <circle cx="76" cy="56" r="5.7" fill="#f4ead4"/><circle cx="76" cy="56" r="2.7" fill="#203038"/><circle cx="110" cy="56" r="5.7" fill="#f4ead4"/><circle cx="110" cy="56" r="2.7" fill="#203038"/>
      <path d="M86 68q5-4 10 0l-5 5Z" fill="#203038"/><path d="M91 73q-2 6-8 5m8-5q3 6 8 3" fill="none" stroke="#203038" strokeWidth="1.7" strokeLinecap="round"/>
      <path d="M60 79l-12 12q1 13 16 10l11-9" fill="#a7a899" stroke="#203038" strokeWidth="2.2"/>
      <g className="sr-brush-hand">
        <path d="M119 81q14-10 19-19 13-2 13 8l-20 23" fill="#aaa898" stroke="#203038" strokeWidth="2.3"/>
        <path d="M133 76l19-39" stroke="#873f39" strokeWidth="5" strokeLinecap="round"/><path d="M151 39l-1-14 11-8 4 12-11 11Z" fill="#424d42" stroke="#203038" strokeWidth="1.2"/>
        <path d="M159 21l4-6m-10 9 3-7" stroke="#e9ac4c" strokeWidth="3" strokeLinecap="round"/>
      </g>
    </g>
    <path d="M16 42l4-12 7 10-8 5Zm143 46 5 13 6-7Zm-134 3 10 2-6 7Z" fill="#db9a58"/>
    <circle cx="153" cy="12" r="3" fill="#e3a755"/><circle cx="25" cy="56" r="3" fill="#ca7063"/>
  </svg>;
}

function paintPixelBoard(canvas: HTMLCanvasElement, pixels: Uint8Array, cursor?: PencilPoint) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.imageSmoothingEnabled = false;
  const scale = canvas.width / WIDTH;
  context.fillStyle = SKETCH_PALETTE[0].color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  let prev = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const value = pixels[y * WIDTH + x];
      if (value === 0) continue;
      if (value !== prev) context.fillStyle = SKETCH_PALETTE[value]?.color ?? SKETCH_PALETTE[0].color;
      prev = value;
      context.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  if (cursor) {
    context.strokeStyle = '#1c3235';
    context.lineWidth = Math.max(1.25, scale / 5);
    context.strokeRect(cursor.x * scale + .5, cursor.y * scale + .5, scale - 1, scale - 1);
    context.strokeStyle = '#fff6df';
    context.lineWidth = 1;
    context.strokeRect(cursor.x * scale + 2, cursor.y * scale + 2, scale - 4, scale - 4);
  }
}

function SketchPreview({ drawing, label = 'Sketch illustration' }: { drawing?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) paintPixelBoard(ref.current, decodeSketch(drawing));
  }, [drawing]);
  return <canvas ref={ref} width={576} height={384} className="sr-art-preview" aria-label={label} role="img"/>;
}

function SketchEditor({ editable, stageKey, onPass }: { editable: boolean; stageKey: string; onPass: (drawing: string[]) => void }) {
  const { settings, matchesKey } = useArcadeControls();
  const [pixels, setPixels] = useState<Uint8Array>(emptyPaper);
  const [color, setColor] = useState(1);
  const [brushSize, setBrushSize] = useState(2);
  const [undoCount, setUndoCount] = useState(0);
  const [cursor, setCursor] = useState<PencilPoint>({ x: 24, y: 16 });
  const [showCursor, setShowCursor] = useState(false);
  const pixelsRef = useRef(pixels);
  const history = useRef<Uint8Array[]>([]);
  const lineStart = useRef<PencilPoint | null>(null);
  const activePointer = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawFrame = useRef<number | null>(null);
  const flushBoard = useCallback(() => {
    if (drawFrame.current !== null) cancelAnimationFrame(drawFrame.current);
    drawFrame.current = null; setPixels(pixelsRef.current);
  }, []);
  const setBoard = useCallback((next: Uint8Array, batch = false) => {
    pixelsRef.current = next;
    if (!batch) { flushBoard(); return; }
    if (drawFrame.current === null) drawFrame.current = requestAnimationFrame(flushBoard);
  }, [flushBoard]);
  useEffect(() => () => { if (drawFrame.current !== null) cancelAnimationFrame(drawFrame.current); }, []);
  useEffect(() => {
    setBoard(emptyPaper()); history.current = []; setUndoCount(0); lineStart.current = null; activePointer.current = null;
    setCursor({ x: WIDTH / 2, y: HEIGHT / 2 }); setShowCursor(false);
  }, [stageKey, setBoard]);
  useEffect(() => { if (canvasRef.current) paintPixelBoard(canvasRef.current, pixels, showCursor ? cursor : undefined); }, [pixels, cursor, showCursor]);

  const remember = () => {
    history.current.push(pixelsRef.current.slice());
    if (history.current.length > 24) history.current.shift();
    setUndoCount(history.current.length);
  };
  const undo = () => {
    const previous = history.current.pop();
    if (previous) setBoard(previous);
    setUndoCount(history.current.length);
  };
  const clear = () => { remember(); setBoard(emptyPaper()); };

  const paintSegment = (next: Uint8Array, from: PencilPoint, to: PencilPoint) => {
    let x = from.x, y = from.y;
    const dx = Math.abs(to.x - x), sx = x < to.x ? 1 : -1, dy = -Math.abs(to.y - y), sy = y < to.y ? 1 : -1;
    let error = dx + dy;
    while (true) {
      for (let oy = -Math.floor((brushSize - 1) / 2); oy <= Math.floor(brushSize / 2); oy++) {
        for (let ox = -Math.floor((brushSize - 1) / 2); ox <= Math.floor(brushSize / 2); ox++) {
          const px = x + ox, py = y + oy;
          if (px >= 0 && px < WIDTH && py >= 0 && py < HEIGHT) next[py * WIDTH + px] = color;
        }
      }
      if (x === to.x && y === to.y) break;
      const doubled = 2 * error;
      if (doubled >= dy) { error += dy; x += sx; }
      if (doubled <= dx) { error += dx; y += sy; }
    }
  };
  const drawSegment = (from: PencilPoint, to: PencilPoint) => {
    const next = pixelsRef.current.slice(); paintSegment(next, from, to); setBoard(next);
  };
  const point = (event: {clientX:number;clientY:number}, area: DOMRect): PencilPoint => {
    if(area.width<=0||area.height<=0) return lineStart.current??{x:0,y:0};
    return {
      x: clamp(Math.floor((event.clientX - area.left) / area.width * WIDTH), 0, WIDTH - 1),
      y: clamp(Math.floor((event.clientY - area.top) / area.height * HEIGHT), 0, HEIGHT - 1),
    };
  };
  const onDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!editable || activePointer.current !== null || event.button !== 0) return;
    event.preventDefault();
    activePointer.current = event.pointerId;
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* pointer may have ended before capture */ }
    remember();
    setShowCursor(false);
    const next = point(event,event.currentTarget.getBoundingClientRect());
    lineStart.current = next;
    drawSegment(next, next);
  };
  const onMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!editable || activePointer.current !== event.pointerId || !lineStart.current) return;
    const area = event.currentTarget.getBoundingClientRect();
    const samples = event.nativeEvent.getCoalescedEvents?.();
    const board = pixelsRef.current.slice();
    // Android delivers batched finger movement; preserve the whole curve, not just its endpoint.
    for (const sample of samples?.length ? samples : [event]) {
      const next = point(sample,area);
      paintSegment(board,lineStart.current!,next); lineStart.current = next;
    }
    setBoard(board,true);
  };
  const onUp = (event: PointerEvent<HTMLCanvasElement>) => {
    if (activePointer.current === event.pointerId) {
      if(event.type==="pointerup" && editable && lineStart.current) { const last=point(event,event.currentTarget.getBoundingClientRect()); if(last.x!==lineStart.current.x||last.y!==lineStart.current.y) drawSegment(lineStart.current,last); }
      activePointer.current = null;
      lineStart.current = null;
      flushBoard();
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };
  const keyboard = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (!editable) return;
    if ((event.ctrlKey || event.metaKey) && event.code === "KeyZ") {event.preventDefault();undo();return;}
    const next = { ...cursor };
    if (matchesKey('moveLeft',event.code)) next.x--;
    else if (matchesKey('moveRight',event.code)) next.x++;
    else if (matchesKey('moveUp',event.code)) next.y--;
    else if (matchesKey('moveDown',event.code)) next.y++;
    else if (matchesKey('interact',event.code) || event.code === 'Space') {
      event.preventDefault(); setShowCursor(true); remember(); drawSegment(cursor, cursor); return;
    } else if (matchesKey('confirm',event.code)) { event.preventDefault(); if(!event.repeat&&isDrawing(pixelsRef.current)) onPass(encodeSketch(pixelsRef.current)); return; }
    else return;
    event.preventDefault();
    next.x = clamp(next.x, 0, WIDTH - 1); next.y = clamp(next.y, 0, HEIGHT - 1);
    if (event.shiftKey) { remember(); drawSegment(cursor, next); }
    setCursor(next); setShowCursor(true);
  };
  const ready = isDrawing(pixels);
  return <div className="sr-editor" data-tool-layout={settings.touchLayout} style={{ '--sr-tool-scale': settings.touchScale, '--sr-tool-opacity': settings.touchOpacity, '--sr-tool-gap': `${settings.touchSpacing}px` } as CSSProperties}>
    <div className="sr-paper-mat">
      <div className="sr-paper-corner sr-paper-corner--top"/><div className="sr-paper-corner sr-paper-corner--bottom"/>
      <div className="sr-viewfinder"><span><span className="sr-record"/> LIVE SKETCH</span><span>48 × 32 · 7 INKS</span></div>
      <canvas ref={canvasRef} width={576} height={384} className="sr-art-preview sr-draw-pad" tabIndex={editable ? 0 : -1} role="application" aria-label="Drawing canvas. Use direction keys to move, interact or Space to draw. Hold Shift while moving to paint a line." onFocus={() => setShowCursor(true)} onBlur={() => setShowCursor(false)} onKeyDown={keyboard} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={event => { if(activePointer.current===event.pointerId){activePointer.current = null; lineStart.current = null; flushBoard();} }} />
      <div className="sr-paper-caption"><span>Sketch freely with your finger, mouse or keyboard.</span><span>NO TEXT REQUIRED</span></div>
    </div>
    <aside className="sr-tool-panel" aria-label="Drawing tools">
      <div className="sr-tool-heading"><Palette size={16} aria-hidden="true"/> Inks</div>
      <div className="sr-colors" role="group" aria-label="Ink colors">
        {SKETCH_PALETTE.slice(1).map((ink, index) => <button key={ink.name} className="sr-swatch" type="button" aria-label={ink.name} title={ink.name} aria-pressed={color === index + 1} disabled={!editable} style={{ '--sr-ink': ink.color } as CSSProperties} onClick={() => setColor(index + 1)}>{color === index + 1 && <Check size={18}/>}</button>)}
        <button className="sr-swatch sr-swatch--eraser" type="button" aria-label="Eraser" title="Eraser" aria-pressed={color === 0} disabled={!editable} onClick={() => setColor(0)}><Eraser size={19}/></button>
      </div>
      <div className="sr-tool-heading"><PenLine size={16} aria-hidden="true"/> Brush</div>
      <div className="sr-brushes" role="group" aria-label="Brush size">
        {[1, 2, 3].map(size => <button type="button" key={size} aria-label={['Fine brush', 'Medium brush', 'Wide brush'][size - 1]} aria-pressed={brushSize === size} disabled={!editable} onClick={() => setBrushSize(size)}><span style={{ width: 5 + size * 5, height: 5 + size * 5 }}/></button>)}
      </div>
      <div className="sr-action-strip">
        <button type="button" className="sr-secondary-btn" disabled={!editable || undoCount === 0} onClick={undo}><Undo2 size={16}/> Undo</button>
        <button type="button" className="sr-secondary-btn" disabled={!editable || !pixels.some(x => x !== 0)} onClick={clear}><RotateCcw size={16}/> Clear</button>
      </div>
      <button type="button" className="sr-main-btn sr-pass-btn" disabled={!editable || !ready} onClick={() => {if(editable&&isDrawing(pixelsRef.current))onPass(encodeSketch(pixelsRef.current));}}><Send size={17}/> Pass drawing</button>
      <p className="sr-microcopy">At least 4 coloured pixels needed. Your art stays private until the gallery.</p>
      <details className="sr-key-help"><summary>Keyboard drawing</summary><small>Movement: {formatArcadeKey(settings.keys.moveLeft)} / {formatArcadeKey(settings.keys.moveRight)} / {formatArcadeKey(settings.keys.moveUp)} / {formatArcadeKey(settings.keys.moveDown)}. Paint: {formatArcadeKey(settings.keys.interact)} or Space. Hold Shift to draw lines. Confirm: {formatArcadeKey(settings.keys.confirm)}. Ctrl/⌘ + Z to undo.</small></details>
    </aside>
  </div>;
}

function RelayCard({ entry, index, showAuthor }: { entry: RelayEntry; index: number; showAuthor: boolean }) {
  return <article className="sr-film-card">
    <div className="sr-film-label"><span>{String(index + 1).padStart(2, '0')} / {entry.kind === 'drawing' ? 'Sketch' : 'Caption'}</span>{showAuthor && <span className="sr-author">{entry.by ?? 'Unknown'}</span>}</div>
    {entry.passed ? <div className="sr-passed-card"><Film size={22}/><p>Turn passed</p><small>No submission</small></div> :
      entry.kind === 'drawing' ? <SketchPreview drawing={entry.drawing} label="Relay drawing"/> :
        <div className="sr-caption-paper"><span aria-hidden="true">“</span><p>{entry.text}</p><span aria-hidden="true">”</span></div>}
    {showAuthor&&entry.kind==='caption'&&!entry.passed&&entry.fidelity&&<div className={'sr-fidelity sr-fidelity--'+entry.fidelity}>{entry.fidelity==='match'?<>Clue recognized <strong>+40 · Artist +15</strong></>:entry.fidelity==='restart'?'Relay revived after a pass':'Unexpected twist'}</div>}
  </article>;
}

function Gallery({ gallery, ownChain, ownVote, voting, locked, active, onVote, roundPoints, username }: {
  gallery: RelayChain[]; ownChain?: string; ownVote?: string; voting: boolean; locked: boolean; active: boolean; onVote: (id: string) => void; roundPoints?: Record<string, number>; username: string;
}) {
  const [index, setIndex] = useState(0);
  const current = gallery[Math.min(index, gallery.length - 1)];
  if (!current) return <p className="sr-microcopy">The gallery is being prepared.</p>;
  const favorite = ownVote === current.id;
  return <div className="sr-gallery">
    <div className="sr-gallery-top">
      <div><p className="sr-overline"><Film size={16}/> The film room</p><h3>One prompt, many stories.</h3><p className="sr-subtle">See how the original clue travelled through every hand.</p></div>
      <div className="sr-nav-controls">
        <button type="button" className="sr-icon-btn" aria-label="Previous relay" onClick={() => setIndex((index - 1 + gallery.length) % gallery.length)}><ChevronLeft/></button>
        <span aria-live="polite">{index + 1}/{gallery.length}</span>
        <button type="button" className="sr-icon-btn" aria-label="Next relay" onClick={() => setIndex((index + 1) % gallery.length)}><ChevronRight/></button>
      </div>
    </div>
    <div className="sr-film-tabs" aria-label="Relay film strips" role="group">
      {gallery.map((item, i) => <button type="button" onClick={() => setIndex(i)} key={item.id} aria-pressed={index === i} className="sr-film-tab"><span>Film {String(i + 1).padStart(2, '0')}</span>{ownChain === item.id && <small>Your start</small>}{ownVote === item.id && <Heart size={13} fill="currentColor"/>}</button>)}
    </div>
    <div className="sr-film-root" key={current.id}>
      <div className="sr-original-card"><div className="sr-overline">Original prompt</div><h4>{current.prompt}</h4><p>{current.entries.length} hands, one very surprising journey.</p></div>
      <div className="sr-film-grid" style={{"--sr-film-count":Math.min(4,Math.max(2,current.entries.length))} as CSSProperties}>
        {current.entries.map((entry, i) => <RelayCard key={i} entry={entry} index={i} showAuthor={!voting}/>)}
      </div>
      <div className="sr-gallery-footer">
        {voting ? <>
          <p>{ownChain === current.id ? 'You started this relay. Choose another favourite.' : locked ? 'Your vote is locked.' : 'Which transformation made you laugh the most?'}</p>
          <button type="button" className="sr-main-btn" disabled={!active || locked || ownChain === current.id} onClick={() => onVote(current.id)}><Heart size={18} fill={favorite ? 'currentColor' : 'none'}/>{favorite ? 'Your favourite' : 'Vote for this relay'}</button>
        </> : <><span className="sr-vote-count"><Heart size={19} fill="currentColor"/> {current.votes ?? 0} favourite{current.votes === 1 ? '' : 's'}</span><strong>+{roundPoints?.[username] ?? 0} points this round</strong></>}
      </div>
      {!voting&&<p className="sr-scoring-note">Each contribution +20 · Each favourite +10 per contributor · Recognize the previous clue +40 (artist +15).</p>}
    </div>
  </div>;
}

export default function SketchRelay({ state, username, onAction, timeRemaining }: PartyModeProps) {
  const {settings}=useArcadeControls();
  const data = (state.data&&typeof state.data==='object'?state.data:{}) as RelayData;
  const stage = data.stage ?? 'draw';
  const steps = Number.isInteger(data.steps)?Math.min(4,Math.max(1,data.steps!)):1;
  const step = Number.isInteger(data.step)?Math.min(steps,Math.max(1,data.step!)):1;
  const stageKey = `${state.round}:${step}:${stage}`;
  const input=validRelayEntry(data.input)?data.input:undefined;
  const gallery=safeGallery(data.gallery);
  const validPrompt=typeof data.prompt==='string'&&data.prompt.length>0&&data.prompt.length<=256;
  const envelopeReady=stage==='draw'?(step===1?validPrompt:input?.kind==='caption'):stage==='guess'?input?.kind==='drawing':stage==='vote'?gallery.length>=2:false;
  const [caption, setCaption] = useState('');
  useEffect(() => setCaption(''), [stageKey]);
  const active = Object.prototype.hasOwnProperty.call(state.scores, username);
  const locked = Array.isArray(state.locked) && state.locked.includes(username);
  const editable = active && state.phase === 'playing' && !locked && timeRemaining > 0 && envelopeReady;
  const now = Math.max(0, timeRemaining);
  const voting = stage === 'vote';
  const displayCaption = locked ? data.own?.text ?? '' : caption;
  const captionIssue=captionValidation(displayCaption);
  const prompt = (validPrompt?data.prompt:undefined) || input?.text || (input?.passed ? 'Invent a scene for the missing clue.' : 'Waiting for your private clue.');
  return <section className="bw-party-stage sr-stage" data-party="sketch-relay" data-reduced-motion={settings.reducedMotion} aria-label="Sketch Relay game">
    <header className="sr-studio-bar">
      <div className="sr-brand-copy"><p className="sr-overline"><Layers size={15}/> THE PLAYFUL PRESS / SKETCH CLUB</p><h2>Sketch Relay</h2><p>{state.instruction}</p></div><StudioMascot/>
    </header>
    <div className="sr-session-strip">
      <div><span className="sr-strip-label">ROUND</span><strong>{state.round} <span>/ {state.total}</span></strong></div>
      <div className="sr-stage-steps" aria-label="Relay steps">{Array.from({length: steps}, (_, i) => <span key={i} className={stage === 'vote' || stage === 'reveal' || i + 1 < step ? 'sr-step sr-step--complete' : i + 1 === step ? 'sr-step sr-step--current' : 'sr-step'} title={i % 2 === 0 ? 'Draw' : 'Caption'}>{i % 2 === 0 ? <PenLine size={15}/> : <Film size={15}/>}</span>)}<span className={stage === 'vote' || stage === 'reveal' ? 'sr-step sr-step--current' : 'sr-step'} title="Gallery"><Heart size={15}/></span></div>
      <div className="sr-clock" aria-live="off"><span className="sr-strip-label">TIME LEFT</span><strong>{now}s</strong></div>
    </div>
    {(stage === 'draw' || stage === 'guess') && !active ? <div className="sr-waiting"><Film size={32}/><h3>Behind the scenes</h3><p>Private sketches stay hidden until the gallery opens.</p></div> : null}
    {(stage === 'draw' || stage === 'guess')&&active&&!envelopeReady&&!locked&&<p className="sr-microcopy" role="status">Waiting for your private envelope. Controls will unlock when it arrives.</p>}
    {stage === 'draw' && active && <div className="sr-workspace">
      <div className="sr-prompt-card"><div><span className="sr-overline"><Sparkles size={14}/> {step === 1 ? 'Secret assignment' : 'A previous player’s caption'}</span><h3>{prompt}</h3><p>Draw what you imagine. Try not to write words in your sketch.</p></div><span className="sr-stamp">DRAW<br/><small>PASS {step}</small></span></div>
      {locked ? <div className="sr-lock-card"><div className="sr-lock-mark"><Check size={22}/></div><h3>Drawing passed!</h3><p>Another player will have to interpret it. Watch for the next envelope.</p><div className="sr-locked-preview"><SketchPreview drawing={data.own?.drawing} label="Your submitted drawing"/></div></div> : <SketchEditor editable={editable} stageKey={stageKey} onPass={choices => onAction({ kind: 'draw', choices })}/>}
    </div>}
    {stage === 'guess' && active && <div className="sr-workspace">
      <div className="sr-guess-layout">
        <div className="sr-guess-image"><div className="sr-overline"><Film size={15}/> Received sketch / anonymous</div>{input?.passed ? <div className="sr-passed-card"><Film size={30}/><p>The previous artist passed.</p><small>Invent a scene to keep this relay going!</small></div> : <SketchPreview drawing={input?.drawing} label="Anonymous drawing to caption"/>}</div>
        <form className="sr-guess-card" onSubmit={event => { event.preventDefault(); if (editable && !captionIssue) onAction({ kind: 'caption', text: displayCaption.trim() }); }}>
          <div className="sr-overline">Your interpretation</div><h3>{locked ? 'Caption passed!' : 'What is happening?'}</h3>
          <p className="sr-subtle">{locked ? 'The next player receives only your caption.' : 'Describe the scene in one short sentence. Funny guesses are welcome.'}</p>
          <textarea aria-label="Your caption" placeholder="A raccoon doing the moonwalk…" rows={4} maxLength={200} aria-invalid={!!displayCaption&&!!captionIssue} aria-describedby="sr-caption-hint" value={displayCaption} disabled={!editable} onChange={event => setCaption(event.target.value)}/>
          <div className="sr-caption-meta"><span>Private to you</span><span>{Array.from(displayCaption).length}/100</span></div><p id="sr-caption-hint" className="sr-caption-hint" aria-live="polite">{!locked&&displayCaption&&captionIssue?captionIssue:""}</p>
          <button className="sr-main-btn" type="submit" disabled={!editable || !!captionIssue}>{locked ? <Check size={18}/> : <Send size={18}/>} {locked ? 'Caption locked' : 'Pass caption'}</button>
        </form>
      </div>
    </div>}
    {(voting || stage === 'reveal') && <Gallery key={state.round} gallery={gallery} voting={voting} ownChain={data.own_chain} ownVote={data.own_vote} locked={locked} active={editable} onVote={id => onAction({kind:'vote', choice:id})} roundPoints={data.round_points} username={username}/>}
    {state.phase === 'playing' && <div className="sr-status-line"><span className="sr-status-pulse"/>{state.locked.length} / {Object.keys(state.scores).length} {stage === 'vote' ? 'votes in' : 'envelopes sealed'}. {locked ? 'Waiting for your friends.' : 'Everyone moves on together.'}</div>}
  </section>;
}
