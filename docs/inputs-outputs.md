# Inputs → outputs map

What a user can enter, and everything the app can work out from it. Status: ✅ in the
geometry engine now · 🔜 planned (phase noted).

## Conventions

| Thing | Stored as | Accepted input | Written as |
|---|---|---|---|
| Plane | dip direction / dip | dip direction/dip (default), right-hand-rule strike/dip, strike/dip + dip quadrant (e.g. 030/40 SE) | `120/40` (dip direction/dip), also `030/40 RHR` |
| Line | trend / plunge | trend/plunge; rake on a plane | `30→200` (plunge→trend) |
| Rake | 0–180° | measured inside the plane from the RHR strike direction, turning down-dip (90° = dip line) | `rake 60°` |

Projection: lower hemisphere. Internally every orientation is a unit vector with x = North,
y = East, z = Down; lines are axial, so upward vectors are flipped down.

Every result comes with a one-line summary and numbered reasoning steps (`Derivation`), so
the app can show *why*, not just *what*.

## One item

| Input | Output | Status |
|---|---|---|
| Plane | Great circle; pole; RHR strike; strike + dip quadrant (N30°E, 40°SE); dip line | ✅ |
| Plane + azimuth | Apparent dip in that vertical section | ✅ |
| Plane + rake | Line in the plane (e.g. slickenline) | ✅ |
| Line | Point; plane perpendicular to it (plane from pole); vertical plane containing it | ✅ |

## Two items

| Input | Output | Status |
|---|---|---|
| Plane + plane | Intersection line; dihedral angles (acute and obtuse) | ✅ |
| Plane + plane | Bisecting planes; rake of the intersection in each plane; profile plane | ✅ |
| Plane + plane as fold limbs | Hinge, axial plane, interlimb angle, Fleuty name (e.g. open, upright, horizontal fold) | ✅ |
| Line + line | Angle; plane containing both; acute and obtuse bisectors | ✅ |
| Two apparent dips | True dip and dip direction of the bed | ✅ |
| Line + plane | Angle between them; rake, if the line lies in the plane | ✅ |
| Line + plane | Projection of the line onto the plane; plane through the line perpendicular to the plane | ✅ |
| Line lying in a plane | Rake and pitch; M-plane and its pole (if the line is a slickenline) | ✅ |

Any derived result (pole, intersection, plane through two lines, bisector, apparent dip, stress axes…) can be added to the data with one click and used in further results.

## Many items (data sets)

| Input | Output | Status |
|---|---|---|
| Many bedding planes (≥ 3) | π-diagram: best-fit great circle through poles → fold axis (π-axis); β-axis from intersections; cylindricity; mean plane | ✅ |
| Many lines (≥ 3) | Mean orientation, Fisher K and α95 cone, eigenvectors, Woodcock cluster vs girdle, best-fit great circle | ✅ |
| Many poles / lines | Density contours (Kamb, 1% area) | 🔜 phase 6 |
| Data + rotation axis/angle | Rotated data (unfolding, tilt correction, restoring paleocurrents) | 🔜 phase 6 |
| Fault plane + slickenline + one sense of slip | Full fault name, M-plane, σ1/σ2/σ3 (Anderson, σ1 at θ = 30° to the fault, adjustable), conjugate fault and its slickenline and name | ✅ |
| Fault + slickenline + marker + separation (strike or dip), or net slip | Trace of marker, net slip, strike slip, dip slip, throw, heave | ✅ |
| Slope face + discontinuities + friction angle | Planar, wedge and toppling feasibility (Markland test) | 🔜 later |

## Not inputs yet

Small circles are drawn for α95 cones; drawing arbitrary cones and rotations comes in phase 6.

The app works all of these out automatically (phase 5) from the visible data, grouped as *Each item*, *Pairs* and *Whole data set*; results that would clutter the net are drawn only while you point at them or have them open.
