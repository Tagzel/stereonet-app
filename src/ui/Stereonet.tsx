import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtAngle, fmtLine, fmtPlane, lineToVector, poleOf, type Line, type Plane } from '../geometry';
import { greatCirclePoints, netGrid, projectLine, smallCirclePolylines, type NetPoint, type NetType } from '../projection/projection';
import { lineAtPoint, resolveClick, type ClickMode, type ClickResult, type Snap } from './clickTools';
import type { Drawable, Item } from './model';

const R = 200; // net radius in SVG units
const PAD = 34;
const SIZE = 2 * (R + PAD);

/** Net coordinates (y up) → SVG coordinates (y down). */
const toSvg = (p: NetPoint) => ({ x: p.x * R, y: -p.y * R });
const pathOf = (pts: NetPoint[]) =>
  pts.map((p, i) => `${i ? 'L' : 'M'}${(p.x * R).toFixed(2)},${(-p.y * R).toFixed(2)}`).join('');

interface Props {
  net: NetType;
  items: Item[];
  derived: Drawable[];
  showGrid: boolean;
  mode: ClickMode;
  snap: Snap;
  onAddLine: (l: Line) => void;
  onAddPlane: (p: Plane) => void;
}

export function Stereonet({ net, items, derived, showGrid, mode, snap, onAddLine, onAddPlane }: Props) {
  const grid = useMemo(() => netGrid(net), [net]);
  const svgRef = useRef<SVGSVGElement>(null);
  const [cursor, setCursor] = useState<Line | null>(null);
  /** First point picked in "plane through 2 points" mode. */
  const [first, setFirst] = useState<Line | null>(null);
  const [pressed, setPressed] = useState(false);

  // Changing mode abandons a half-finished two-point pick; Escape does too.
  useEffect(() => setFirst(null), [mode]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFirst(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function lineAtEvent(e: React.PointerEvent<SVGSVGElement>): Line | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SIZE - SIZE / 2;
    const sy = ((e.clientY - rect.top) / rect.height) * SIZE - SIZE / 2;
    return lineAtPoint({ x: sx / R, y: -sy / R }, net);
  }

  const preview: ClickResult | null = cursor ? resolveClick(mode, cursor, snap, first) : null;

  // Press, optionally drag to adjust, release to add. Works the same for mouse, pen and touch.
  function onDown(e: React.PointerEvent<SVGSVGElement>) {
    if (mode === 'none' || e.button !== 0) return;
    const l = lineAtEvent(e);
    if (!l) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPressed(true);
    setCursor(l);
  }

  function onUp(e: React.PointerEvent<SVGSVGElement>) {
    if (!pressed) return;
    setPressed(false);
    const l = lineAtEvent(e);
    if (!l) return;
    const r = resolveClick(mode, l, snap, first);
    if (!r) return;
    if (r.kind === 'line') onAddLine(r.line);
    else if (r.kind === 'first') setFirst(r.line);
    else if (r.kind === 'plane') { onAddPlane(r.plane); setFirst(null); }
    if (e.pointerType !== 'mouse') setCursor(null);
  }

  const planeLabel = (p: Plane) => {
    // Label at the dip point (middle of the great circle).
    const q = toSvg(projectLine({ trend: p.dipDirection, plunge: p.dip }, net));
    return q;
  };

  return (
    <figure className="net">
      <svg
        ref={svgRef}
        viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`${net === 'equal-area' ? 'Equal-area (Schmidt)' : 'Equal-angle (Wulff)'} stereonet, lower hemisphere`}
        className={mode === 'none' ? undefined : 'picking'}
        onPointerMove={(e) => setCursor(lineAtEvent(e))}
        onPointerLeave={() => { if (!pressed) setCursor(null); }}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => { setPressed(false); setCursor(null); }}
      >
        <defs>
          <clipPath id="primitive">
            <circle r={R} />
          </clipPath>
        </defs>
        <circle r={R} className="net-bg" />
        {showGrid && (
          <g className="grid" clipPath="url(#primitive)">
            {grid.greatCircles.map((pts, i) => <path key={`g${i}`} d={pathOf(pts)} />)}
            {grid.smallCircles.map((pts, i) => <path key={`s${i}`} d={pathOf(pts)} />)}
            <line x1={-R} y1={0} x2={R} y2={0} />
            <line x1={0} y1={-R} x2={0} y2={R} />
          </g>
        )}
        <circle r={R} className="primitive" />
        {[0, 90, 180, 270].map((az) => {
          const a = (az * Math.PI) / 180;
          const x = Math.sin(a);
          const y = -Math.cos(a);
          return (
            <g key={az} className="cardinal">
              <line x1={x * R} y1={y * R} x2={x * (R + 8)} y2={y * (R + 8)} />
              <text x={x * (R + 20)} y={y * (R + 20)} dominantBaseline="middle" textAnchor="middle">
                {['N', 'E', 'S', 'W'][az / 90]}
              </text>
            </g>
          );
        })}
        <circle r={2} className="centre" />

        {/* Highlighted (hovered or open) results are drawn last, on top. */}
        {[...derived.filter((d) => !d.active), ...derived.filter((d) => d.active)].map((d, i) => (
          <DerivedMark key={`d${i}`} d={d} net={net} />
        ))}

        {items.filter((it) => it.visible).map((it) => {
          if (it.kind === 'plane') {
            const lp = planeLabel(it.plane);
            const pp = toSvg(projectLine(poleOf(it.plane), net));
            return (
              <g key={it.id} style={{ color: it.color }}>
                <path d={pathOf(greatCirclePoints(it.plane, net))} className="plane">
                  <title>{`${it.label}: ${fmtPlane(it.plane)}`}</title>
                </path>
                <text x={lp.x + 6} y={lp.y - 6} className="label">{it.label}</text>
                {it.showPole && (
                  <g transform={`translate(${pp.x},${pp.y})`}>
                    <rect x={-4} y={-4} width={8} height={8} className="pole" />
                    <text x={7} y={-6} className="label small">{`π${it.label}`}</text>
                    <title>{`Pole to ${it.label}: ${fmtLine(poleOf(it.plane))}`}</title>
                  </g>
                )}
              </g>
            );
          }
          const p = toSvg(projectLine(it.line, net));
          return (
            <g key={it.id} style={{ color: it.color }} transform={`translate(${p.x},${p.y})`}>
              <circle r={5} className="point" />
              <text x={7} y={-7} className="label">{it.label}</text>
              <title>{`${it.label}: ${fmtLine(it.line)}`}</title>
            </g>
          );
        })}

        <PickPreview net={net} first={first} preview={preview} />
      </svg>
      <figcaption>
        <span>{net === 'equal-area' ? 'Equal-area (Schmidt) net' : 'Equal-angle (Wulff) net'} · lower hemisphere</span>
        <span className="cursor" aria-live="polite">
          {preview
            ? preview.kind === 'error'
              ? first
                ? `First point ${fmtLine(first)}. ${preview.text} (Esc to cancel)`
                : preview.text
              : `${pressed ? 'Release' : 'Click'} to add ${preview.text}`
            : cursor
                ? `Cursor: ${fmtLine(cursor)}`
                : ' '}
        </span>
      </figcaption>
    </figure>
  );
}

