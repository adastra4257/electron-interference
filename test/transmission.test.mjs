// The 1D tight-binding transmission T1, checked three independent ways.
import test from "node:test";
import assert from "node:assert/strict";
import { loadEI, near } from "./helpers/load.mjs";
const EI = loadEI(["core.js", "devices.js"]);
const { C, T1 } = EI;

/**
 * The same tight-binding chain solved a different way: a transfer matrix.
 * Sites n < 0 carry V_L, sites n ≥ N carry V_R, H_nn = V_n + 2t, H_n,n±1 = −t.
 * Start from a pure transmitted wave on the right, iterate Hψ = Eψ leftwards,
 * and split the left side into incident and reflected waves.
 */
function T_transfer(E, Vc, t) {
  const N = Vc.length, VL = Vc[0], VR = Vc[N - 1];
  const cosK = 1 - (E - VL) / (2 * t), cosQ = 1 - (E - VR) / (2 * t);
  if (Math.abs(cosK) >= 1 || Math.abs(cosQ) >= 1) return 0;
  const k = Math.acos(cosK), q = Math.acos(cosQ);
  // ψ_{N+1}, ψ_N as complex pairs [re, im]
  let a = [Math.cos(q * (N + 1)), Math.sin(q * (N + 1))], b = [Math.cos(q * N), Math.sin(q * N)];
  for (let n = N; n >= 0; n--) {
    const V = n >= N ? VR : Vc[n], f = (V + 2 * t - E) / t; // ψ_{n−1} = f ψ_n − ψ_{n+1}
    const c = [f * b[0] - a[0], f * b[1] - a[1]];
    a = b; b = c;
  }
  const psi0 = a, psim1 = b; // ψ_0 and ψ_{−1}
  // ψ_n = A e^{ikn} + B e^{−ikn} for n ≤ 0  ⇒  A = (ψ_0 e^{ik} − ψ_{−1}) / (2i sin k)
  const ek = [Math.cos(k), Math.sin(k)];
  const num = [psi0[0] * ek[0] - psi0[1] * ek[1] - psim1[0], psi0[0] * ek[1] + psi0[1] * ek[0] - psim1[1]];
  const A2 = (num[0] ** 2 + num[1] ** 2) / (4 * Math.sin(k) ** 2);
  return Math.sin(q) / Math.sin(k) / A2; // flux ratio: velocity ∝ sin(ka)
}

/** Textbook transmission through a rectangular barrier of height V0 and width a (continuum). */
function T_square(E, V0, a, m) {
  if (E < V0) {
    const kap = Math.sqrt(((V0 - E) * m) / C);
    return 1 / (1 + (V0 * V0 * Math.sinh(kap * a) ** 2) / (4 * E * (V0 - E)));
  }
  const kk = Math.sqrt(((E - V0) * m) / C);
  return 1 / (1 + (V0 * V0 * Math.sin(kk * a) ** 2) / (4 * E * (E - V0)));
}

test("a flat profile transmits everything", () => {
  const Vc = new Array(100).fill(0), t = C / (0.26 * 0.25 * 0.25);
  for (const E of [0.01, 0.1, 0.5, 1]) near(assert, T1(E, Vc, t), 1, 1e-12, `T(${E})`);
});

test("the Green's function result equals a transfer-matrix solution of the same chain", () => {
  const dx = 0.1, m = 0.26, t = C / (m * dx * dx);
  const profiles = {
    "double barrier, biased": Array.from({ length: 200 }, (_, i) => { const x = i * dx; return (x > 8 && x < 9.5) || (x > 14.5 && x < 16) ? 0.6 : 0; }).map((v, i) => v - 0.2 * Math.min(1, Math.max(0, (i * dx - 8) / 8))),
    "smooth bump": Array.from({ length: 300 }, (_, i) => 0.4 * Math.exp(-(((i * dx - 15) / 3) ** 2))),
    "step down into a metal": Array.from({ length: 150 }, (_, i) => (i * dx < 10 ? 0.3 * ((i * dx) / 10) ** 2 : -1)),
  };
  for (const [name, Vc] of Object.entries(profiles)) {
    let worst = 0;
    for (let E = 0.005; E < 1.2; E += 0.0137) worst = Math.max(worst, Math.abs(T1(E, Vc, t) - T_transfer(E, Vc, t)));
    assert.ok(worst < 1e-9, `${name}: largest difference ${worst}`);
  }
});

test("a rectangular barrier matches the textbook formula as the grid is refined", () => {
  const m = 0.26, V0 = 0.5, a = 2; // 0.5 eV, 2 nm
  for (const [dx, tol] of [[0.05, 0.03], [0.02, 0.006]]) {
    const n = Math.round(40 / dx), t = C / (m * dx * dx);
    const Vc = Array.from({ length: n }, (_, i) => { const x = (i + 0.5) * dx; return x > 19 && x < 19 + a ? V0 : 0; });
    for (const E of [0.1, 0.3, 0.45, 0.6, 0.9]) {
      const exact = T_square(E, V0, a, m), got = T1(E, Vc, t);
      assert.ok(Math.abs(got - exact) <= tol * Math.max(exact, 0.02), `dx=${dx} E=${E}: ${got} vs ${exact}`);
    }
  }
});

test("a symmetric double barrier transmits fully at resonance", () => {
  const sim = new EI.DeviceSim(EI.DEVICES.find((d) => d.id === "rtd"));
  sim.buildKinetic(); sim.buildPotential();
  const { peaks } = sim.cut(20);
  assert.ok(peaks.length >= 2, "at least two resonances below 1 eV");
  for (const [E, T] of peaks) assert.ok(T > 0.999, `peak at ${E.toFixed(3)} eV transmits ${T}`);
  // the device opens on a resonance broad enough for a wave packet to resolve
  assert.ok(peaks.some(([E]) => E === EI.firstResonance(peaks)));
});

test("the atomistic lattice shows a stop band at the Bragg energy", () => {
  const sim = new EI.DeviceSim(EI.DEVICES.find((d) => d.id === "lattice"));
  sim.buildKinetic(); sim.buildPotential();
  // cut along a row of atoms; the free-electron Bragg condition k = π/(a/√2) gives E ≈ 2.55 eV
  const rows = Array.from({ length: sim.grid.Ny / 4 }, (_, j) => 4 * j), dy = sim.grid.dy; // every fourth row is enough to cross a line of atoms
  let best = null;
  for (const j of rows) {
    const { curve } = sim.cut((j + 0.5) * dy);
    const nearBragg = curve.filter(([E]) => E > 2.2 && E < 2.9).map(([, T]) => T);
    const low = Math.min(...nearBragg);
    if (!best || low < best) best = low;
  }
  assert.ok(best < 0.05, `minimum T near 2.55 eV along the best row: ${best}`);
});
