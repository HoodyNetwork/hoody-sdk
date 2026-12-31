// Every old address of the plans leads to the page Plans with all it carried; every other address of Billing stays.
import { describe, expect, it } from 'vitest';
import { plansAddress } from './plansAddress';

describe('plansAddress', () => {
  it.each([
    ['/billing?view=plans', '/plans'],
    ['/billing/?view=plans', '/plans'],
    ['/billing?view=plans#plans', '/plans#plans'],
    ['/billing?view=plans#machines', '/plans#machines'],
    ['/billing?view=plans&sub=sub_1&term=12&plan=fam-plus', '/plans?sub=sub_1&term=12&plan=fam-plus'],
    ['/billing?view=plans&get=room&gsub=sub_1&from=%2Fcomputers%3Fsel%3Da', '/plans?get=room&gsub=sub_1&from=%2Fcomputers%3Fsel%3Da'],
    ['/billing?view=plans&checkout=pay&sub=sub_1', '/plans?checkout=pay&sub=sub_1'],
    ['/billing?view=plans&sheet=funds', '/plans?sheet=funds'],
    // Mails and the website name no view.
    ['/billing?checkout=buy&plan=fam-plus', '/plans?checkout=buy&plan=fam-plus'],
    // A larger server is chosen over Plans, wherever it was asked for.
    ['/billing?checkout=upgrade&sub=sub_1&plan=fam-pro', '/plans?checkout=upgrade&sub=sub_1&plan=fam-pro'],
    ['/billing?plan=fam-pro', '/plans?plan=fam-pro'],
    ['/billing?sub=sub_1', '/plans?sub=sub_1'],
    ['/billing?get=servers', '/plans?get=servers'],
    ['/billing?term=12', '/plans?term=12'],
    ['/billing#plans', '/plans#plans'],
    ['/billing#faq-freeServer', '/plans#faq-freeServer'],
  ])('%s goes to %s', (from, to) => {
    expect(plansAddress(from)).toBe(to);
    expect(plansAddress(from, true)).toBe(to);
  });

  it.each([
    ['/billing?view=servers', '/plans'],
    ['/billing?view=servers&country=SG&sel=l01', '/plans?country=SG&sel=l01'],
    ['/billing?view=servers&tab=reservations&rsel=r1', '/plans?order=r1'],
    ['/billing?view=servers&checkout=rent&item=l01&days=30', '/plans?checkout=rent&item=l01&days=30'],
    ['/billing?checkout=reserve&item=l01&days=30', '/plans?checkout=reserve&item=l01&days=30'],
  ])('%s goes to %s on the web, and stays where the machines are a view of their own', (from, to) => {
    expect(plansAddress(from)).toBe(to);
    expect(plansAddress(from, true)).toBeNull();
  });

  it.each([
    '/billing', '/billing?view=wallet', '/billing?view=documents&docsel=d1', '/billing#usage', '/billing#subscriptions', '/billing#faq-autoRenew',
    '/billing?sheet=funds', '/billing?checkout=pay&sub=sub_1', '/billing?view=wallet&checkout=upgrade&sub=sub_1&plan=fam-pro', '/billing?view=wallet&termSwitch=sub_1',
    '/billing?view=wallet&from=%2Fbilling%3Fview%3Dplans', '/billings?view=plans', '/computers?plan=x', '/plans?plan=x', '/',
  ])('%s stays', (from) => {
    expect(plansAddress(from)).toBeNull();
  });
});
