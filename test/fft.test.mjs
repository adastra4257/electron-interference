// The FFT against a direct O(n²) discrete Fourier transform.
import test from "node:test";
import assert from "node:assert/strict";
import { loadEI } from "./helpers/load.mjs";
const EI = loadEI(["core.js"]);

function dft(re, im, inv) {
  const n = re.length, R = new Float64Array(n), I = new Float64Array(n), s = inv ? 1 : -1;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
    const a = (s * 2 * Math.PI * j * k) / n;
    R[k] += re[j] * Math.cos(a) - im[j] * Math.sin(a);
    I[k] += re[j] * Math.sin(a) + im[j] * Math.cos(a);
  }
  return [R, I];
}
const rand = (n, seed) => Float64Array.from({ length: n }, (_, i) => Math.sin(i * 12.9898 + seed) * 43758.5453 % 1);
const maxDiff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);

test("1D FFT equals the direct DFT, both directions", () => {
  for (const n of [2, 8, 64, 256]) for (const inv of [false, true]) {
    const re = rand(n, 1), im = rand(n, 2), [R, I] = dft(re, im, inv);
    EI.fft1(n)(re, im, 0, inv);
    assert.ok(maxDiff(re, R) < 1e-10 * n && maxDiff(im, I) < 1e-10 * n, `n=${n} inv=${inv}`);
  }
});

test("2D FFT equals a row-then-column DFT", () => {
  const Nx = 16, Ny = 8, re = rand(Nx * Ny, 3), im = rand(Nx * Ny, 4);
  const R = Float64Array.from(re), I = Float64Array.from(im);
  for (let j = 0; j < Ny; j++) {
    const [a, b] = dft(R.slice(j * Nx, j * Nx + Nx), I.slice(j * Nx, j * Nx + Nx));
    R.set(a, j * Nx); I.set(b, j * Nx);
  }
  for (let i = 0; i < Nx; i++) {
    const cr = Float64Array.from({ length: Ny }, (_, j) => R[j * Nx + i]), ci = Float64Array.from({ length: Ny }, (_, j) => I[j * Nx + i]);
    const [a, b] = dft(cr, ci);
    for (let j = 0; j < Ny; j++) { R[j * Nx + i] = a[j]; I[j * Nx + i] = b[j]; }
  }
  EI.fft2(Nx, Ny).forward(re, im);
  assert.ok(maxDiff(re, R) < 1e-10 && maxDiff(im, I) < 1e-10);
});

test("forward then inverse returns N times the input", () => {
  const Nx = 64, Ny = 32, re = rand(Nx * Ny, 5), im = rand(Nx * Ny, 6), r0 = Float64Array.from(re), i0 = Float64Array.from(im);
  const f = EI.fft2(Nx, Ny);
  f.forward(re, im); f.inverse(re, im);
  const N = Nx * Ny;
  assert.ok(maxDiff(re.map((v) => v / N), r0) < 1e-12 && maxDiff(im.map((v) => v / N), i0) < 1e-12);
});

test("the row-batched column pass is bit-identical to transforming each column separately", () => {
  const Nx = 32, Ny = 16, re = rand(Nx * Ny, 7), im = rand(Nx * Ny, 8), R = Float64Array.from(re), I = Float64Array.from(im);
  EI.fftColumns(Nx, Ny)(re, im, false);
  const f = EI.fft1(Ny), tr = new Float64Array(Ny), ti = new Float64Array(Ny);
  for (let i = 0; i < Nx; i++) {
    for (let j = 0; j < Ny; j++) { tr[j] = R[j * Nx + i]; ti[j] = I[j * Nx + i]; }
    f(tr, ti, 0, false);
    for (let j = 0; j < Ny; j++) { R[j * Nx + i] = tr[j]; I[j * Nx + i] = ti[j]; }
  }
  assert.deepEqual(re, R);
  assert.deepEqual(im, I);
});
