// The place Access of a computer (it took the tabs Permissions, Connect and Network): kept in the URL under the old address, one
// of the five places, and it holds what the access drawer held (who can open the programs), then SSH, the internet, the firewall
// and the project with its realms, and how access works. The drawer is gone.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { links } from './links';
import strings from './parts/AccessDrawer.strings.en.json';
import pageStrings from './strings.en.json';
import { nowSays, permissionsTesting, SLOW } from './permissions.testing';

const { openPermissions, leaveAndReturn } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const [ATLAS, , THIRD] = computers;
if (!ATLAS || !THIRD) throw new Error('fixture computers');

/** The row of places of an opened computer, named after it. */
const places = (name: string) => within(screen.getByRole('tablist', { name })).getAllByRole('tab');

describe('computers: the place Access', () => {
  it('links.permissions names the computer by its handle and the tab', () => {
    expect(links.permissions('atlas.2c4b')).toBe('/computers?sel=atlas.2c4b&tab=permissions');
    expect(links.firewall('atlas.2c4b')).toBe('/computers?sel=atlas.2c4b&tab=network&at=firewall');
  });

  it('is one of the five places, after Programs & addresses, and a deep link selects it', async () => {
    const panel = await openPermissions(THIRD);
    const five = [pageStrings['tab.overview'], pageStrings['place.programs'], pageStrings['place.access'], pageStrings['place.storage'], pageStrings['place.settings']];
    // Desktop and Files may stand between them: they are things of the computer, no places.
    expect(places(THIRD.name).map((x) => x.textContent ?? '').filter((x) => five.includes(x))).toEqual(five);
    expect(within(screen.getByRole('tablist', { name: THIRD.name })).getByRole('tab', { name: pageStrings['place.access'] })).toHaveAttribute('aria-selected', 'true');
    expect(panel).toHaveAttribute('aria-label', pageStrings['place.access']);
    await within(panel).findByText(nowSays('anyone', THIRD), undefined, SLOW);
  }, 40000);

  it('says who can open the programs and why, then the choice, SSH, the internet, the firewall, the project with its realms, and how access works', async () => {
    const panel = await openPermissions(THIRD);
    await within(panel).findByText(nowSays('anyone', THIRD), undefined, SLOW);
    expect(panel).toHaveTextContent(strings['perm.why.none']);
    expect(within(panel).getByRole('radio', { name: new RegExp(strings['acc.anyone']) })).toBeChecked();
    // The order: who can open, then one row each, then how access works.
    const row = (name: RegExp) => within(panel).getByRole('button', { name });
    const order = [within(panel).getByRole('radiogroup', { name: strings['acc.choice'] }), row(/^SSH\b/), row(/^Internet\b/), row(/^Firewall\b/), row(/^Project\b/), within(panel).getByRole('button', { name: strings['perm.how.title'] })];
    for (const [i, x] of order.entries()) if (i > 0) expect(order[i - 1]!.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING, `${i}`).toBeTruthy();
    // The realms are a fact of the project, which opens under its row.
    await userEvent.click(row(/^Project\b/));
    expect(within(panel).getByText(strings['perm.realms.title'], { selector: 'dt' })).toBeVisible();
  }, 40000);

  it('the drawer is gone: no access dialog opens with the place', async () => {
    const panel = await openPermissions(ATLAS);
    await within(panel).findByText(nowSays('myIp', ATLAS, '203.0.113.7'), undefined, SLOW);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('[data-overlay-id="computers-access"]')).toBeNull();
  }, 40000);

  it('left for the Overview and opened again it reads the rules and shows them in the page, not over it', async () => {
    await openPermissions(THIRD);
    const panel = await leaveAndReturn(pageStrings);
    await within(panel).findByText(nowSays('anyone', THIRD), undefined, SLOW);
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 40000);
});
