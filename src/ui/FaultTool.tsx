import { useState } from 'react';
import {
  faultSlip,
  faultStress,
  fmtLine,
  fmtPlane,
  GeometryError,
  type Derivation,
  type FaultSlip,
  type FaultStress,
  type SlipSense,
} from '../geometry';
import { AddButtons, Explanation } from './Explanation';
import type { Addable, Drawable, Item } from './model';

interface Props {
  items: Item[];
  onDraw: (d: Drawable[]) => void;
  onAdd: (a: Addable) => void;
}

const SENSES: { value: SlipSense; label: string }[] = [
  { value: 'normal', label: 'Normal (hanging wall down)' },
  { value: 'reverse', label: 'Reverse (hanging wall up)' },
  { value: 'sinistral', label: 'Sinistral (left-lateral)' },
  { value: 'dextral', label: 'Dextral (right-lateral)' },
];

/** Fault + slickenline + one sense of slip → fault name, M-plane, σ1/σ2/σ3, conjugate fault. */
export function FaultTool({ items, onDraw, onAdd }: Props) {
  const planes = items.filter((i) => i.kind === 'plane');
  const lines = items.filter((i) => i.kind === 'line');
  const [planeId, setPlaneId] = useState('');
  const [lineId, setLineId] = useState('');
  const [sense, setSense] = useState<SlipSense>('normal');
  const [theta, setTheta] = useState('30');
  const [result, setResult] = useState<{ slip: Derivation<FaultSlip>; stress: Derivation<FaultStress>; fault: string } | null>(null);
  const [error, setError] = useState('');

  function run(e: React.FormEvent) {
    e.preventDefault();
    const f = planes.find((p) => p.id === (planeId || planes[0]?.id));
    const l = lines.find((x) => x.id === (lineId || lines[0]?.id));
    try {
      if (!f || f.kind !== 'plane') throw new GeometryError('Add the fault plane first.');
      if (!l || l.kind !== 'line') throw new GeometryError('Add the slickenline first (as a line, e.g. by its rake on the fault).');
      const t = Number(theta);
      const slip = faultSlip(f.plane, l.line, sense);
      const stress = faultStress(f.plane, l.line, sense, t);
      setResult({ slip, stress, fault: f.label });
      setError('');
      onDraw(drawablesOf(stress.value));
    } catch (err) {
      if (!(err instanceof GeometryError)) throw err;
      setError(err.message); setResult(null); onDraw([]);
    }
  }

  const r = result?.stress.value;
  return (
    <section className="panel" aria-label="Fault slip and stress">
      <h2>Fault: slip sense, stress axes, conjugate</h2>
      <form onSubmit={run}>
        <label>
          Fault plane
          <select value={planeId} onChange={(e) => setPlaneId(e.target.value)} disabled={!planes.length}>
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
          Known sense of slip
          <select value={sense} onChange={(e) => setSense(e.target.value as SlipSense)}>
            {SENSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label>
          σ1 to fault angle (°)
          <input inputMode="decimal" value={theta} onChange={(e) => setTheta(e.target.value)} placeholder="30" />
        </label>
        <button type="submit">Calculate</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      {result && r && (
        <div className="tool-results">
          <table className="answer-table">
            <tbody>
              <tr><td>{result.fault}</td><td>{r.slip.name}, rake {r.slip.rake.toFixed(1)}°</td></tr>
              <tr><td>M-plane</td><td className="mono">{fmtPlane(r.mPlane)}</td></tr>
              <tr><td>σ1 / σ2 / σ3</td><td className="mono">{fmtLine(r.sigma1)} · {fmtLine(r.sigma2)} · {fmtLine(r.sigma3)}</td></tr>
              <tr><td>Conjugate fault</td><td><span className="mono">{fmtPlane(r.conjugate.fault)}</span>, {r.conjugate.name}</td></tr>
              <tr><td>Conjugate slickenline</td><td className="mono">{fmtLine(r.conjugate.slickenline)} (rake {r.conjugate.rake.toFixed(1)}°)</td></tr>
            </tbody>
          </table>
          <Explanation title="Sense and name" derivation={result.slip} />
          <Explanation title="Stress axes and conjugate" derivation={result.stress} />
          <AddButtons addable={addablesOf(r, result.fault)} onAdd={onAdd} />
        </div>
      )}
    </section>
  );
}

function drawablesOf(r: FaultStress): Drawable[] {
  return [
    { kind: 'plane', plane: r.mPlane, label: 'M' },
    { kind: 'line', line: r.sigma1, label: 'σ1' },
    { kind: 'line', line: r.sigma2, label: 'σ2' },
    { kind: 'line', line: r.sigma3, label: 'σ3' },
    { kind: 'plane', plane: r.conjugate.fault, label: 'conjugate' },
    { kind: 'line', line: r.conjugate.slickenline, label: 'conj. slick.' },
  ];
}

function addablesOf(r: FaultStress, fault: string): Addable[] {
  return [
    { name: 'M', drawable: { kind: 'plane', plane: r.mPlane } },
    { name: 'σ1', drawable: { kind: 'line', line: r.sigma1 } },
    { name: 'σ2', drawable: { kind: 'line', line: r.sigma2 } },
    { name: 'σ3', drawable: { kind: 'line', line: r.sigma3 } },
    { name: `${fault}′`, drawable: { kind: 'plane', plane: r.conjugate.fault } },
    { name: `${fault}′ slick`, drawable: { kind: 'line', line: r.conjugate.slickenline } },
  ];
}
