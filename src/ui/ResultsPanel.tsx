import { useState } from 'react';
import { Explanation } from './Explanation';
import { addableOf, type Addable, type Item, type Result, type ResultGroup } from './model';

export const GROUPS: { id: ResultGroup; title: string; hint: string }[] = [
  { id: 'set', title: 'Whole data set', hint: 'Statistics of all visible planes (π-diagram, fold axis, mean) and of all visible lines (mean, α95, cluster or girdle). Needs at least 3 of a kind.' },
  { id: 'pair', title: 'Pairs', hint: 'Everything two items give together: intersections, angles, bisectors, fold limbs, rakes, projections, M-planes.' },
  { id: 'item', title: 'Each item', hint: 'Every way to write each plane or line, its pole, dip line and perpendicular plane.' },
];

interface Props {
  items: Item[];
  results: Result[];
  /** Which groups are drawn on the net all the time (others only when hovered or open). */
  drawGroups: Record<ResultGroup, boolean>;
  onDrawGroupsChange: (g: Record<ResultGroup, boolean>) => void;
  onHover: (id: string | null) => void;
  onToggle: (id: string, open: boolean) => void;
  onAdd: (a: Addable) => void;
}

export function ResultsPanel({ items, results, drawGroups, onDrawGroupsChange, onHover, onToggle, onAdd }: Props) {
  const [focus, setFocus] = useState('');
  const visible = items.filter((i) => i.visible);
  const focusItem = visible.find((i) => i.id === focus);
  const shown = focusItem ? results.filter((r) => r.involves.includes(focusItem.id)) : results;

  return (
    <section className="panel results-panel" aria-label="Results">
      <div className="results-head">
        <h2>Results <span className="count">{results.filter((r) => r.derivation.value !== null).length}</span></h2>
        {visible.length > 1 && (
          <label className="small">
            Show for{' '}
            <select value={focusItem ? focus : ''} onChange={(e) => setFocus(e.target.value)} aria-label="Show results for one item">
              <option value="">all items</option>
              {visible.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
            </select>
          </label>
        )}
      </div>
      {results.length === 0 && <p className="muted">Everything the data allow is worked out here as soon as you add a plane or a line.</p>}
      {results.length > 0 && <p className="muted small-print">Point at a result to see it on the net; open it for the reasoning and to add it to the data.</p>}
      {GROUPS.map((g) => {
        const rs = shown.filter((r) => r.group === g.id);
        if (rs.length === 0) return null;
        return (
          <details key={g.id} className="result-group" open={g.id !== 'item' || rs.length <= 4}>
            <summary>
              <strong>{g.title}</strong> <span className="count">{rs.length}</span>
              {rs.some((r) => !r.quiet && r.draw.length > 0) && <label className="draw-toggle small" onClick={(e) => e.stopPropagation()} title="Keep these results drawn on the net">
                <input
                  type="checkbox"
                  checked={drawGroups[g.id]}
                  onChange={(e) => onDrawGroupsChange({ ...drawGroups, [g.id]: e.target.checked })}
                />{' '}
                on net
              </label>}
            </summary>
            <p className="muted small-print">{g.hint}</p>
            {rs.map((r) => (
              <Explanation
                key={r.id}
                derivation={r.derivation}
                title={r.title}
                addable={addableOf(r)}
                onAdd={onAdd}
                onHover={(h) => onHover(h ? r.id : null)}
                onToggle={(open) => onToggle(r.id, open)}
              />
            ))}
          </details>
        );
      })}
    </section>
  );
}
