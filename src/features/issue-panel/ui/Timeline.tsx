/**
 * Two-lane timeline (FR-17). T-0108 spike: built only from UI Kit primitives.
 * Colour is never the only signal (T-0807): every stale or amber cell has a word and an icon,
 * and colours are design tokens only, so the timeline follows Jira's light and dark themes.
 */
import React from 'react';
import {
  Box,
  Icon,
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
  Tooltip,
  xcss,
} from '@forge/react';
import { copy } from '../../../shared/copy';
import type { Column, TimelineModel } from '../timeline-model';

const laneLabel = xcss({ width: '84px', paddingBlock: 'space.050' });
const cell = xcss({
  width: '136px',
  minWidth: '136px',
  paddingBlock: 'space.050',
  paddingInline: 'space.050',
  borderRadius: 'border.radius',
});
const staleCell = xcss({
  width: '136px',
  minWidth: '136px',
  paddingBlock: 'space.050',
  paddingInline: 'space.050',
  borderRadius: 'border.radius',
  backgroundColor: 'color.background.danger',
});

type Lane = 'version' | 'signoff' | 'code';

/** Each cell: a word for its state and, when it needs attention, an icon. Colour is extra. */
function CellContent({ col }: { col: Column }) {
  const t = copy.timeline;
  if (col.kind === 'version') {
    return col.stale ? (
      <Inline space="space.025" alignBlock="center">
        <Icon
          glyph="status-error"
          label={t.changedAfterSignOff}
          color="color.icon.danger"
          size="small"
        />
        <Lozenge appearance="removed">{`${col.label} · ${t.changedMarker}`}</Lozenge>
      </Inline>
    ) : (
      <Lozenge>{col.label}</Lozenge>
    );
  }
  if (col.kind === 'signoff') {
    if (col.stale)
      return (
        <Inline space="space.025" alignBlock="center">
          <Icon glyph="status-error" label={t.staleMarker} color="color.icon.danger" size="small" />
          <Lozenge appearance="removed">{`${col.label} · ${t.staleMarker}`}</Lozenge>
        </Inline>
      );
    if (col.check)
      return (
        <Inline space="space.025" alignBlock="center">
          <Icon
            glyph="status-warning"
            label={t.checkMarker}
            color="color.icon.warning"
            size="small"
          />
          <Lozenge appearance="moved">{`${col.label} · ${t.checkMarker}`}</Lozenge>
        </Inline>
      );
    return (
      <Inline space="space.025" alignBlock="center">
        <Icon
          glyph="status-success"
          label={t.currentMarker}
          color="color.icon.success"
          size="small"
        />
        <Lozenge appearance="success">{`${col.label} · ${t.currentMarker}`}</Lozenge>
      </Inline>
    );
  }
  if (col.stale)
    return (
      <Inline space="space.025" alignBlock="center">
        <Icon
          glyph="status-error"
          label={t.changedAfterSignOff}
          color="color.icon.danger"
          size="small"
        />
        <Lozenge appearance="removed">{`${col.label} · ${t.changedMarker}`}</Lozenge>
      </Inline>
    );
  return (
    <Lozenge appearance={col.material ? 'inprogress' : 'default'}>
      {col.material ? col.label : `${col.label} · ${t.minorChange}`}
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
