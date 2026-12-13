# Architecture

## Principles

- **No build step.** The files in the repository are the files that run. Each
  script is a classic script that adds to one namespace, `globalThis.EI`, so the
  page also works from `file://`, where browsers refuse ES modules and workers.
- **Physics apart from the page.** `core.js`, `devices.js` and `circuits.js`
  never touch the DOM. The tests load exactly these files into Node with
  `vm.runInThisContext`, so what is tested is what runs.
- **Work only when something changes.** The animation loop runs only while a
  simulation is advancing and its figure is on screen. It stops when the packet
  has left the device, when the circuit is paused and its electrons have settled
  (2 ps of solver time), when the figure is scrolled away, or when the tab is hidden.

## Files and what they export

| File | Contents | Main exports on `EI` |
|---|---|---|
| `js/core.js` | units and constants; radix-2 FFT with a row-batched column pass; the split-operator `Grid`; 1D tight-binding transmission | `C`, `HB`, `fft1`, `fft2`, `Grid`, `inject`, `T1`, `transmissionCurve` |
| `js/devices.js` | the nine cross-sections: each has a domain, a source, `pot(x, y, p)` returning `[V (eV), material]`, controls, labels, a note and references | `DEVICES`, `DeviceSim`, `firstResonance` |
| `js/circuits.js` | transistor geometry `CX`; `devI`, the Landauer current; current tables (built in 12 ms slices so the page never freezes); Newton/backward-Euler engine; the four circuits; `ChannelView`, the multi-energy solver for one transistor | `CIRCUITS`, `simulate`, `buildTablesAsync`, `ChannelView`, `model` |
| `js/draw.js` | colour maps; painting ψ onto canvas; SVG charts (band cut, T(E), waveforms, I–V); schematics | `paintField`, `cutChart`, `waveChart`, `ivChart`, `SCHEMATICS` |
| `js/app.js` | the interface: controls, the `requestAnimationFrame` loop, keyboard, URL hash routing, the service worker | `EI.app` (state, for inspection from the console) |

## The solver step

`Grid.step` is the symmetric split ψ ← e^{−iVdt/2ħ} F⁻¹ e^{−iTdt/ħ} F e^{−iVdt/2ħ} ψ,
with the absorbing mask folded into the potential half-steps and the inverse
FFT's 1/N folded into the kinetic phase. The probability removed by the mask is
recorded per side, which gives the "back to source / into the drain / …" bars.
The grid is 256 × 128 for most devices; one step takes about 2 ms on a recent
laptop, and the frame loop spends up to 30 ms per frame on steps.

## How the circuit and the channel picture are coupled

1. `buildTablesAsync` fills `model.tabN` and `model.tabP`: 33 × 33 values of
   I(V<sub>GS</sub>, V<sub>DS</sub>) per nm of width, from `devI`. This takes
   about 0.3 s once, and again when the temperature changes.
2. `simulate(circuit, params)` integrates the nodal equations
   C dV/dt = Σ I over two periods and keeps the second, resampled to 600 points.
   A free-running circuit (the ring) finds its own period.
3. `biasOf` reads the selected transistor's V<sub>G</sub>, V<sub>D</sub> and
   V<sub>S</sub> at the playback time. `ChannelView.setBias` rebuilds the 2D
   potential, and the channel relaxes toward it while the circuit plays.

`devI` refines its 1D cut until the tight-binding band is at least 2 eV wide.
On the original 0.5 nm grid the hole band was only 1.24 eV, so the PMOS current
fell to exactly zero for V<sub>DS</sub> ≥ 1.25 V and inverters stopped switching
above about 1.25 V. Holes now use a 0.25 nm grid; electrons are unchanged. The
results at the default settings agree with the original to every digit the page shows.

## Adding a device

Add an object to `DEVICES` in `js/devices.js`:
`id`, `name`, domain `Lx`, `Ly` (nm) and `Nx`, `Ny` (powers of two), source
position and default energy, `pot(x, y, p)`, `params` (sliders), `labels`, a
`note` and `ref`. The tabs, keyboard shortcuts and `#id` links pick it up. Add
a test in `test/solver.test.mjs` if the device has a property that can be
checked, such as a resonance or a cut-off.

## Adding a circuit

Add an entry to `CIRCUITS` in `js/circuits.js` (`nodes`, `C`, `init`, `ties`,
`src`, `devs`, `strips`, `params`, `measure`, `describe`, `note`, `ref`) and a
schematic builder under the same key in `SCHEMATICS` in `js/draw.js`. Put
the numbers `measure` returns into `test/circuits.test.mjs`.

## Releasing

1. Bump `EI.VERSION` in `js/app.js` and `VERSION` in `sw.js` (the offline cache is keyed on it).
2. `make test`.
3. `make web DEST=<site>/interference` and deploy the site.
