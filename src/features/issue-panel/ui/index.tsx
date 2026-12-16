/**
 * Issue panel UI (UI Kit). M2: version line, sign-offs and risk from the stored record.
 * The full panel (tabs, timeline from real data) comes in M3. Text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { copy } from '../../../shared/copy';
import type { PanelResponse } from '../resolver';
import { buildTimeline } from '../timeline-model';
import { SAMPLE_CODE_DRIFT, SAMPLE_REQUIREMENT_DRIFT } from '../timeline-sample';
import { Timeline } from './Timeline';

// T-0108 spike: sample timelines until the panel draws real records (M3).
const storyChanged = buildTimeline(SAMPLE_REQUIREMENT_DRIFT);
const codeChanged = buildTimeline(SAMPLE_CODE_DRIFT);

const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

const Status = ({ res }: { res: PanelResponse }) => {
  if (!res.ok)
    return (
      <SectionMessage appearance="warning">
        <Text>{copy.panel.unavailable}</Text>
      </SectionMessage>
    );
  const s = res.status;
  return (
    <Stack space="space.100">
      <Text>{copy.panel.versionLine(s.version, when(s.firstSeenAt), s.savesMerged)}</Text>
      {s.staleRoles.length ? (
        <SectionMessage appearance="error" title={copy.panel.staleHeading(s.staleRoles.join(', '))}>
          <Text>{copy.panel.riskLine(s.score, s.band)}</Text>
          {s.rules.map((r) => (
            <Text key={r.id}>{copy.panel.ruleLine(r.reason, r.points)}</Text>
          ))}
        </SectionMessage>
      ) : (
        <Text>{s.signOffs.length ? copy.panel.allCurrent : copy.panel.noSignOffs}</Text>
      )}
      {s.signOffs.map((o, i) => (
        <Text key={i}>{copy.panel.signOffLine(o.role, o.version, o.state)}</Text>
      ))}
    </Stack>
  );
};

const App = () => {
  const [res, setRes] = useState<PanelResponse | null>(null);

  useEffect(() => {
    void invoke<PanelResponse>('getPanel').then((r) =>
      // invoke returns the plain body unless response metadata was requested
      setRes('body' in r ? (r.body as PanelResponse) : r),
    );
  }, []);

  return (
    <Stack space="space.100">
      <Lozenge appearance="new">{copy.appName}</Lozenge>
      {res ? <Status res={res} /> : <Text>{copy.panel.loading}</Text>}
      <Heading size="small">{copy.timeline.previewHeading}</Heading>
      <Text>{copy.timeline.previewStoryChanged}</Text>
      <Timeline model={storyChanged} />
      <Text>{copy.timeline.previewCodeChanged}</Text>
      <Timeline model={codeChanged} />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
