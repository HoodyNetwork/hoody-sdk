import { describe, expect, it } from 'vitest';
import { stripOneFence } from './fence';

const doc = '{"v":3}';
const f = (body: string, tag = 'json') => '```' + tag + '\n' + body + '\n```';

describe('stripOneFence', () => {
  it('leaves plain text as is (trimmed)', () => {
    expect(stripOneFence(doc)).toBe(doc);
    expect(stripOneFence('  \n' + doc + '\n ')).toBe(doc);
  });
  it('removes one fence', () => {
    expect(stripOneFence(f(doc))).toBe(doc);
    expect(stripOneFence(f(doc, ''))).toBe(doc);
    expect(stripOneFence('\n ' + f(doc) + ' \n')).toBe(doc);
    expect(stripOneFence('```json\r\n' + doc + '\r\n```')).toBe(doc);
  });
  it('takes the tag in any case', () => {
    expect(stripOneFence(f(doc, 'JSON'))).toBe(doc);
    expect(stripOneFence(f(doc, 'Json'))).toBe(doc);
  });
  it('removes only the outer fence of a double fence, so the reader refuses what is left', () => {
    const out = stripOneFence(f(f(doc)));
    expect(out).toBe(f(doc));
    expect(out.startsWith('```')).toBe(true);
  });
  it('leaves prose before a fence', () => {
    const t = 'Here it is:\n' + f(doc);
    expect(stripOneFence(t)).toBe(t);
  });
  it('leaves prose after a fence', () => {
    const t = f(doc) + '\nEnjoy!';
    expect(stripOneFence(t)).toBe(t);
  });
  it('leaves an unclosed fence', () => {
    const t = '```json\n' + doc;
    expect(stripOneFence(t)).toBe(t);
  });
  it('leaves another language tag', () => {
    const t = f(doc, 'js');
    expect(stripOneFence(t)).toBe(t);
  });
  it('reads an empty fenced body as empty', () => {
    expect(stripOneFence('```json\n```')).toBe('');
  });
});
