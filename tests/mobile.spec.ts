import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test('captura, volta ao porto e salva por toque nas duas orientações', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  const capture = async (name: string) => {
    if (process.env.GITHUB_ACTIONS === 'true') return;
    // Chromium replaces the compositor surface after a change of viewport.
    await expect(async () => {
      await page.screenshot({ path: info.outputPath(`${name}.jpg`), quality: 88, timeout: 25000 });
    }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
  };
  const hub = page.locator('.hub-panel');
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Fishe', exact: true })).toBeVisible();
  await capture('menu-retrato');
  await page.getByRole('button', { name: 'Novo jogo' }).tap();
  await expect(hub).toBeVisible();
  await page.locator('[data-tab="catalog"]').tap();
  await page.locator('#biomeFilter').selectOption('4');
  await expect(page.locator('.hub-content article')).toHaveCount(21);
  await page.locator('[data-tab="kitchen"]').tap();
  await expect(page.locator('.hub-content')).toContainText('Instale a Cozinha do Chef');
  await page.locator('[data-tab="research"]').tap();
  await expect(page.locator('.hub-content')).toContainText('Instale a Sala de Pesquisa');
  await page.locator('[data-tab="orders"]').tap();
  await capture('cais-retrato');
  await page.getByRole('button', { name: 'Partir em expedição' }).tap();
  await expect(page.getByTestId('hud')).toBeVisible();
  await page.locator('#rod').tap();
  await expect(page.locator('#rod')).not.toHaveAttribute('data-phase', 'idle');
  await expect(page.locator('#captions')).toContainText('[Som: isca na água]');
  await capture('barco-retrato');
  await page.locator('[data-act="dive"]').tap();
  await expect(page.locator('#lock')).toBeVisible();
  await page.locator('[data-touch="fire"]').tap();
  await expect(page.locator('#bag')).toContainText('1 ·');

  await page.locator('[data-touch="switch"]').tap();
  await expect(page.locator('#tool')).toContainText('Rede');
  await capture('mergulho-retrato');
  await page.setViewportSize({ width: 844, height: 390 });
  await capture('mergulho-paisagem');
  await page.locator('[data-touch="surface"]').tap();
  await page.locator('[data-act="port"]').tap();
  await expect(hub).toBeVisible();
  await expect(page.locator('.expedition-recap')).toContainText('Captura mais valiosa');
  await capture('retorno');
  await page.locator('.hub-top').getByRole('button', { name: 'Pausar' }).tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar jogo' }).tap();
  await expect(page.getByRole('status')).toHaveText('Progresso salvo.');
  expect(errors).toEqual([]);
});
