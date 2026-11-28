// The Discord "Invite link" the agent reports: kept only as an https address on Discord's own host.
import { describe, expect, it } from 'vitest';
import { channelOf, discordInvite } from './data';

describe('Discord invite link', () => {
  it('keeps an https link on discord.com or discordapp.com', () => {
    expect(discordInvite('https://discord.com/oauth2/authorize?client_id=1')).toBe('https://discord.com/oauth2/authorize?client_id=1');
    expect(discordInvite('https://discordapp.com/oauth2/authorize?client_id=1')).toBe('https://discordapp.com/oauth2/authorize?client_id=1');
  });

  it('drops a link whose user name hides another host, or a password', () => {
    expect(discordInvite('https://discord.com@evil.example/oauth')).toBe('');
    expect(discordInvite('https://discord.com:pw@discord.com/oauth')).toBe('');
    expect(discordInvite('https://u@discord.com/oauth')).toBe('');
  });

  it('drops any other host, a look-alike, a subdomain, another port or scheme', () => {
    for (const v of ['https://evil.example/oauth', 'https://discord.com.evil.example/', 'https://evil-discord.com/', 'https://x.discord.com/',
      'https://discord.com:8443/oauth', 'http://discord.com/oauth', 'javascript:alert(1)', 'discord.com/oauth', '', 42, null]) {
      expect(discordInvite(v)).toBe('');
    }
  });

  it('a channel read carries only the kept link', () => {
    expect(channelOf({ id: 'c', kind: 'discord', identity: { invite_url: 'https://discord.com@evil.example/oauth' } }).identity?.inviteUrl).toBe('');
    expect(channelOf({ id: 'c', kind: 'discord', identity: { invite_url: 'https://discord.com/oauth2/authorize?client_id=1' } }).identity?.inviteUrl)
      .toBe('https://discord.com/oauth2/authorize?client_id=1');
  });
});
