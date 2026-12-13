// The transistor model, the circuit solver and the numbers the app reports.
import test from "node:test";
import assert from "node:assert/strict";
import { loadEI, near } from "./helpers/load.mjs";
const EI = loadEI();
EI.buildTables();
const { model, Il, CIRCUITS, NSAMP } = EI;
const run = (id, change = {}) => {
  const cir = CIRCUITS[id], p = { ...EI.defaults(cir), ...change }, d = EI.simulate(cir, p);
  return { cir, p, d, m: cir.measure(d, p) };
};

test("the ballistic current is zero without drain bias and never negative", () => {
  for (const tab of [model.tabN, model.tabP]) {
    for (let a = 0; a < EI.TBN; a++) assert.equal(tab[a * EI.TBN], 0, "I(V_DS = 0) = 0");
    for (const v of tab) assert.ok(v >= 0);
  }
});

test("above threshold the current flows at every drain bias in the table, for both carriers", () => {
  // Regression: on the original 0.5 nm grid the hole band was only 1.24 eV wide,
  // so PMOS current fell to exactly zero for V_DS ≥ 1.25 V and inverters stopped
  // switching above V_DD ≈ 1.25 V.
  for (const tab of [model.tabN, model.tabP])
    for (let a = 6; a < EI.TBN; a++) for (let b = 1; b < EI.TBN; b++) assert.ok(tab[a * EI.TBN + b] > 0, `V_GS=${a * EI.TBS}, V_DS=${b * EI.TBS}`);
});

test("the current rises with gate voltage, apart from sub-1% coherent ripples", () => {
  // The transmission is fully coherent, so Fabry–Pérot ripples in T(E) can make
  // I(V_GS) dip very slightly as the band moves past them.
  for (const tab of [model.tabN, model.tabP])
    for (let a = 1; a < EI.TBN; a++) for (let b = 1; b < EI.TBN; b++) {
      const lo = tab[(a - 1) * EI.TBN + b], hi = tab[a * EI.TBN + b];
      assert.ok(hi >= lo * 0.99, `V_GS=${a * EI.TBS}, V_DS=${b * EI.TBS}: ${hi} after ${lo}`);
    }
  // and over the full sweep it rises by orders of magnitude
  assert.ok(model.tabN[32 * EI.TBN + 20] > 1e3 * model.tabN[4 * EI.TBN + 20]);
  // holes are heavier, so at equal bias the PMOS carries less
  assert.ok(model.tabP[20 * EI.TBN + 20] < model.tabN[20 * EI.TBN + 20]);
});

test("swapping source and drain reverses the current", () => {
  for (const [g, d] of [[0.6, 0.3], [1, 0.8], [0.4, 0.05]]) near(assert, Il(model.tabN, g, -d), -Il(model.tabN, g + d, d), 1e-18, `V_GS=${g}`);
});

test("the inverter reproduces the numbers in the notes", () => {
  const { m } = run("inverter");
  near(assert, m.VM, 0.516, 0.0005, "switching threshold V_M (V)");
  near(assert, m.tpHL, 13.6, 0.05, "t_pHL (ps)");
  near(assert, m.tpLH, 10.1, 0.05, "t_pLH (ps)");
});

test("each inverter cycle draws C_L·V_DD² from the supply", () => {
  // the period is lengthened at low supply so the output completes each swing
  for (const change of [{}, { CL: 3 }, { VDD: 0.8, P: 1000 }, { VDD: 1.5 }]) {
    const { m } = run("inverter", change);
    near(assert, m.energy / m.CV2, 1, 0.03, `energy / C_L V_DD² for ${JSON.stringify(change)}`);
  }
});

test("current balances at the inverter output: I_C = I_p − I_n", () => {
  const { d } = run("inverter");
  let worst = 0;
  for (let i = 0; i <= NSAMP; i++) worst = Math.max(worst, Math.abs(d.C_out[i] - (d.I_p[i] - d.I_n[i])));
  assert.ok(worst < 0.1 * d.Imax, `largest mismatch ${(worst / d.Imax * 100).toFixed(1)}% of the peak current`);
});

test("the common-source amplifier: small-signal gain −3.9, measured −3.3", () => {
  const { m, p } = run("cs-amp");
  near(assert, m.VQ, p.VDD / 2, 0.005, "bias centred at V_DD/2");
  near(assert, m.Av, -3.9, 0.05, "predicted gain");
  near(assert, m.measured, -3.3, 0.05, "gain measured from the waveform");
});

test("the five-stage ring oscillates at 10.3 GHz, and slows as the load grows", () => {
  const a = run("ring").m;
  assert.ok(a.oscillates);
  near(assert, a.period, 96.8, 0.05, "period (ps)");
  near(assert, a.freqGHz, 10.3, 0.05, "frequency (GHz)");
  near(assert, a.stageDelay, 9.68, 0.005, "stage delay (ps)");
  const b = run("ring", { CL: 2 }).m;
  near(assert, b.period / a.period, 2, 0.15, "period ratio when C_L doubles");
  const c = run("ring", { N: 7 }).m;
  near(assert, c.period / a.period, 7 / 5, 0.1, "period ratio from 5 to 7 stages");
});

test("the SRAM cell reads and writes as described", () => {
  const { m } = run("sram");
  near(assert, m.split0, 707, 1, "bitline split, read 0 (mV)");
  near(assert, m.disturb * 1e3, 51, 1, "read disturb (mV)");
  assert.ok(m.holds && m.write1 && m.write0);
  // a pull-up much stronger than the access transistor defeats the write
  assert.ok(run("sram", { Wax: 60, Wpu: 150 }).m.write1, "W_PU = 2.5 W_AX still writes");
  assert.ok(!run("sram", { Wax: 60, Wpu: 300 }).m.write1, "W_PU = 5 W_AX does not");
});

test("the circuit text the page shows is built from these numbers", () => {
  const { cir, m, p } = run("inverter");
  assert.match(cir.describe(m, p), /V<sub>M<\/sub> = 0\.516 V/);
});
