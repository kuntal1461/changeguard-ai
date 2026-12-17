/**
 * Two-lane timeline (FR-17). T-0108 spike: built only from UI Kit primitives.
 * Colour is never the only signal: stale cells also say "stale" / "changed after sign-off".
 */
import React from 'react';
import { Box, Inline, Lozenge, SectionMessage, Stack, Text, Tooltip, xcss } from '@forge/react';
import { copy } from '../../../shared/copy';
import type { Column, TimelineModel } from '../timeline-model';

const laneLabel = xcss({ width: '84px', paddingBlock: 'space.050' });
const cell = xcss({
  width: '96px',
  minWidth: '96px',
  paddingBlock: 'space.050',
  paddingInline: 'space.050',
  borderRadius: 'border.radius',
});
const staleCell = xcss({
  width: '96px',
  minWidth: '96px',
  paddingBlock: 'space.050',
  paddingInline: 'space.050',
  borderRadius: 'border.radius',
  backgroundColor: 'color.background.danger',
});

type Lane = 'version' | 'signoff' | 'code';

function CellContent({ col }: { col: Column }) {
  if (col.kind === 'version') {
    return <Lozenge appearance={col.stale ? 'removed' : 'default'}>{col.label}</Lozenge>;
  }
  if (col.kind === 'signoff') {
    return (
      <Lozenge appearance={col.stale ? 'removed' : 'success'}>
        {col.stale ? `${col.label} · ${copy.timeline.staleMarker}` : `${col.label} ✓`}
      </Lozenge>
    );
  }
  return (
    <Lozenge appearance={col.stale ? 'removed' : col.material ? 'inprogress' : 'default'}>
      {col.material ? col.label : `${col.label} · ${copy.timeline.minorChange}`}
    </Lozenge>
  );
}

function tooltipFor(col: Column): string {
  const when = col.at.replace('T', ' ').slice(0, 16);
  const detail = col.kind === 'version' ? '' : ` · ${col.detail}`;
  const stale = col.stale ? ` · ${copy.timeline.changedAfterSignOff}` : '';
  return `${col.label}${detail} · ${when}${stale}`;
}

function LaneRow({ name, lane, columns }: { name: string; lane: Lane; columns: Column[] }) {
  return (
    <Inline space="space.050" alignBlock="center" shouldWrap={false}>
      <Box xcss={laneLabel}>
        <Text>{name}</Text>
      </Box>
      {columns.map((col, i) =>
        col.kind === lane ? (
          <Tooltip key={i} content={tooltipFor(col)}>
            <Box xcss={col.stale ? staleCell : cell}>
              <CellContent col={col} />
            </Box>
          </Tooltip>
        ) : (
          <Box key={i} xcss={cell} />
        ),
      )}
    </Inline>
  );
}

/** `summary={false}` when the panel's headline already says what is stale. */
export function Timeline({ model, summary = true }: { model: TimelineModel; summary?: boolean }) {
  return (
    <Stack space="space.100">
      <Stack space="space.050">
        <LaneRow name={copy.timeline.storyLane} lane="version" columns={model.columns} />
        <LaneRow name={copy.timeline.signOffLane} lane="signoff" columns={model.columns} />
        <LaneRow name={copy.timeline.codeLane} lane="code" columns={model.columns} />
      </Stack>
      {!summary ? null : model.staleSummary ? (
        <SectionMessage appearance="error">
          <Text>{model.staleSummary}</Text>
        </SectionMessage>
      ) : (
        <SectionMessage appearance="success">
          <Text>{copy.timeline.allCurrent}</Text>
        </SectionMessage>
      )}
    </Stack>
  );
}
