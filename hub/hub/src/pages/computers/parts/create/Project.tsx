import { Band, Button, Facts, MarkCell, Row, RowNote, useStrings } from '@kit';
import strings from '../../strings.en.json';
import { RealmDot } from '../Bits';

export function HostRealm({ name, color }: { name: string; color: string | undefined }) {
  const t = useStrings(strings);
  return (
    <div data-create-row="realm">
      <Facts layout="line" items={[{
        label: t('create.realm'),
        value: (
          <Row gap={2} wrap>
            <RealmDot color={color} />
            <MarkCell gutter={false} weight="strong">{name}</MarkCell>
            <RowNote>{t('create.fixedRealm')}</RowNote>
          </Row>
        ),
      }]} />
    </div>
  );
}

export function ProjectAction({ state, error, onRetry, open, inRealm, pinned, inList, onNew }: {
  /** The list above has "New project" at its foot: no button for it here. */
  inList?: boolean;
  state: 'unread' | 'loading' | 'ok' | 'none' | 'gone';
  error: unknown;
  onRetry: () => void;
  open: boolean;
  inRealm: boolean;
  pinned: boolean;
  onNew: () => void;
}) {
  const t = useStrings(strings);
  const offer = open ? null : (
    <Button size="sm" variant={state === 'none' ? 'secondary' : 'ghost'} icon="plus" onPress={onNew}>
      {t(inRealm ? 'create.newProject' : 'proj.new')}
    </Button>
  );
  if (state === 'none') {
    return offer ? (
      <Band tone="warn" size="table" actions={offer} /* noDetails: an empty list is a successful read */>
        {t(!inRealm ? 'create.emptyProjects' : pinned ? 'create.emptyPinned' : 'create.emptyRealm')}
      </Band>
    ) : null;
  }
  return (
    <>
      {state === 'unread' ? (
        <Band tone="warn" size="table" error={error} actions={<Button size="sm" variant="secondary" onPress={onRetry}>{t('gdel.retry')}</Button>}>
          {t('create.projectsFail')}
        </Band>
      ) : state === 'loading' ? (
        <Band size="table" /* noDetails: the project read is in progress */>{t('create.readingProjects')}</Band>
      ) : null}
      {offer && !inList ? <Row>{offer}</Row> : null}
    </>
  );
}
