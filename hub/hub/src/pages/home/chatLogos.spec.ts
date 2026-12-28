// Playwright: the Bots idea names Telegram, Slack and Discord, each with its
// official mark right before the name, on the same line, in the setup card (the one place the ideas show; the Welcome is a
// short entry without them), in light and dark, at 1440 and 390.
import { expect } from '@playwright/test';
import { hubUrl, test, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const BODY = strings['intro.bots.body'].replace('{{telegram}}', 'Telegram').replace('{{slack}}', 'Slack').replace('{{discord}}', 'Discord');
const PLACES = [
  // The setup card shows for the all-realms account with no computer (fixture 'invite': setup read answers an invite).
  { name: 'setup card', path: '/home', state: 'invite', realm: 'all', heading: '#home-fits-setup' },
] as const;

for (const theme of ['light', 'dark'] as const) {
  for (const width of [1440, 390]) {
    for (const place of PLACES) {
      test(`Bots idea in the ${place.name}: each chat app has its mark before its name (${theme}, ${width})`, async ({ hubPage: page }, info) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(hubUrl(place.path, { theme, state: place.state }).replace('/?', `/?fxrealm=${place.realm}&`));
        await page.locator('#hub-main').waitFor();
        const list = page.locator(`#hub-main ol[aria-labelledby="${place.heading.slice(1)}"]`);
        const idea = list.locator('[data-idea="bots"]');
        await expect(idea).toBeVisible();
        const apps = idea.locator('[data-chat-app]');
        await expect(apps).toHaveCount(3);
        for (const [i, name] of ['Telegram', 'Slack', 'Discord'].entries()) {
          const app = apps.nth(i);
          await expect(app).toHaveText(name);
          const mark = app.locator('svg');
          await expect(mark).toBeVisible();
          // One read of both boxes, so something still filling in above cannot move the line between two measures.
          const at = await app.evaluate((el) => {
            const [a, m] = [el.getBoundingClientRect(), el.querySelector('svg')!.getBoundingClientRect()];
            return { drawn: m.width > 0 && m.height > 0, fromStart: Math.abs(m.left - a.left), offLine: Math.abs(m.top + m.height / 2 - (a.top + a.height / 2)) };
          });
          expect(at.drawn).toBe(true);
          // The mark starts the name and sits on its line.
          expect(at.fromStart).toBeLessThan(1);
          expect(at.offLine).toBeLessThan(4);
        }
        // The body reads as the whole sentence, each name once.
        await expect(idea.locator('[class*="ideaBody"]')).toHaveText(BODY);
        await noSideScroll(page);
        await idea.screenshot({ path: info.outputPath(`home-bots-idea-${place.state}-${theme}-${width}.png`) });
      });
    }
  }
}
