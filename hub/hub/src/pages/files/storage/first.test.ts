// Which fields stand in sight: every one that is needed, by the names the program takes.
import { describe, expect, it } from 'vitest';
import { FIRST_KINDS, START, fieldsOf, oneDrivePaste, sentValues } from './first';
import { CHOICES, providerOf } from './providers';

const keys = (choice: string) => fieldsOf(choice).main.map((f) => f.key);

describe('the first fields', () => {
  it('no field that is needed is folded away, and none is lost (OneDrive\'s drive comes with its one paste)', () => {
    for (const c of CHOICES) {
      const { main, more } = fieldsOf(c.value);
      if (c.type !== 'onedrive') expect(more.filter((f) => f.required), c.value).toEqual([]);
      const all = providerOf(c.type)!.fields.filter((f) => !(c.type === 's3' && f.key === 'provider' && c.provider));
      expect([...main, ...more].map((f) => f.key).sort(), c.value).toEqual(all.map((f) => f.key).sort());
    }
  });
  it('26 kinds have an order of their own, and each has something in sight', () => {
    expect(FIRST_KINDS).toHaveLength(26);
    for (const k of FIRST_KINDS) expect(keys(k).length, k).toBeGreaterThan(0);
  });
  it('what rclone cannot open without is in sight: the share, the tenant, Apple\'s trust, the refresh token', () => {
    expect(keys('azurefiles')).toEqual(['account', 'key', 'share_name']);
    expect(keys('swift')).toEqual(['auth', 'user', 'key', 'tenant']);
    expect(keys('iclouddrive')).toEqual(['apple_id', 'password', 'trust_token', 'cookies']);
    expect(keys('sugarsync')).toEqual(['refresh_token']);
    expect(keys('filescom')).toEqual(['site', 'username', 'password']);
    expect(START.koofr).toEqual({ endpoint: 'https://app.koofr.net' });
  });
});

describe('OneDrive\'s one paste', () => {
  const od = 'type = onedrive\ntoken = {"access_token":"a"}\ndrive_id = b!1\ndrive_type = personal\n';
  it('is taken apart only when each of the three stands in it once', () => {
    expect(oneDrivePaste(od)).toEqual({ token: '{"access_token":"a"}', drive_id: 'b!1', drive_type: 'personal' });
    expect(oneDrivePaste(od + od)).toBeNull();
    expect(oneDrivePaste('token = x')).toBeNull();
    expect(sentValues('onedrive', { token: od })).toMatchObject({ drive_id: 'b!1' });
    expect(sentValues('drive', { token: od })).toEqual({ token: od });
  });
});
