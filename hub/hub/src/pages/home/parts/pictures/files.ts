// The pictures of these steps: the Hub's own illustrations (kit/illus), one file each for the light and the dark look. They stand on the
// ground of their place, never in a scene of their own.
import type { PictureName } from '../Picture';
import board from '../../../../kit/illus/board.svg?url&no-inline';
import computer from '../../../../kit/illus/computer.svg?url&no-inline';
import bot from '../../../../kit/illus/newbot.svg?url&no-inline';
import schedule from '../../../../kit/illus/schedule.svg?url&no-inline';
import script from '../../../../kit/illus/script.svg?url&no-inline';
import server from '../../../../kit/illus/server.svg?url&no-inline';
import ask from './ask.svg?url&no-inline';

export const FILES: Readonly<Record<PictureName, string>> = { ask, board, bot, computer, schedule, script, server };
