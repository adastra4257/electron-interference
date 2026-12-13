// The split-operator solver: unitarity, absorbed-probability bookkeeping, and free-particle motion.
import test from "node:test";
import assert from "node:assert/strict";
import { loadEI, near } from "./helpers/load.mjs";
const EI = loadEI();
const { C, HB } = EI;

/** A normalised Gaussian packet exp(−(x−x0)²/4σ² − (y−y0)²/4σ²) e^{ikx} on a grid. */
function packet(g, x0, y0, sigma, k) {
  const re = new Float64Array(g.N), im = new Float64Array(g.N);
  let n = 0;
  for (let j = 0; j < g.Ny; j++) for (let i = 0; i < g.Nx; i++) {
    const x = (i + 0.5) * g.dx - x0, y = (j + 0.5) * g.dy - y0, a = Math.exp(-(x * x + y * y) / (4 * sigma * sigma)), q = j * g.Nx + i;
    re[q] = a * Math.cos(k * x); im[q] = a * Math.sin(k * x); n += a * a;
  }
  for (let q = 0; q < g.N; q++) { re[q] /= Math.sqrt(n); im[q] /= Math.sqrt(n); }
  return { re, im };
}
const norm = (re, im) => re.reduce((s, v, q) => s + v * v + im[q] * im[q], 0);
function moments(g, re, im) {
  let n = 0, mx = 0, mxx = 0;
  for (let j = 0; j < g.Ny; j++) for (let i = 0; i < g.Nx; i++) {
    const q = j * g.Nx + i, p = re[q] * re[q] + im[q] * im[q], x = (i + 0.5) * g.dx;
    n += p; mx += p * x; mxx += p * x * x;
  }
  return { x: mx / n, sx: Math.sqrt(mxx / n - (mx / n) ** 2) };
}

test("without absorbers the evolution is unitary, even in a rough potential", () => {
  const g = new EI.Grid({ Lx: 60, Ly: 30, Nx: 128, Ny: 64, dt: 0.08, gam: 2, absorb: [0, 0, 0, 0] });
  for (let q = 0; q < g.N; q++) g.V[q] = 0.8 * Math.sin(q * 0.37) ** 2; // a random-looking landscape up to 0.8 eV
  g.setPotential(g.V);
  g.setMass(0.26);
  const { re, im } = packet(g, 20, 15, 3, 2);
  for (let s = 0; s < 400; s++) g.step(re, im);
  near(assert, norm(re, im), 1, 1e-12, "norm after 400 steps");
});

test("probability absorbed at the edges plus probability left equals one", () => {
  for (const [id, steps, leaves] of [["mosfet", 1500, true], ["rtd", 800, false]]) {
    const sim = new EI.DeviceSim(EI.DEVICES.find((d) => d.id === id));
    sim.buildKinetic(); sim.buildPotential(); sim.launch();
    for (let s = 0; s < steps; s++) sim.step();
    const total = sim.norm() + sim.lost.reduce((a, b) => a + b, 0);
    near(assert, total, 1, 1e-9, `${id}: remaining + absorbed`);
    if (leaves) assert.ok(sim.norm() < 0.5, `${id}: most of the packet has reached an edge`);
  }
});

test("a free packet moves at the group velocity ħk/m*", () => {
  const m = 0.26, E = 0.2, k = Math.sqrt((E * m) / C), v = (2 * C * k) / (m * HB); // nm/fs
  const g = new EI.Grid({ Lx: 256, Ly: 32, Nx: 512, Ny: 32, dt: 0.08, gam: 2, absorb: [0, 0, 0, 0] });
  g.setPotential(g.V); g.setMass(m);
  const { re, im } = packet(g, 60, 16, 4, k);
  const x0 = moments(g, re, im).x, steps = 1000;
  for (let s = 0; s < steps; s++) g.step(re, im);
  const vMeasured = (moments(g, re, im).x - x0) / (steps * g.dt);
  near(assert, vMeasured / v, 1, 2e-3, "measured / expected group velocity");
});

test("a free packet spreads as σ(t) = σ₀√(1 + (ħt/2m*σ₀²)²)", () => {
  const m = 0.26, s0 = 2;
  const g = new EI.Grid({ Lx: 200, Ly: 16, Nx: 512, Ny: 16, dt: 0.08, gam: 2, absorb: [0, 0, 0, 0] });
  g.setPotential(g.V); g.setMass(m);
  const { re, im } = packet(g, 100, 8, s0, 0);
  const steps = 1250, t = steps * g.dt, hbarOver2m = C / HB / m; // ħ/2m* in nm²/fs
  for (let s = 0; s < steps; s++) g.step(re, im);
  const expected = s0 * Math.sqrt(1 + ((hbarOver2m * t) / (s0 * s0)) ** 2);
  near(assert, moments(g, re, im).sx / expected, 1, 2e-3, "measured / expected width");
});

test("every device builds, launches and steps without producing NaN", () => {
  for (const dev of EI.DEVICES) for (const src of ["packet", "beam"]) {
    const sim = new EI.DeviceSim(dev);
    sim.buildKinetic(); sim.buildPotential(); sim.src = src; sim.launch();
    for (let s = 0; s < 20; s++) sim.step();
    assert.ok(Number.isFinite(sim.norm()), `${dev.id} ${src}`);
  }
});
