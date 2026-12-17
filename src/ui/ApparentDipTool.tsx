import { useState } from 'react';
import { apparentDip, fmtAzimuth, GeometryError, normAzimuth, type Derivation, type Line } from '../geometry';
import type { Addable, Item } from './model';
import { Explanation } from './Explanation';

interface Props {
  items: Item[];
  onResult: (l: Line | null) => void;
  onAdd: (a: Addable) => void;
}

export function ApparentDipTool({ items, onResult, onAdd }: Props) {
  const planes = items.filter((i) => i.kind === 'plane');
  const [planeId, setPlaneId] = useState('');
  const [az, setAz] = useState('');
  const [result, setResult] = useState<Derivation<Line> | null>(null);
  const [error, setError] = useState('');

  function run(e: React.FormEvent) {
    e.preventDefault();
    const host = planes.find((p) => p.id === (planeId || planes[0]?.id));
    try {
      if (!host || host.kind !== 'plane') throw new GeometryError('Add a plane first.');
      const a = az.trim() === '' ? Number.NaN : Number(az);
      if (!Number.isFinite(a)) throw new GeometryError('Section azimuth must be a number.');
      const d = apparentDip(host.plane, a, host.label);
      setResult(d); setError(''); onResult(d.value);
    } catch (err) {
      if (!(err instanceof GeometryError)) throw err;
      setError(err.message); setResult(null); onResult(null);
    }
  }

  return (
    <section className="panel" aria-label="Apparent dip">
      <h2>Apparent dip in a section</h2>
      <form onSubmit={run}>
        <label>
          Plane
          <select value={planeId} onChange={(e) => setPlaneId(e.target.value)} disabled={!planes.length}>
            {planes.length ? planes.map((p) => <option key={p.id} value={p.id}>{p.label}</option>) : <option>No planes yet</option>}
          </select>
        </label>
        <label>
          Section azimuth
          <input inputMode="decimal" value={az} onChange={(e) => setAz(e.target.value)} placeholder="0–360" />
        </label>
        <button type="submit">Calculate</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      {result && (
        <Explanation
          derivation={result}
          addable={[{ name: `app. dip ${fmtAzimuth(normAzimuth(Number(az)))}`, drawable: { kind: 'line', line: result.value } }]}
          onAdd={onAdd}
        />
      )}
    </section>
  );
}
