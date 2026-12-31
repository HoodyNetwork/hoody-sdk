// The sign of a kind of filter, in the filter window and on the chips of what is chosen. A filter that names none itself goes by its id.
import type { PixelSignName } from '../PixelSign';
import type { FilterChip } from './FilterChips.pure';

const SIGN: Readonly<Record<string, PixelSignName>> = {
  state: 'pulse', status: 'pulse', needs: 'pulse', sev: 'pulse', answer: 'pulse', result: 'pulse', show: 'clock', kind: 'web', pause: 'lock', at: 'server', server: 'server', project: 'projects', realm: 'office', plan: 'wallet', price: 'wallet', access: 'lock', lock: 'lock',
  computer: 'computer', vms: 'vm', program: 'program', script: 'terminal', where: 'map', country: 'map', win: 'clock', src: 'list', mb: 'mail', unread: 'mail', apps: 'chat', link: 'web', disk: 'disk',
  diskType: 'disk', bandwidth: 'signal', traffic: 'signal', unlimited: 'signal',
};
export const signOf = (f: FilterChip): PixelSignName => f.sign ?? SIGN[f.id] ?? 'list';
