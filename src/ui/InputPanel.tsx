import { useState } from 'react';
import {
  GeometryError,
  line,
  lineFromRake,
  plane,
  planeFromStrikeQuadrant,
  planeFromStrikeRHR,
  type Line,
  type Plane,
} from '../geometry';
import type { Item } from './model';

export type PlaneConvention = 'dipdir' | 'rhr' | 'quadrant';

interface Props {
  items: Item[];
  convention: PlaneConvention;
  onConventionChange: (c: PlaneConvention) => void;
  onAddPlane: (p: Plane, label: string) => void;
  onAddLine: (l: Line, label: string) => void;
}

const num = (s: string) => (s.trim() === '' ? Number.NaN : Number(s));

export function InputPanel({ items, convention, onConventionChange, onAddPlane, onAddLine }: Props) {
  const [pa, setPa] = useState('');
  const [pb, setPb] = useState('');
  const [quad, setQuad] = useState('SE');
  const [pLabel, setPLabel] = useState('');
  const [planeError, setPlaneError] = useState('');

  const [lineMode, setLineMode] = useState<'trendplunge' | 'rake'>('trendplunge');
  const [la, setLa] = useState('');
  const [lb, setLb] = useState('');
  const [rakePlaneId, setRakePlaneId] = useState('');
  const [lLabel, setLLabel] = useState('');
  const [lineError, setLineError] = useState('');

  const planes = items.filter((i) => i.kind === 'plane');
  const nextLabel = (prefix: string) => {
    let n = items.filter((i) => i.label.startsWith(prefix)).length + 1;
    while (items.some((i) => i.label === `${prefix}${n}`)) n++;
    return `${prefix}${n}`;
  };

  function submitPlane(e: React.FormEvent) {
    e.preventDefault();
    try {
      const a = num(pa);
      const b = num(pb);
      const p = convention === 'dipdir' ? plane(a, b) : convention === 'rhr' ? planeFromStrikeRHR(a, b) : planeFromStrikeQuadrant(a, b, quad);
      onAddPlane(p, pLabel.trim() || nextLabel('P'));
      setPa(''); setPb(''); setPLabel(''); setPlaneError('');
    } catch (err) {
      if (err instanceof GeometryError) setPlaneError(err.message);
      else throw err;
    }
  }

  function submitLine(e: React.FormEvent) {
    e.preventDefault();
    try {
      let l: Line;
      if (lineMode === 'trendplunge') {
        l = line(num(la), num(lb));
      } else {
        const host = planes.find((p) => p.id === (rakePlaneId || planes[0]?.id));
        if (!host || host.kind !== 'plane') throw new GeometryError('Add a plane first, then pick it here.');
        l = lineFromRake(host.plane, num(la)).value;
      }
      onAddLine(l, lLabel.trim() || nextLabel('L'));
      setLa(''); setLb(''); setLLabel(''); setLineError('');
    } catch (err) {
      if (err instanceof GeometryError) setLineError(err.message);
      else throw err;
    }
  }

  const [aName, bName] =
    convention === 'dipdir' ? ['Dip direction', 'Dip'] : convention === 'rhr' ? ['Strike (RHR)', 'Dip'] : ['Strike', 'Dip'];

  return (
    <section className="panel" aria-label="Input">
      <h2>Add a plane</h2>
      <form onSubmit={submitPlane}>
        <label className="wide">
          Convention
          <select value={convention} onChange={(e) => onConventionChange(e.target.value as PlaneConvention)}>
            <option value="dipdir">Dip direction / dip (e.g. 120/40)</option>
            <option value="rhr">Strike / dip, right-hand rule (e.g. 030/40)</option>
            <option value="quadrant">Strike / dip + quadrant (e.g. 030/40 SE)</option>
          </select>
        </label>
        <label>
          {aName}
          <input inputMode="decimal" value={pa} onChange={(e) => setPa(e.target.value)} placeholder="0–360" />
        </label>
        <label>
          {bName}
          <input inputMode="decimal" value={pb} onChange={(e) => setPb(e.target.value)} placeholder="0–90" />
        </label>
        {convention === 'quadrant' && (
          <label>
            Dip quadrant
            <select value={quad} onChange={(e) => setQuad(e.target.value)}>
              {['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((q) => <option key={q}>{q}</option>)}
            </select>
          </label>
        )}
        <label>
          Label
          <input value={pLabel} onChange={(e) => setPLabel(e.target.value)} placeholder={nextLabel('P')} />
        </label>
        <button type="submit">Add plane</button>
        {planeError && <p className="error" role="alert">{planeError}</p>}
      </form>

      <h2>Add a line</h2>
      <form onSubmit={submitLine}>
        <label className="wide">
          Given as
          <select value={lineMode} onChange={(e) => setLineMode(e.target.value as 'trendplunge' | 'rake')}>
            <option value="trendplunge">Trend / plunge (e.g. 200/30)</option>
            <option value="rake">Rake on a plane (from RHR strike, 0–180)</option>
          </select>
        </label>
        {lineMode === 'trendplunge' ? (
          <>
            <label>
              Trend
              <input inputMode="decimal" value={la} onChange={(e) => setLa(e.target.value)} placeholder="0–360" />
            </label>
            <label>
              Plunge
              <input inputMode="decimal" value={lb} onChange={(e) => setLb(e.target.value)} placeholder="0–90" />
            </label>
          </>
        ) : (
          <>
            <label>
              Plane
              <select value={rakePlaneId} onChange={(e) => setRakePlaneId(e.target.value)} disabled={!planes.length}>
                {planes.length ? planes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>) : <option>No planes yet</option>}
              </select>
            </label>
            <label>
              Rake
              <input inputMode="decimal" value={la} onChange={(e) => setLa(e.target.value)} placeholder="0–180" />
            </label>
          </>
        )}
        <label>
          Label
          <input value={lLabel} onChange={(e) => setLLabel(e.target.value)} placeholder={nextLabel('L')} />
        </label>
        <button type="submit">Add line</button>
        {lineError && <p className="error" role="alert">{lineError}</p>}
      </form>
    </section>
  );
}
