// "Run a program" (?win=run): its ways in, its foot and the small rules of it. No DOM, no network.
import type { IconName } from '@kit';
import { useEffect, useRef, type ReactNode } from 'react';

export type RunWay = 'app' | 'github' | 'image' | 'command';
export const RUN_WAYS: readonly RunWay[] = ['app', 'github', 'image', 'command'];
export const readWay = (v: unknown): RunWay | undefined => RUN_WAYS.find((w) => w === v);

export interface WayWords { name: string; line: string }
export interface RunTile { id: string; name: string; mark?: ReactNode; mono?: boolean }
export interface RunFound { id: string; name: string; line?: string }

/** What a way in says to the window's foot. The press itself goes through a ref, so what it does is always this
 *  render's. No `label`: the way has nothing to press now (it shows what runs already). */
export interface RunFoot {
  label?: string;
  icon?: IconName;
  ready?: boolean;
  busy?: boolean;
  /** The line at the foot's start: why the button is off, or what pressing it means. */
  line?: string;
  mark?: IconName;
  /** Nothing is chosen yet: `line` is said only once the grey button is pressed (or on hover), not from the start. */
  missing?: boolean;
  /** Something was typed: closing asks first. */
  dirty?: boolean;
}
export type RunPress = { current: (() => void) | null };

/** Tells the window's foot, once per change of what it says. */
export function useFoot(onFoot: (f: RunFoot) => void, foot: RunFoot): void {
  const say = useRef(onFoot);
  say.current = onFoot;
  const sig = JSON.stringify(foot);
  useEffect(() => say.current(JSON.parse(sig) as RunFoot), [sig]);
}
