// The mark of a storage in this folder: the kit's, by the picker's value. Decorative, the name always stands beside it.
import { StorageMark } from '../../../kit/data/StorageMark';

export function StorageLogo({ choice, size = 'md' }: { choice: string; size?: 'md' | 'lg' }) {
  return <StorageMark kind={choice} size={size === 'lg' ? 32 : 20} />;
}
