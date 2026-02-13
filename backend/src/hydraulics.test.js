import test from 'node:test';
import assert from 'node:assert';
import { hoseLossPer100m } from './hydraulics.js';

test('hoseLossPer100m - known diameters', async (t) => {
  await t.test('diameter 38mm, flow 1000Lpm', () => {
    assert.strictEqual(hoseLossPer100m(38, 1000), 0.9);
  });
  await t.test('diameter 45mm, flow 1000Lpm', () => {
    assert.strictEqual(hoseLossPer100m(45, 1000), 0.6);
  });
  await t.test('diameter 65mm, flow 1000Lpm', () => {
    assert.strictEqual(hoseLossPer100m(65, 1000), 0.3);
  });
  await t.test('diameter 75mm, flow 1000Lpm', () => {
    assert.strictEqual(hoseLossPer100m(75, 1000), 0.25);
  });
  await t.test('diameter 100mm, flow 1000Lpm', () => {
    assert.strictEqual(hoseLossPer100m(100, 1000), 0.12);
  });
});

test('hoseLossPer100m - unknown diameter uses default factor 0.5', () => {
  assert.strictEqual(hoseLossPer100m(50, 1000), 0.5);
});

test('hoseLossPer100m - variation in flow', async (t) => {
  await t.test('zero flow', () => {
    assert.strictEqual(hoseLossPer100m(38, 0), 0);
  });
  await t.test('2000Lpm flow (double 1000Lpm)', () => {
    assert.strictEqual(hoseLossPer100m(38, 2000), 1.8);
  });
  await t.test('500Lpm flow (half 1000Lpm)', () => {
    assert.strictEqual(hoseLossPer100m(38, 500), 0.45);
  });
});
