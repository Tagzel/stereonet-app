import { useMemo, useState } from 'react';
import { fmtLine, fmtPlane, fmtPlaneRHR, line, plane, type Line, type Plane } from '../geometry';
import type { NetType } from '../projection/projection';
import { ApparentDipTool } from './ApparentDipTool';
import { Explanation } from './Explanation';
import { FaultTool } from './FaultTool';
import { SlipTool } from './SlipTool';
import { InputPanel, type PlaneConvention } from './InputPanel';
import { addableOf, deriveAll, PALETTE, uniqueLabel, type Addable, type Drawable, type Item } from './model';
import { Stereonet } from './Stereonet';

let nextId = 1;
const newId = () => `i${nextId++}`;

const EXAMPLE: Item[] = [
  { id: newId(), label: 'S0', color: PALETTE[0], visible: true, kind: 'plane', plane: plane(120, 40), showPole: true },
  { id: newId(), label: 'S1', color: PALETTE[1], visible: true, kind: 'plane', plane: plane(250, 60), showPole: true },
  { id: newId(), label: 'L1', color: PALETTE[2], visible: true, kind: 'line', line: line(200, 30) },
];

export function App() {
  const [items, setItems] = useState<Item[]>(EXAMPLE);
  const [net, setNet] = useState<NetType>('equal-area');
  const [showGrid, setShowGrid] = useState(true);
  const [showDerived, setShowDerived] = useState(true);
  const [convention, setConvention] = useState<PlaneConvention>('dipdir');
  const [apparent, setApparent] = useState<Line | null>(null);
  const [faultDraw, setFaultDraw] = useState<Drawable[]>([]);
  const [slipDraw, setSlipDraw] = useState<Drawable[]>([]);

  const results = useMemo(() => deriveAll(items.filter((i) => i.visible)), [items]);
  const derived: Drawable[] = useMemo(() => {
    const d = showDerived ? results.flatMap((r) => r.draw) : [];
    const tools: Drawable[] = [...faultDraw, ...slipDraw];
    if (apparent) tools.push({ kind: 'line', line: apparent });
    return [...d, ...tools];
  }, [results, showDerived, apparent, faultDraw, slipDraw]);

  const color = () => PALETTE[items.length % PALETTE.length];
  const addPlane = (p: Plane, label: string) =>
    setItems((xs) => [...xs, { id: newId(), label, color: color(), visible: true, kind: 'plane', plane: p, showPole: true }]);
  const addLine = (l: Line, label: string) =>
    setItems((xs) => [...xs, { id: newId(), label, color: color(), visible: true, kind: 'line', line: l }]);
  const update = (id: string, patch: Partial<Item>) =>
    setItems((xs) => xs.map((x) => (x.id === id ? ({ ...x, ...patch } as Item) : x)));
  const addResult = (a: Addable) => {
    const label = uniqueLabel(a.name, items);
    if (a.drawable.kind === 'plane') addPlane(a.drawable.plane, label);
    else addLine(a.drawable.line, label);
  };
  const remove = (id: string) => setItems((xs) => xs.filter((x) => x.id !== id));

  return (
    <div className="app">
      <header>
        <h1>Stereonet</h1>
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Net type">
            <button aria-pressed={net === 'equal-area'} onClick={() => setNet('equal-area')}>Equal-area (Schmidt)</button>
            <button aria-pressed={net === 'equal-angle'} onClick={() => setNet('equal-angle')}>Equal-angle (Wulff)</button>
          </div>
          <label><input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Grid</label>
          <label><input type="checkbox" checked={showDerived} onChange={(e) => setShowDerived(e.target.checked)} /> Derived results</label>
        </div>
      </header>

      <main>
        <aside className="left">
          <InputPanel items={items} convention={convention} onConventionChange={setConvention} onAddPlane={addPlane} onAddLine={addLine} />
          <section className="panel" aria-label="Data">
            <h2>Data</h2>
            {items.length === 0 && <p className="muted">Nothing yet. Add a plane or a line above.</p>}
            <ul className="items">
              {items.map((it) => (
                <li key={it.id}>
                  <input type="checkbox" checked={it.visible} onChange={(e) => update(it.id, { visible: e.target.checked })} aria-label={`Show ${it.label}`} />
                  <span className="swatch" style={{ background: it.color }} />
                  <strong>{it.label}</strong>
                  <span className="mono">
                    {it.kind === 'plane' ? `${fmtPlane(it.plane)} · ${fmtPlaneRHR(it.plane)}` : fmtLine(it.line)}
                  </span>
                  {it.kind === 'plane' && (
                    <label className="small">
                      <input type="checkbox" checked={it.showPole} onChange={(e) => update(it.id, { showPole: e.target.checked })} /> pole
                    </label>
                  )}
                  <button className="link" onClick={() => remove(it.id)} aria-label={`Delete ${it.label}`}>✕</button>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        <section className="net-column">
          <Stereonet net={net} items={items} derived={derived} showGrid={showGrid} />
          <p className="legend muted">
            Planes: great circles · ▪ poles · ● lines · △ derived lines · dashed: derived planes. Open a result and press “+ Add … to data” to use it in other results.
            Notation: planes as dip direction/dip (120/40), lines as plunge→trend (30→200).
          </p>
        </section>

        <aside className="right">
          <section className="panel" aria-label="Results">
            <h2>Results</h2>
            {results.length === 0 && <p className="muted">Results appear here as soon as you add data.</p>}
            {results.map((r) => (
              <Explanation key={r.id} derivation={r.derivation} title={r.title} addable={addableOf(r)} onAdd={addResult} />
            ))}
          </section>
          <FaultTool items={items} onDraw={setFaultDraw} onAdd={addResult} />
          <SlipTool items={items} onDraw={setSlipDraw} onAdd={addResult} />
          <ApparentDipTool items={items} onResult={setApparent} onAdd={addResult} />
        </aside>
      </main>
    </div>
  );
}
