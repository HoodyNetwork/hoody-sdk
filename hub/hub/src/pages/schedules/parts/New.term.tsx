// The New schedule window in the terminal: the same box, chips and steps (NewParts.tsx), one below the other. The first run stands in
// bold, since a terminal has one size of letters.
import { Drawer, Form, Heading, Row, RowNote, Stack, TextButton } from '@kit';
import { Box, Text } from '@term/prim';
import { AiField } from './NewAi';
import { Examples, KindChip, More, type RoadStep, What, WhenChip, roadAfter, roadOf, useNewWindow } from './NewParts';
import type * as Web from './New';

function Road({ title, steps }: { title: string; steps: RoadStep[] }) {
  return (
    <Stack gap={1}>
      <Heading>{title}</Heading>
      {steps.map((x) => (
        <Box key={x.id} dir="column">
          <Text bold={!!x.lit}>{x.title}{x.big ? `  ${x.big}` : ''}</Text>
          {x.text !== '' && <RowNote>{x.text}</RowNote>}
        </Box>
      ))}
    </Stack>
  );
}

export const New: typeof Web.New = (p) => {
  const w = useNewWindow(p);
  const { f, locked, made } = w;
  const { t } = f;
  return (
    <Drawer sign="schedule" overlayId="schedules-new" resizeKey="schedules-new"
      isOpen
      onOpenChange={(o) => !o && p.onClose()}
      title={w.title}
      subtitle={w.subtitle}
      size="lg"
      dirty={w.dirty}
      {...(p.busy || p.checking || made ? {} : { guardParams: ['edit'] })}
      busy={p.busy}
      footer={w.footer}
    >
      {made ? (
        <Stack gap={2}>
          <Text bold>{made.what}</Text>
          <Text>{made.when}</Text>
          {made.left && <RowNote>{made.left}</RowNote>}
          <Road title={t(made.kind === 'ai' ? 'nw.say' : 'nw.saved.say')} steps={roadAfter(f, made)} />
        </Stack>
      ) : (
        <Stack gap={2}>
          {w.bands}
          <Form onSubmit={() => undefined} busy={locked} lockFields={false}>
            <What f={f} rows={3} locked={locked} />
            <Row gap={2} wrap>
              <KindChip f={f} locked={locked} />
              {f.kind !== 'script' && <WhenChip f={f} locked={locked} />}
              {f.kind === 'ai' && <AiField f={f} locked={locked} />}
            </Row>
          </Form>
          {f.note && <RowNote>{f.note}</RowNote>}
          {f.confirm && <Row><TextButton onPress={f.confirm} isDisabled={locked}>{t('nw.when.right')}</TextButton></Row>}
          <Examples f={f} locked={locked} />
          <More f={f} locked={locked} />
          <Road title={t('nw.say')} steps={roadOf(f)} />
        </Stack>
      )}
      {w.confirm}
    </Drawer>
  );
};
