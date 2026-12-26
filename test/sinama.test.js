'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('sistem testinin kararı', async () => {
  const { decide, gpuName, cpuName } = await import('../shared/sinama.js');
  const q = (fps, hz) => { const r = decide(fps, hz); return [r.quality, r.cap, r.note]; };
  assert.deepEqual(q({ low: 900, mid: 800, high: 600, ultra: 300 }, 144), ['ultra', 0, 'S'], 'güçlü bilgisayar en yüksekte');
  assert.deepEqual(q({ low: 500, mid: 400, high: 200, ultra: 90 }, 144), ['high', 0, 'A'], 'ultra 144 ekranı dolduramaz');
  assert.deepEqual(q({ low: 500, mid: 400, high: 200, ultra: 90 }, 60), ['ultra', 0, 'S'], '60 Hz ekranda yeter');
  assert.deepEqual(q({ low: 150, mid: 110, high: 80, ultra: 42 }, 144), ['high', 0, 'A'], 'hiçbiri ekranı doldurmuyorsa 75 veren en ağırı');
  assert.deepEqual(q({ low: 60, mid: 44 }, 60), ['low', 0, 'C']);
  assert.deepEqual(q({ low: 30, min: 41 }, 60), ['min', 0, 'D']);
  assert.deepEqual(q({ low: 20, min: 28 }, 60), ['min', 30, 'D'], 'çok yavaşsa sabit 30');
  assert.equal(decide({ low: 9000, mid: 9000, high: 9000, ultra: 9000 }, 60).score, 9999);
  assert.ok(decide({ low: 150, mid: 40 }, 60).score < decide({ low: 200, mid: 190, high: 60 }, 60).score);
  assert.equal(gpuName('ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028A1) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'NVIDIA GeForce RTX 4050 Laptop GPU');
  assert.equal(gpuName('ANGLE (Intel, Intel(R) UHD Graphics (0x0000A7A8) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'Intel UHD Graphics');
  assert.equal(gpuName(null), 'Bilinmiyor');
  assert.equal(cpuName('13th Gen Intel(R) Core(TM) i5-13420H'), 'Intel Core i5-13420H');
  assert.equal(cpuName('AMD Ryzen 5 5600X 6-Core Processor             '), 'AMD Ryzen 5 5600X');
  assert.equal(cpuName('Intel(R) Core(TM) i7-9700 CPU @ 3.00GHz'), 'Intel Core i7-9700');
});
