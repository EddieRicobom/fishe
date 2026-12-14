import { test, expect } from '@playwright/test';
import { makeBosses } from '../src/core/boss';
import { freshState, SAVE_KEY, SAVE_VERSION } from '../src/core/save';
import { avoidReef, blocksSight, terrain } from '../src/core/terrain';
import type { GameState, Vec3 } from '../src/core/types';

function freeSpot(bossPosition: Vec3) {
  for (const radius of [4, 5, 6]) {
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 18) {
      const dx = Math.sin(angle) * radius,
        dz = Math.cos(angle) * radius;
      const from = { x: bossPosition.x + dx, y: bossPosition.y, z: bossPosition.z + dz };
      const settled = avoidReef({ ...from }, 0.36);
      if (Math.hypot(settled.x - from.x, settled.y - from.y, settled.z - from.z) > 0.01) continue;
      if (terrain.some((rock) => blocksSight(from, bossPosition, rock, -0.18))) continue;
      return from;
    }
  }
  throw new Error('sem posição livre para o chefe');
}

function bossSave(): GameState {
  const state = freshState(4242);
  state.version = SAVE_VERSION;
  state.xp = 100;
  state.trip = 2;
  state.coins = 420;
  Object.assign(state.equipment, { tank: 3, lamp: 2, harpoon: 2, fins: 3 });
  Object.assign(state.facilities, { workshop: 1, research: 1 });
  state.scene = 'dive';
  const boss = makeBosses(61.7)[0];
  boss.position = avoidReef({ ...boss.home }, 0.55);
  boss.home = { ...boss.position };
  boss.phase = 'recover';
  boss.timer = 5;
  const playerPosition = freeSpot(boss.position);
  const dx = boss.position.x - playerPosition.x,
    dz = boss.position.z - playerPosition.z;
  const yaw = Math.atan2(-dx, -dz);
  state.expedition = {
    seed: 777,
    depthLimit: 61.7,
    clock: 10,
    diveClock: 10,
    hour: 9,
    weather: 'clear',
    bait: 'shrimp',
    player: {
      position: playerPosition,
      velocity: { x: 0, y: 0, z: 0 },
      yaw,
      pitch: 0,
      air: 140,
      health: 100,
      stamina: 100,
      weapon: 'harpoon',
      cooldown: 0,
      dodgeCooldown: 0,
      distractionCooldown: 0,
      invulnerability: 2,
      concealed: false,
    },
    fish: [],
    predators: [],
    bosses: [boss],
    haul: [],
    rod: {
      phase: 'idle',
      timer: 0,
      tension: 0,
      progress: 0,
      targetMin: 0.25,
      targetMax: 0.8,
      speciesId: null,
      result: null,
    },
    meal: null,
    deepVisited: true,
    distraction: null,
  };
  return state;
}

async function openBossSave(
  page: import('@playwright/test').Page,
  errors: string[],
  touch = false,
) {
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('request', (req) => {
    if (!req.url().startsWith('http://127.0.0.1:4178/fishe/') && !req.url().startsWith('data:'))
      errors.push(req.url());
  });
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [SAVE_KEY, JSON.stringify(bossSave())] as const,
  );
  await page.goto('./');
  if (touch) await page.getByRole('button', { name: 'Continuar' }).tap();
  else await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByTestId('hud')).toBeVisible();
  await expect(page.locator('#boss')).toBeVisible();
  await expect(page.locator('#bossName')).toHaveText('Manta Sombria');
  await expect(page.locator('#bossPhase')).toContainText('Ponto fraco exposto');
  await expect(page.locator('#lock')).toContainText('Manta Sombria');
  await expect(page.locator('#area')).toContainText('Zona Crepuscular');
}

async function capture(page: import('@playwright/test').Page, path: string) {
  if (process.env.GITHUB_ACTIONS === 'true') return;
  await expect(async () => {
    await page.screenshot({ path, quality: 88, timeout: 25000 });
  }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
}

test('mostra chefe, ponto fraco e barra de vida no mergulho', async ({ page }, info) => {
  const errors: string[] = [];
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBossSave(page, errors);
  await capture(page, info.outputPath('chefe-mergulho.jpg'));
  expect(errors).toEqual([]);
});

test.describe('chefe no celular', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('mantém barra de vida e comandos de toque nas duas orientações', async ({ page }, info) => {
    const errors: string[] = [];
    await openBossSave(page, errors, true);
    await expect(page.locator('.touch-controls')).toBeVisible();
    await expect(page.locator('[data-touch="fire"]')).toBeVisible();
    await capture(page, info.outputPath('chefe-retrato.jpg'));
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('#boss')).toBeVisible();
    await expect(page.locator('[data-touch="fire"]')).toBeVisible();
    await expect(page.locator('[data-touch="surface"]')).toBeHidden();
    await capture(page, info.outputPath('chefe-paisagem.jpg'));
    expect(errors).toEqual([]);
  });
});
