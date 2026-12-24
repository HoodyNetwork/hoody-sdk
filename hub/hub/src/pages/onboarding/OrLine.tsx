// A thin line with one word in its middle ("or"): what follows is another way, not a part of what stands above.
import { Row, RowNote } from '@kit';
import s from './arrival.module.css';

/** Draw the line, as wide as its column, around the word. */
export function OrLine({ children }: { children: string }) {
  return (
    <div className={s.or}>
      <Row gap={3}>
        <span className={s.rule} />
        <RowNote>{children}</RowNote>
        <span className={s.rule} />
      </Row>
    </div>
  );
}
