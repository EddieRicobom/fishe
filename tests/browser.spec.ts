import { test, expect } from '@playwright/test';

for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
]) {
  test(`inicia, captura, pausa, salva e restaura em ${width}×${height}`, async ({ page }, info) => {
    const errors: string[] = [];
    const capture = async (name: string) => {
      // Full-resolution readback can stall SwiftShader on hosted runners.
      // Keep the local gallery and let Playwright capture CI failures instead.
      if (process.env.GITHUB_ACTIONS === 'true') return;
      // Chromium may still be replacing the compositor surface after a viewport change.
      await expect(async () => {
        await page.screenshot({
          path: info.outputPath(name + '.jpg'),
          quality: 88,
          timeout: 25000,
        });
      }).toPass({ timeout: 45000, intervals: [300, 900, 1500] });
    };
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (req) => {
      if (!req.url().startsWith('http://127.0.0.1:4178/fishe/') && !req.url().startsWith('data:'))
        errors.push(req.url());
    });
    page.on('response', (r) => {
      if (!r.ok() && r.status() !== 304) errors.push(r.url());
    });
    await page.setViewportSize({ width, height });
    // Production Three.js may suppress shader diagnostics. Check the actual WebGL links.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const link = gl.linkProgram;
      gl.linkProgram = function (program) {
        link.call(this, program);
        if (!this.getProgramParameter(program, this.LINK_STATUS)) {
          console.error(
            'WebGL',
            this.getProgramInfoLog(program),
            this.getAttachedShaders(program)?.map((s) => this.getShaderInfoLog(s)),
          );
        }
      };
    });
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Fishe' })).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      );
    });
    await capture('menu');
    await page.getByRole('button', { name: 'Novo jogo' }).click();
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.locator('.hub-panel')).toBeVisible();
    await capture('station');
    await page.locator('[data-tab="kitchen"]').click();
    await expect(page.locator('.hub-content')).toContainText('Instale a Cozinha do Chef');
    await page.locator('[data-tab="research"]').click();
    await expect(page.locator('.hub-content')).toContainText('Instale a Sala de Pesquisa');
    await page.locator('[data-tab="workshop"]').click();
    await expect(page.locator('[data-id="tank"]')).toBeVisible();
    await expect(page.locator('[data-id="kitchen"]')).toBeVisible();
    await page.locator('[data-tab="catalog"]').click();
    await expect(page.locator('.hub-content article')).toHaveCount(81);
    await page.getByRole('button', { name: 'Partir em expedição' }).click();
    await expect(page.getByTestId('hud')).toBeVisible();
    await expect(page.locator('#rod')).toHaveAttribute('data-phase', 'idle');
    await expect(page.locator('#captions')).toContainText('[Som: ambiente]');
    await capture('boat');
    await page.keyboard.press('e');
    await expect(page.locator('#lock')).toBeVisible();
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.locator('#bag')).toContainText('1 ·');
    await expect(page.locator('#airNum')).not.toHaveText('100%');
    await capture('dive');
    await page.keyboard.press('p');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Salvar jogo' }).click();
    await expect(page.getByRole('status')).toHaveText('Progresso salvo.');
    await page.reload();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.locator('#bag')).toContainText('1 ·');
    await page.keyboard.press('e');
    await page.keyboard.press('v');
    await page.locator('[data-tab="inventory"]').click();
    await page.getByRole('button', { name: 'Expor' }).click();
    await page.locator('[data-tab="aquarium"]').click();
    await expect(page.locator('.hub-content')).toContainText('1 / 3');
    await capture('aquarium');
    expect(errors).toEqual([]);
  });
}
