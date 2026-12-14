import { expect, it } from 'vitest';
import { waterLevel, Buoyancy } from '../src/render/waves';

it('mantém a superfície contínua e com mais energia na chuva', () => {
  let peakSpeed = 0,
    energy = 0,
    storm = 0,
    previous = waterLevel(6.8, -1.3, 0, 0);
  for (let i = 1; i <= 60 * 60; i++) {
    const y = waterLevel(6.8, -1.3, i / 60, 0);
    peakSpeed = Math.max(peakSpeed, Math.abs(y - previous) * 60);
    previous = y;
    energy += y * y;
    storm += waterLevel(6.8, -1.3, i / 60, 1) ** 2;
  }
  expect(peakSpeed).toBeLessThan(1.2);
  expect(energy).toBeGreaterThan(10);
  expect(storm).toBeGreaterThan(energy * 1.8);
});

it('amortece o casco independentemente da taxa de atualização', () => {
  const simulate = (fps: number) => {
    const pose = new Buoyancy();
    for (let i = 0; i <= fps * 18; i++) pose.update(1 / fps, (x, z) => waterLevel(x, z, i / fps, 0));
    return pose;
  };
  const slow = simulate(30),
    fast = simulate(120);
  expect(Math.abs(slow.y - fast.y)).toBeLessThan(0.01);
  expect(Math.abs(slow.pitch - fast.pitch)).toBeLessThan(0.003);
  expect(Math.abs(slow.roll - fast.roll)).toBeLessThan(0.003);
});
