import type { Derivation } from '../geometry';

export function Explanation({ derivation, title }: { derivation: Derivation<unknown>; title?: string }) {
  return (
    <details className="result">
      <summary>
        {title && <strong>{title}: </strong>}
        {derivation.summary}
      </summary>
      {derivation.steps.length > 0 && (
        <ol>
          {derivation.steps.map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
    </details>
  );
}
