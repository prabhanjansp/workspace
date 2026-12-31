import { expect, test } from '@playwright/test';

test('landing page displays Warm Stone & Terracotta theme, loaded visual assets, and interactive flows', async ({
  page,
}) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: /Your knowledge\. Your workspace\. Your way\./i }),
  ).toBeVisible();

  const images = [
    page.getByAltText(/WorkSpace editorial illustration/i),
    page.getByAltText(/Warm terracotta and sandstone editorial workspace page cover/i),
    page.getByAltText(/Diagram showing connected WorkSpace documents/i),
  ];

  for (const img of images) {
    await img.scrollIntoViewIfNeeded();
    await expect(img).toBeVisible();
    await expect
      .poll(() =>
        img.evaluate((el) => {
          const htmlImg = el as HTMLImageElement;
          return htmlImg.complete && htmlImg.naturalWidth > 0;
        }),
      )
      .toBe(true);
  }

  // Verify Warm Stone canvas (#f7f5f0 -> rgb(247, 245, 240)) in Light mode
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(lightBg).toBe('rgb(247, 245, 240)');

  // Interactive checklist toggle & database/kanban tabs
  await expect(page.getByText('2/3 Done')).toBeVisible();
  await page
    .getByRole('button', { name: /Explore interactive blocks, tables, and Kanban preview/i })
    .click();
  await expect(page.getByText('3/3 Done')).toBeVisible();

  await page.getByRole('tab', { name: /Kanban/i }).click();
  await expect(page.getByRole('heading', { name: 'Sprint Kanban Board' })).toBeVisible();

  await page.getByRole('tab', { name: /Table/i }).click();
  await expect(page.getByRole('heading', { name: 'Engineering Roadmap Database' })).toBeVisible();

  // Animated route milestone interaction
  await page
    .getByRole('button', { name: /Route information into structured views/i })
    .click();
  await expect(page.getByText(/Active Destination:/i)).toContainText('Databases & Kanban');

  // Toggle dark mode -> Warm Charcoal Stone (#111110 -> rgb(17, 17, 16))
  await page.getByRole('button', { name: /Switch to dark mode/i }).click();
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(darkBg).toBe('rgb(17, 17, 16)');
});
