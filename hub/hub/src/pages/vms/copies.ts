// What of a VM can be copied, the same in every menu it has: its name, which its commands take, its own id, and the computer it
// runs on.
import type { CopyThing } from '@kit';

export const vmCopies = (vm: { name: string; vmId: string | null }, computerId: string | undefined): CopyThing[] => [
  { kind: 'vmName', value: vm.name, field: 'name' },
  { kind: 'vmId', value: vm.vmId, field: 'vm_id' },
  { kind: 'computerId', value: computerId, field: 'computer_id' },
];
