import type { Shots } from '@app/shots.types';

const path = '?sel=atlas.0000000000a1:1';
export default [
  { name: 'many' },
  { name: 'session', path, waitForText: 'Take control', extra: ['390-dark'] },
  { name: 'challenge', path, state: 'captcha', waitForText: 'Hand back' },
  { name: 'start', path: '?win=start' },
  { name: 'lookup', path: '?win=number' },
  { name: 'startwith', path: path + '&win=startwith' },
  { name: 'signins', path: path + '&win=signins' },
  { name: 'stop', path: path + '&win=stop' },
  { name: 'restart', path: path + '&win=restart' },
  { name: 'clear', path: path + '&win=clear' },
  { name: 'copy', path: path + '&win=copy' },
  { name: 'close', path: path + '&win=close' },
  { name: 'stopped', state: 'stopped', path },
  { name: 'loading', state: 'loading', path },
  { name: 'error', state: 'error', path },
  { name: 'empty', state: 'empty', computer: false },
  { name: 'stop-pending', state: 'pending', path: path + '&win=stop', act: [{ click: 'Stop browser' }] },
] satisfies Shots;
