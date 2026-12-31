import { Text } from '@term/prim';
import type * as Web from './RoomMark';

export const RoomMark: typeof Web.RoomMark = ({ level }) => (level === 'full' ? <Text colour="danger">x</Text> : level === 'low' ? <Text colour="warn">!</Text> : null);
