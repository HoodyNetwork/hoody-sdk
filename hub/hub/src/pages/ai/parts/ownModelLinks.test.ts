// A chat of another computer: no block of its transcript leads to the models page (it acts on the top bar's computer); each
// such way goes to the chat's own model switch, or is left out without one. Every other link stays as it is.
import { describe, expect, it } from 'vitest';
import type { ConvBlock } from '@kit';
import { links } from '../links';
import { ownModelLinks } from './ownModelLinks';

const OWN = '/ai/c/s-1?computer=cedar.00c3&realm=global&details=model';
const SWITCH = 'Switch model';
const failure: ConvBlock = { k: 'line', key: 'f', text: 'No model can answer.', tone: 'bad', link: { label: 'Open AI models', href: links.list } };
const provider: ConvBlock = { k: 'line', key: 'p', text: 'This model needs more credit.', tone: 'info', credit: { switchHref: OWN, modelsHref: links.list } };
const hoody: ConvBlock = { k: 'line', key: 'h', text: 'This model needs more AI credit.', tone: 'info', credit: { switchHref: links.list, upgradeHref: '/billing/plans' } };
const saved: ConvBlock = { k: 'reply', key: 'r', text: 'saved', streaming: false, final: true, cost: null, at: null, explanation: { text: 'Too long for its model.', link: { label: 'Open AI models', href: links.list } } };
const other: ConvBlock = { k: 'line', key: 'o', text: 'Something else.', tone: 'muted', link: { label: 'Files', href: '/files' } };
const hrefs = (bs: readonly ConvBlock[]) => JSON.stringify(bs).match(/"(?:href|switchHref|modelsHref|upgradeHref)":"[^"]*"/g) ?? [];

describe('ownModelLinks', () => {
  it('every way to the models page goes to the chat\'s own model switch, labelled Switch model', () => {
    const out = ownModelLinks([failure, provider, hoody, saved, other], OWN, SWITCH);
    expect(hrefs(out).some((h) => h.endsWith(`"${links.list}"`))).toBe(false);
    expect(out[0]).toEqual({ ...failure, link: { label: SWITCH, href: OWN } });
    // The provider-credit line keeps its words and offers Switch model alone (no Models & keys).
    expect(out[1]).toEqual({ k: 'line', key: 'p', text: provider.text, tone: 'info', link: { label: SWITCH, href: OWN } });
    // Hoody AI credit keeps Upgrade (the account's) and switches the model on this chat.
    expect(out[2]).toEqual({ ...hoody, credit: { switchHref: OWN, upgradeHref: '/billing/plans' } });
    expect(out[3]).toEqual({ ...saved, explanation: { text: 'Too long for its model.', link: { label: SWITCH, href: OWN } } });
    expect(out[4]).toBe(other);
  });
  it('without a switch of its own: those links are left out, the words stay', () => {
    const out = ownModelLinks([failure, provider, hoody, saved], '', SWITCH);
    expect(hrefs(out).some((h) => h.endsWith(`"${links.list}"`))).toBe(false);
    expect(out.map((b) => (b.k === 'line' || b.k === 'reply' ? b.text : ''))).toEqual([failure.text, provider.text, hoody.text, 'saved']);
    // The provider line's own switch (the chat's, not the models page) stays.
    expect(out[1]).toMatchObject({ link: { label: SWITCH, href: OWN } });
    expect(out[0]).not.toHaveProperty('link');
    expect(out[2]).not.toHaveProperty('credit');
    expect(out[3]).toEqual({ ...saved, explanation: { text: 'Too long for its model.' } });
  });
  it('blocks with no such link: the same array', () => {
    const bs = [other];
    expect(ownModelLinks(bs, OWN, SWITCH)).toBe(bs);
  });
});
