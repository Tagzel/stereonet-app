# Stereonet

An interactive stereonet for structural geology, built for teaching first. Enter planes and
lines; the app draws them on an equal-area (Schmidt) or equal-angle (Wulff) net and works out
everything it can (poles, intersections, angles, rakes, apparent and true dip, bisectors),
each with a written explanation.

You can type data in, or pick a click mode above the net and click to add a line, a plane by
its pole, a plane by its dip line, or the plane through two points. A dashed preview shows what
a click will add, and values snap to 1° or 5° (or not at all).

Runs entirely in the browser (TypeScript + React + SVG, no backend).

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # geometry + projection unit tests
npm run build    # static site in dist/
```

## Layout

- `src/geometry/`: pure calculation engine. Every function returns a `Derivation`
  (`value`, `summary`, `steps`). No UI code.
- `src/projection/`: equal-area and equal-angle projection, great and small circles, net grid.
- `src/ui/`: React components (input panel, SVG net, results, apparent dip tool).
- `docs/inputs-outputs.md`: what can be derived from what, and the conventions used.

## Conventions

- Planes: **dip direction/dip** by default (`120/40`); right-hand-rule strike/dip and
  strike/dip + quadrant are also accepted.
- Lines: trend/plunge, written **plunge→trend** (`30→200`).
- Rake: 0–180°, measured in the plane from the RHR strike direction.
- Lower-hemisphere projection, North up.
