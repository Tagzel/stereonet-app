import { fmtLine, fmtPlane, type Derivation } from '../geometry';
import type { Addable } from './model';

interface Props {
  derivation: Derivation<unknown>;
  title?: string;
  /** Results the user can add to the data with one click. */
  addable?: Addable[];
  onAdd?: (a: Addable) => void;
  /** Called with true while the pointer is over the result, false when it leaves. */
  onHover?: (hovering: boolean) => void;
  onToggle?: (open: boolean) => void;
}

export function Explanation({ derivation, title, addable, onAdd, onHover, onToggle }: Props) {
  const adds = onAdd && derivation.value !== null ? addable ?? [] : [];
  return (
    <details
      className={`result${derivation.value === null ? ' no-answer' : ''}`}
      onMouseEnter={onHover && (() => onHover(true))}
      onMouseLeave={onHover && (() => onHover(false))}
      onToggle={onToggle && ((e) => onToggle((e.currentTarget as HTMLDetailsElement).open))}
    >
      <summary>
        {title && <strong>{title}: </strong>}
        {derivation.summary}
      </summary>
      {derivation.steps.length > 0 && (
        <ol>
          {derivation.steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
      {adds.length > 0 && <AddButtons addable={adds} onAdd={onAdd!} />}
    </details>
  );
}

export function AddButtons({ addable, onAdd }: { addable: Addable[]; onAdd: (a: Addable) => void }) {
  return (
    <div className="add-buttons">
      {addable.map((a, i) => (
        <button key={i} type="button" className="add" onClick={() => onAdd(a)} title="Add this to the data so you can use it in other results">
          + Add {a.name} ({a.drawable.kind === 'line' ? fmtLine(a.drawable.line) : fmtPlane(a.drawable.plane)}) to data
        </button>
      ))}
    </div>
  );
}
