# Electron Interference Explorer

Interactive figures of a coherent electron moving through textbook semiconductor
devices, and through the transistors of small CMOS circuits as they switch.

The time-dependent Schrödinger equation is solved live on a 2D cross-section of
each device: a gate-all-around nanosheet stack, a FinFET, a planar MOSFET, a pn
junction, a resonant-tunnelling diode, a Schottky contact, an AlGaAs/GaAs HEMT,
and two atomistic views of silicon. In circuit mode a small circuit simulator
(an inverter, a common-source amplifier, a ring oscillator and a 6T SRAM cell)
sets each transistor's terminal voltages over time, and the channel of the
selected transistor is shown as its electrons settle into that bias.

It is one static page with no framework, no build step and no network requests:
about 3,300 lines of plain JavaScript, CSS and HTML, plus subset IBM Plex fonts.
Everything runs on the reader's computer.

## Running it

**On the web.** Open <https://www.bryceware.com/interference/>. After the first
visit it works offline. Chrome and Edge offer *Install app* in the address bar,
and Safari offers *File → Add to Dock*, which gives it a window and an icon of its own.

**Linux.** No root needed; installs under `~/.local`:

```sh
git clone https://github.com/adastra4257/electron-interference
cd electron-interference
make install
```

It then appears in the application menu, or run `electron-interference`. It
opens in a Chromium-family browser's app window if one is installed (including
the Flatpak builds), otherwise in Firefox. `make uninstall` removes it.

**macOS.** The same `make install` builds `~/Applications/Electron Interference.app`
(about 0.5 MB). It opens in Chrome, Chromium, Brave, Edge or Arc as an app
window if one is installed, otherwise in the default browser.

**Anywhere.** Open `index.html` in a browser. It needs no server.

Keys: `?` lists them. Space pauses, `r` relaunches, `[` and `]` change device,
`m` switches mode, and ↑ ↓ move the cut line.

## The model

**Single device.** Split-operator Fourier solution of
iħ∂ψ/∂t = [−ħ²∇²/2m* + V(x,y)]ψ (Feit, Fleck & Steiger 1982) in the effective-mass
approximation, with absorbing boundary masks (Kosloff & Kosloff 1986) at the
contacts. Units are nm, eV and fs. The potentials are the analytic band-edge
profiles drawn in the textbooks (depletion parabolas, gate-controlled barriers,
the 3.1 eV Si/SiO₂ conduction-band offset), not a self-consistent Poisson solution.
Beside the 2D picture, a 1D tight-binding Green's function gives the exact
transmission T(E) along the cut line and finds its resonances.

**In a circuit.** Each transistor's current is the ballistic Landauer current
I = (2q/h)(W/π)∫T(E)k(E)[f_S − f_D]dE through a 20 nm gate, using a
top-of-the-barrier rule for the gate and drain (Natori 1994; Lundstrom & Guo 2006).
Currents are tabulated once per carrier type on a 33 × 33 bias grid. Circuits
are integrated with backward Euler and Newton iteration on those tables. The
channel picture sums the densities of several energies injected from each
contact with Fermi weights at 300 K, so the thermal blurring of the fringes is real.

### What it leaves out

The page states these next to the figures as well.

- Coherent, ballistic transport: no phonon, impurity or surface-roughness
  scattering. At 300 K these randomise the phase within roughly 5–30 nm in
  silicon, so real devices show only traces of these fringes.
- One isotropic valley. Silicon has six anisotropic Δ valleys; the mass selector
  shows the effect of m<sub>t</sub> versus m<sub>l</sub>.
- 2D: the device is uniform along the third axis.
- The atomistic views use a bare electron in a model pseudopotential on the real
  [110] silicon geometry. They show Bragg scattering qualitatively, not silicon's
  indirect band structure.
- Circuit mode is quasi-static, has a fixed electrostatic rule rather than
  Poisson's equation, and has no gate or junction capacitance beyond C<sub>L</sub>.
  Ballistic currents are an upper bound, roughly twice what scattering allows in
  real 20 nm-class transistors.

## How it is checked

```sh
make test        # or: node --test test/*.test.mjs   (Node 20 or later, nothing to install)
```

The suite runs in under 20 seconds, and on every push (`.github/workflows/test.yml`).
It checks the physics against independent results rather than against itself:

| Test | Against |
|---|---|
| FFT, both directions and the batched column pass | a direct O(n²) DFT |
| Unitarity of the evolution in a rough potential | ‖ψ‖ = 1 to 10⁻¹² after 400 steps |
| Probability left in the device plus probability absorbed at the edges | exactly 1 |
| Free-packet group velocity and spreading | ħk/m* and σ₀√(1 + (ħt/2m*σ₀²)²), to 0.2 % |
| 1D transmission | a separately written transfer-matrix solution (to 10⁻⁹) and the textbook rectangular-barrier formula as the grid is refined |
| Resonant-tunnelling diode | full transmission at its resonances |
| Atomistic lattice | a stop band at the free-electron Bragg energy |
| Transistor tables | zero current at zero drain bias, current reversal when source and drain swap, rise with gate voltage |
| Inverter | V<sub>M</sub> = 0.516 V, t<sub>pHL</sub> = 13.6 ps, t<sub>pLH</sub> = 10.1 ps; energy per cycle = C<sub>L</sub>V<sub>DD</sub>²; Kirchhoff's current law at the output |
| Amplifier, ring oscillator, SRAM | the gain, frequency, stage delay, bitline split and read disturb quoted on the page; the ring's period scales with C<sub>L</sub> and with the number of stages |

## Layout

```
index.html            the page
css/app.css           layout and type, following bryceware.com
js/core.js            constants, FFT, the split-operator grid, 1D transmission
js/devices.js         the nine device cross-sections and the device simulation
js/circuits.js        transistor model, circuit solver, the four circuits, channel view
js/draw.js            colour maps, canvas painting, SVG charts and schematics
js/app.js             interface: controls, animation loop, keyboard, routing
sw.js                 offline cache for the hosted copy
test/                 the physics tests
packaging/            Linux .desktop launcher and the macOS app bundle
docs/ARCHITECTURE.md  how the pieces fit, and how to add a device or a circuit
```

## References

- C. Hu, *Modern Semiconductor Devices for Integrated Circuits*, Pearson, 2010.
- S. M. Sze and K. K. Ng, *Physics of Semiconductor Devices*, 3rd ed., Wiley, 2007.
- J. M. Rabaey, A. Chandrakasan and B. Nikolić, *Digital Integrated Circuits*, 2nd ed., Prentice Hall, 2003.
- S. Datta, *Quantum Transport: Atom to Transistor*, Cambridge, 2005.
- M. Lundstrom and J. Guo, *Nanoscale Transistors: Device Physics, Modeling and Simulation*, Springer, 2006.
- K. Natori, "Ballistic metal-oxide-semiconductor field effect transistor," *J. Appl. Phys.* 76, 4879 (1994).
- M. D. Feit, J. A. Fleck and A. Steiger, "Solution of the Schrödinger equation by a spectral method," *J. Comput. Phys.* 47, 412 (1982).
- R. Kosloff and D. Kosloff, "Absorbing boundaries for wave propagation problems," *J. Comput. Phys.* 63, 363 (1986).

## Licence

Code: MIT (see `LICENSE`). Fonts: IBM Plex, SIL Open Font License (`fonts/OFL.txt`).
