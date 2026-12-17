import { useMemo, useRef, useState } from 'react';
import { fmtLine, fmtPlane, poleOf, vectorToLine, type Line, type Plane } from '../geometry';
import { greatCirclePoints, netGrid, projectLine, unprojectPoint, type NetPoint, type NetType } from '../projection/projection';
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
}

export function Stereonet({ net, items, derived, showGrid }: Props) {
  const grid = useMemo(() => netGrid(net), [net]);
  const svgRef = useRef<SVGSVGElement>(null);
  const [cursor, setCursor] = useState<Line | null>(null);

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SIZE - SIZE / 2;
    const sy = ((e.clientY - rect.top) / rect.height) * SIZE - SIZE / 2;
    const v = unprojectPoint({ x: sx / R, y: -sy / R }, net);
    setCursor(v ? vectorToLine(v) : null);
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
        onPointerMove={onMove}
        onPointerLeave={() => setCursor(null)}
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

        {derived.map((d, i) =>
          d.kind === 'plane' ? (
            <g key={`d${i}`}>
              <path d={pathOf(greatCirclePoints(d.plane, net))} className="derived-plane" />
              {d.label && (
                <text x={planeLabel(d.plane).x + 6} y={planeLabel(d.plane).y + 14} className="label derived-label">{d.label}</text>
              )}
            </g>
          ) : (
            <g key={`d${i}`} className="derived-line" transform={`translate(${toSvg(projectLine(d.line, net)).x},${toSvg(projectLine(d.line, net)).y})`}>
              <polygon points="0,-7 6.5,4.5 -6.5,4.5" />
              {d.label && <text x={8} y={12} className="label derived-label">{d.label}</text>}
              <title>{d.label ? `${d.label}: ${fmtLine(d.line)}` : fmtLine(d.line)}</title>
            </g>
          ),
        )}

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
      </svg>
      <figcaption>
        <span>{net === 'equal-area' ? 'Equal-area (Schmidt) net' : 'Equal-angle (Wulff) net'} · lower hemisphere</span>
        <span className="cursor">{cursor ? `Cursor: ${fmtLine(cursor)}` : ' '}</span>
      </figcaption>
    </figure>
  );
}
