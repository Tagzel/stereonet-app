import { useState } from 'react';
import { GeometryError, slipComponents, type Derivation, type SeparationKind, type SlipComponents } from '../geometry';
import { AddButtons, Explanation } from './Explanation';
import type { Addable, Drawable, Item } from './model';

interface Props {
  items: Item[];
  onDraw: (d: Drawable[]) => void;
  onAdd: (a: Addable) => void;
}

const m = (x: number) => `${x.toFixed(1)} m`;

/** Net slip, strike slip, dip slip, throw and heave from a separation of a marker (or from the net slip). */
export function SlipTool({ items, onDraw, onAdd }: Props) {
  const planes = items.filter((i) => i.kind === 'plane');
  const lines = items.filter((i) => i.kind === 'line');
  const [faultId, setFaultId] = useState('');
  const [lineId, setLineId] = useState('');
  const [markerId, setMarkerId] = useState('');
  const [kind, setKind] = useState<SeparationKind>('strike');
  const [value, setValue] = useState('');
  const [result, setResult] = useState<Derivation<SlipComponents> | null>(null);
  const [error, setError] = useState('');

  const faultIdNow = faultId || planes[0]?.id;
  const markers = planes.filter((p) => p.id !== faultIdNow);

  function run(e: React.FormEvent) {
    e.preventDefault();
    const f = planes.find((p) => p.id === faultIdNow);
    const l = lines.find((x) => x.id === (lineId || lines[0]?.id));
    const mk = markers.find((p) => p.id === (markerId || markers[0]?.id));
    try {
      if (!f || f.kind !== 'plane') throw new GeometryError('Add the fault plane first.');
      if (!l || l.kind !== 'line') throw new GeometryError('Add the slickenline (slip direction) first.');
      if (kind !== 'net' && (!mk || mk.kind !== 'plane')) throw new GeometryError('Add the displaced marker (bed, dyke…) as a plane first.');
      const v = value.trim() === '' ? Number.NaN : Number(value);
      const d = slipComponents(f.plane, l.line, v, kind, kind === 'net' || mk?.kind !== 'plane' ? undefined : mk.plane);
      setResult(d); setError('');
      onDraw(d.value.trace ? [{ kind: 'line', line: d.value.trace, label: 'trace' }] : []);
    } catch (err) {
      if (!(err instanceof GeometryError)) throw err;
      setError(err.message); setResult(null); onDraw([]);
    }
  }

  const r = result?.value;
  return (
    <section className="panel" aria-label="Slip components">
      <h2>Slip components (throw, heave…)</h2>
      <form onSubmit={run}>
        <label>
          Fault plane
          <select value={faultId} onChange={(e) => setFaultId(e.target.value)} disabled={!planes.length}>
            {planes.length ? planes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>) : <option>No planes yet</option>}
          </select>
        </label>
        <label>
          Slickenline
          <select value={lineId} onChange={(e) => setLineId(e.target.value)} disabled={!lines.length}>
            {lines.length ? lines.map((p) => <option key={p.id} value={p.id}>{p.label}</option>) : <option>No lines yet</option>}
          </select>
        </label>
        <label>
          Known distance
          <select value={kind} onChange={(e) => setKind(e.target.value as SeparationKind)}>
            <option value="strike">Separation along strike</option>
            <option value="dip">Separation along dip</option>
            <option value="net">Net slip</option>
          </select>
        </label>
        <label>
          Distance (m)
          <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 750" />
        </label>
        {kind !== 'net' && (
          <label className="wide">
            Displaced marker (bed, dyke…)
            <select value={markerId} onChange={(e) => setMarkerId(e.target.value)} disabled={!markers.length}>
              {markers.length ? markers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>) : <option>Add a second plane</option>}
            </select>
          </label>
        )}
        <button type="submit">Calculate</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      {result && r && (
        <div className="tool-results">
          <table className="answer-table">
            <tbody>
              {r.trace && <tr><td>Trace of marker</td><td>rake {r.traceRake!.toFixed(1)}°</td></tr>}
              <tr><td>Net slip</td><td>{m(r.netSlip)}</td></tr>
              <tr><td>Strike slip</td><td>{m(r.strikeSlip)}</td></tr>
              <tr><td>Dip slip</td><td>{m(r.dipSlip)}</td></tr>
              <tr><td>Throw (vertical)</td><td>{m(r.throw)}</td></tr>
              <tr><td>Heave (horizontal)</td><td>{m(r.heave)}</td></tr>
            </tbody>
          </table>
          <Explanation title="How" derivation={result} />
          {r.trace && <AddButtons addable={[{ name: 'trace', drawable: { kind: 'line', line: r.trace } }]} onAdd={onAdd} />}
        </div>
      )}
    </section>
  );
}
