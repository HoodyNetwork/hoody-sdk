// A tool with its one color: a sign of the Hub, drawn as everywhere, whose bright mark has the tool's color instead of the yellow, or a
// maker's plain logo. Decorative: the name stands beside it.
import { cx } from '../controls/Button';
import { Icon } from '../icons';
import { PixelSign } from '../PixelSign';
import { toolMark, type ToolKey } from './toolSigns';
import s from './ToolSign.module.css';

export interface ToolSignProps {
  tool: ToolKey;
  /** In a list, where one picks a tool, and in a head. */
  size?: 'list' | 'pick' | 'head';
  className?: string | undefined;
}

const PX = { list: 24, pick: 32, head: 36 } as const;

export function ToolSign({ tool, size = 'pick', className }: ToolSignProps) {
  const mark = toolMark(tool);
  return (
    <span className={cx(s.tool, className)} aria-hidden="true" data-tool-sign={tool} data-size={size}>
      {'icon' in mark ? <Icon name={mark.icon} /> : <PixelSign name={mark.sign} size={PX[size]} />}
    </span>
  );
}
