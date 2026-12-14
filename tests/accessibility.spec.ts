import { test, expect } from '@playwright/test';

test('acessibilidade, legendas e remapeamento de controles persistem', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Novo jogo' }).click();
  await expect(page.locator('.hub-panel')).toBeVisible();

  await page.locator('.hub-top').getByRole('button', { name: 'Pausar' }).click();
  await page.getByRole('button', { name: 'Configurações' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.locator('#highContrast').check();
  await page.locator('#largeText').check();
  await expect(page.locator('body')).toHaveClass(/high-contrast/);
  await expect(page.locator('body')).toHaveClass(/text-large/);
  if (process.env.GITHUB_ACTIONS !== 'true') {
    await expect(async () => {
      await page.screenshot({
        path: info.outputPath('config-acessibilidade.jpg'),
        quality: 88,
        timeout: 25000,
      });
    }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
  }
  await page.locator('.dialog [data-act="back"].choice').click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.dialog')).toHaveCount(0);
  if (process.env.GITHUB_ACTIONS !== 'true') {
    await expect(async () => {
      await page.screenshot({
        path: info.outputPath('estacao-alto-contraste.jpg'),
        quality: 88,
        timeout: 25000,
      });
    }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
  }

  await page.getByRole('button', { name: 'Partir em expedição' }).click();
  await expect(page.getByTestId('hud')).toBeVisible();
  await expect(page.locator('#captions')).toContainText('[Som: ambiente]');
  await expect(page.locator('#rod kbd')).toHaveText('Espaço');
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Como jogar' }).click();
  await page.getByRole('button', { name: 'Remapear controles' }).click();
  await expect(page.getByRole('dialog', { name: 'Remapear controles' })).toBeVisible();
  if (process.env.GITHUB_ACTIONS !== 'true') {
    await expect(async () => {
      await page.screenshot({
        path: info.outputPath('remapear.jpg'),
        quality: 88,
        timeout: 25000,
      });
    }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
  }

  await page.locator('[data-bind="rod"]').click();
  await expect(page.locator('.remap-status')).toContainText('Pressione uma tecla');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-bind="rod"] kbd')).toHaveText('Espaço');

  await page.locator('[data-bind="rod"]').click();
  await page.keyboard.press('t');
  await expect(page.locator('[data-bind="rod"] kbd')).toHaveText('T');
  await page.locator('[data-bind="forward"]').click();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('[data-bind="forward"] kbd')).toHaveText('↑');
  await page.locator('[data-bind="dodge"]').click();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#feedback')).toContainText('também está em');
  await expect(page.locator('[data-bind="dodge"] kbd')).toHaveText('↑');

  await page.locator('.dialog [data-act="back"].choice').click();
  await expect(page.getByRole('dialog', { name: 'Como jogar' })).toBeVisible();
  await page.locator('.dialog [data-act="back"].choice').click();
  await expect(page.locator('.dialog.pause')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#rod kbd')).toHaveText('T');
  await page.keyboard.press('t');
  await expect(page.locator('#rod')).not.toHaveAttribute('data-phase', 'idle');
  await page.keyboard.press('e');
  await expect(page.locator('.guide')).toContainText('↑');
  await page.keyboard.press('e');
  await expect(page.locator('#rod')).toBeVisible();

  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await page.locator('#subtitles').uncheck();
  await expect(page.locator('#captions')).toBeEmpty();
  await page.locator('.dialog [data-act="back"].choice').click();
  await page.getByRole('button', { name: 'Salvar jogo' }).click();
  await page.getByRole('button', { name: 'Salvar e sair' }).click();
  await expect(page.getByRole('heading', { name: 'Fishe' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('body')).toHaveClass(/high-contrast/);
  await expect(page.locator('body')).toHaveClass(/text-large/);
  await expect(page.locator('#rod kbd')).toHaveText('T');
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await expect(page.locator('#highContrast')).toBeChecked();
  await expect(page.locator('#largeText')).toBeChecked();
  await expect(page.locator('#subtitles')).not.toBeChecked();
  await page.locator('.dialog [data-act="back"].choice').click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('#rod kbd')).toHaveText('T');
  expect(errors).toEqual([]);
});
