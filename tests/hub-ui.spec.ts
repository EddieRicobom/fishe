import { test, expect } from '@playwright/test';
import { freshState, SAVE_KEY, SAVE_VERSION } from '../src/core/save';
import { BIOME_ORDER } from '../src/core/world';
import type { CatchRecord, GameState } from '../src/core/types';
import { ORDERS } from '../src/data/progression';
import { species, type Species } from '../src/data/species';

let seq = 0;
function catchOf(entry: Species, weight = 0.6): CatchRecord {
  seq++;
  return {
    id: `hub-ui-${seq}`,
    speciesId: entry.id,
    length: entry.size[0],
    weight,
    biome: BIOME_ORDER[entry.biome],
    depth: entry.depth[0],
    hour: 9,
    weather: 'clear',
    bait: 'shrimp',
    rarity: entry.rarity,
    method: 'harpoon',
    value: entry.value,
  };
}

function richSave(): GameState {
  const state = freshState(9021);
  state.version = SAVE_VERSION;
  state.coins = 3000;
  state.xp = 320;
  state.trip = 5;
  state.equipment = { tank: 4, fins: 4, harpoon: 3, net: 3, rod: 3, lamp: 4, bag: 4 };
  state.facilities = { aquarium: 2, kitchen: 3, workshop: 1, market: 1, research: 1 };
  state.aquariumCare = 0;
  const sardinha = species.find((fish) => fish.id === 'sardinha')!;
  const donzela = species.find((fish) => fish.id === 'donzela')!;
  const corcoroca = species.find((fish) => fish.id === 'corcoroca')!;
  const rare = species.find((fish) => fish.biome === 1 && fish.rarity === 1)!;
  const kelp = species.find((fish) => fish.biome === 2)!;
  state.inventory = [
    catchOf(sardinha, 0.55),
    catchOf(sardinha, 0.62),
    catchOf(donzela, 0.5),
    catchOf(corcoroca, 1.2),
    catchOf(rare, 0.85),
    catchOf(rare, 0.92),
    catchOf(kelp, 2.1),
  ];
  const aquariumSpecies = [donzela, rare, kelp];
  state.aquarium = aquariumSpecies.map((entry) => catchOf(entry, Math.max(0.5, entry.weight[0])));
  state.catalog = Object.fromEntries(
    species.slice(0, 48).map((entry, index) => {
      const lastCatch = catchOf(entry, Math.max(0.2, entry.weight[0]));
      return [
        entry.id,
        {
          count: 1 + (index % 3),
          maxLength: entry.size[1],
          maxWeight: entry.weight[1],
          lastCatch,
        },
      ];
    }),
  );
  state.research.culinaria = true;
  for (const order of ORDERS.slice(0, 5)) {
    state.orders[order.id] = { deadline: 20, completed: true };
  }
  state.orders[ORDERS[5].id] = { deadline: 15, completed: false };
  return state;
}

test('cozinha, serve, pesquisa, alimenta o aquário e revisa as abas da estação', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const state = richSave();
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [SAVE_KEY, JSON.stringify(state)] as const,
  );
  const shot = async (name: string) => {
    if (process.env.GITHUB_ACTIONS === 'true') return;
    await expect(async () => {
      await page.screenshot({
        path: info.outputPath(name + '.jpg'),
        quality: 88,
        timeout: 25000,
      });
    }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
  };
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.hub-panel')).toBeVisible();

  await page.locator('[data-tab="orders"]').click();
  await shot('encomendas-cadeia');

  await page.locator('[data-tab="kitchen"]').click();
  await expect(page.locator('.hub-content')).toContainText('Caldeirada do cais');
  await shot('cozinha');
  await page.locator('[data-action="cook"][data-id="caldeirada"]').click();
  await expect(page.locator('.hub-tip')).toContainText('Caldeirada do cais');
  await expect(page.locator('.hub-content')).toContainText('2 porções');
  await page.locator('[data-action="meal"][data-id="caldeirada"]').click();
  await expect(page.locator('.hub-dish')).toContainText('Caldeirada do cais');
  await shot('cozinha-prato-servido');

  await page.locator('[data-tab="research"]').click();
  await expect(page.locator('.hub-content')).toContainText('Ligas de pressão');
  await shot('pesquisa');
  await page.locator('[data-action="research"][data-id="acustica"]').click();
  await expect(page.locator('.hub-tip')).toContainText('Pesquisa concluída: Acústica de cardume');
  await expect(page.locator('.hub-content')).toContainText('Acústica de cardume · Concluído');

  await page.locator('[data-tab="aquarium"]').click();
  await expect(page.locator('.hub-actions')).toBeVisible();
  await shot('aquario-montado');
  await page.locator('[data-action="feedAquarium"]').click();
  await expect(page.locator('.hub-tip')).toContainText('Aquário alimentado');
  await expect(page.locator('.hub-content')).toContainText('Trato especial por 3 viagens');

  await page.locator('[data-tab="workshop"]').click();
  await expect(page.locator('[data-id="tank"]')).toContainText('Melhorar');
  await expect(page.locator('.hub-content')).toContainText('Cozinha do Chef · nível 3/3');
  await shot('oficina-niveis');
  await page.locator('[data-action="giants"]').click();
  await expect(page.locator('.giant-file')).toHaveCount(6);
  await shot('guia-gigantes');
  await page.locator('[data-action="seeNet"]').click();
  await expect(page.locator('[data-id="net"]')).toBeVisible();
  await expect(page.locator('[data-id="rod"]')).toBeVisible();
  await page.locator('[data-action="start"]').click();
  const target = page.locator('#rodTarget');
  await expect(target).toContainText('Costa');
  await target.click();
  await expect(target).toContainText('Moreia');
  await target.click();
  await expect(target).toContainText('Barracuda');
  await target.click();
  await expect(target).toContainText('Costa');
  expect(errors).toEqual([]);
});