/** Ghost of what a click would add, plus the first point of a two-point pick. */
function PickPreview({ net, first, preview }: { net: NetType; first: Line | null; preview: ClickResult | null }) {
  const firstAt = first && toSvg(projectLine(first, net));
  return (
    <g className="pick-preview" pointerEvents="none">
      {firstAt && <circle cx={firstAt.x} cy={firstAt.y} r={6} className="pick-first" />}
      {preview?.kind === 'plane' && (
        <>
          <path d={pathOf(greatCirclePoints(preview.plane, net))} className="pick-plane" />
          <PickMark at={toSvg(projectLine(poleOf(preview.plane), net))} square />
        </>
      )}
      {(preview?.kind === 'line' || preview?.kind === 'first') && <PickMark at={toSvg(projectLine(preview.line, net))} />}
    </g>
  );
}

function PickMark({ at, square }: { at: { x: number; y: number }; square?: boolean }) {
  return square ? (
    <rect x={at.x - 4.5} y={at.y - 4.5} width={9} height={9} className="pick-mark" />
  ) : (
    <circle cx={at.x} cy={at.y} r={5.5} className="pick-mark" />
  );
}

/** A derived plane (dashed great circle), line (hollow triangle) or cone (small circle). */
function DerivedMark({ d, net }: { d: Drawable; net: NetType }) {
  const cls = d.active ? ' active' : '';
  if (d.kind === 'plane') {
    const at = toSvg(projectLine({ trend: d.plane.dipDirection, plunge: d.plane.dip }, net));
    return (
      <g>
        <path d={pathOf(greatCirclePoints(d.plane, net))} className={`derived-plane${cls}`}>
          <title>{d.label ? `${d.label}: ${fmtPlane(d.plane)}` : fmtPlane(d.plane)}</title>
        </path>
        {d.label && <text x={at.x + 6} y={at.y + 14} className={`label derived-label${cls}`}>{d.label}</text>}
      </g>
    );
  }
  if (d.kind === 'cone') {
    const at = toSvg(projectLine(d.axis, net));
    return (
      <g>
        {smallCirclePolylines(lineToVector(d.axis), d.angle, net).map((pts, i) => (
          <path key={i} d={pathOf(pts)} className={`derived-cone${cls}`} />
        ))}
        <title>{`${d.label ?? 'cone'}: ${fmtAngle(d.angle, 1)}° around ${fmtLine(d.axis)}`}</title>
        {d.label && <text x={at.x - 8} y={at.y - 10} textAnchor="end" className={`label derived-label${cls}`}>{d.label}</text>}
      </g>
    );
  }
  const at = toSvg(projectLine(d.line, net));
  return (
    <g className={`derived-line${cls}`} transform={`translate(${at.x},${at.y})`}>
      <polygon points="0,-7 6.5,4.5 -6.5,4.5" />
      {d.label && <text x={8} y={12} className={`label derived-label${cls}`}>{d.label}</text>}
      <title>{d.label ? `${d.label}: ${fmtLine(d.line)}` : fmtLine(d.line)}</title>
    </g>
  );
}
