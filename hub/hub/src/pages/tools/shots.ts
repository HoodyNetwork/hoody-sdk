import type { Shots } from '@app/shots.types';

export default [{ name: 'all', extra: ['390-dark'] }, { name: 'search', path: '?q=email' }, { name: 'nothing', path: '?q=zzzz' }] satisfies Shots;
