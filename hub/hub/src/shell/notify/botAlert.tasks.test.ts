// Vitest: the browser alert's memory of a Bot's tasks that wait for the person (core/bots.ts counts them per Bot, as the agent
// does). A number, like the groups that ask a chat app: one more alerts, and what was answered is forgotten, so the next task
// that asks alerts again.
import { describe, expect, it } from 'vitest';
import type { BotWaits } from '@core/shell';
import { newWaits, writeDown } from './botAlert';

const BOT = 'c1~global~b1';
const TASKS = `${BOT}~tasks:`;
const waits = (at: number, n: number): BotWaits => ({ computer: 'c1', at, bots: new Set([BOT]), states: new Map(n > 0 ? [[TASKS, n]] : []) });

describe('a Bot\'s tasks that wait', () => {
  it('one more is new; the same number or fewer is not', () => {
    expect(newWaits(waits(1, 0), waits(2, 1))).toEqual([`${TASKS}=1`]);
    expect(newWaits(waits(1, 1), waits(2, 2))).toEqual([`${TASKS}=2`]);
    expect(newWaits(waits(1, 2), waits(2, 2))).toEqual([]);
    expect(newWaits(waits(1, 2), waits(2, 1))).toEqual([]);
  });
  it('said once; once answered, the next task that asks is said again', () => {
    const first = writeDown([], waits(10, 1), [`${TASKS}=1`]);
    expect(first.unsaid).toEqual([`${TASKS}=1`]);
    expect(writeDown(first.said, waits(20, 1), [`${TASKS}=1`]).unsaid).toEqual([]);
    const answered = writeDown(first.said, waits(30, 0), []);
    expect(answered.said).toEqual([]);
    expect(writeDown(answered.said, waits(40, 1), [`${TASKS}=1`]).unsaid).toEqual([`${TASKS}=1`]);
  });
});
