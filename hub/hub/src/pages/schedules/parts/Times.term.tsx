// The terminal's time fields: the kit's own, which draw themselves there.
import { DateTimeField, TimeField } from '@kit';
import type { AtDateProps, AtTimeProps } from './Times';

export const AtTime = ({ errorMessage, isDisabled = false, ...p }: AtTimeProps) => <TimeField {...p} isDisabled={isDisabled} errorMessage={errorMessage} />;
export const AtDate = (p: AtDateProps) => <DateTimeField {...p} />;
