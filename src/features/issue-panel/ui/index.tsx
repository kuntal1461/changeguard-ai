/**
 * Issue panel UI (UI Kit). M3: the two-lane timeline from the stored record, the headline
 * (T-0802) and minimal tabs (full tabs: T-0804). Everything shown comes from view-model.ts;
 * text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  User,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { copy } from '../../../shared/copy';
import type { PanelResponse } from '../resolver';
import type { Headline as HeadlineModel, PanelTabs, PanelView } from '../view-model';
import { Timeline } from './Timeline';

const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

const APPEARANCE = { green: 'success', amber: 'warning', red: 'error' } as const;

const Headline = ({ h }: { h: HeadlineModel }) => {
  if (h.tone === 'grey')
    return (
      <Stack space="space.050">
        <Inline>
          <Lozenge>{h.title}</Lozenge>
        </Inline>
        {h.lines.map((l, i) => (
          <Text key={i}>{l}</Text>
        ))}
      </Stack>
    );
  return (
    <SectionMessage appearance={APPEARANCE[h.tone]} title={h.title}>
      {h.lines.map((l, i) => (
        <Inline key={i} space="space.050" alignBlock="center">
          <Text>{l}</Text>
          {h.people?.[i] ? <User accountId={h.people[i]} /> : null}
        </Inline>
      ))}
      {h.risk ? <Text>{h.risk}</Text> : null}
    </SectionMessage>
  );
};

const Empty = ({ text }: { text: string }) => <Text>{text}</Text>;

const PanelTabsView = ({ tabs }: { tabs: PanelTabs }) => (
  <Tabs id="changeguard-tabs">
    <TabList>
      <Tab>{copy.tabs.whatChanged}</Tab>
      <Tab>{copy.tabs.code}</Tab>
      <Tab>{copy.tabs.impact}</Tab>
      <Tab>{copy.tabs.echoes}</Tab>
      <Tab>{copy.tabs.risk}</Tab>
      <Tab>{copy.tabs.history}</Tab>
    </TabList>
    <TabPanel>
      {tabs.whatChanged?.changes.length ? (
        <Stack space="space.100">
          <Text>{tabs.whatChanged.title}</Text>
          {tabs.whatChanged.changes.map((c, i) => (
            <Stack key={i} space="space.025">
              <Text weight="bold">{c.field}</Text>
              <Text>{`${copy.tabs.before}: ${c.before}`}</Text>
              <Text>{`${copy.tabs.after}: ${c.after}`}</Text>
            </Stack>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noChanges} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.code.length ? (
        <Stack space="space.100">
          {tabs.code.map((c, i) => (
            <Stack key={i} space="space.025">
              <Inline space="space.050" alignBlock="center">
                <Lozenge appearance={c.minor ? 'default' : 'inprogress'}>{c.sha}</Lozenge>
                <Text>{`${c.label} · ${when(c.at)}`}</Text>
                {c.minor ? <Lozenge>{copy.tabs.minor}</Lozenge> : null}
                {c.highRisk ? <Lozenge appearance="removed">{copy.tabs.highRisk}</Lozenge> : null}
              </Inline>
              {c.files.length ? <Text>{c.files.join(', ')}</Text> : null}
            </Stack>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noCode} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.impact.length ? (
        <Stack space="space.050">
          {tabs.impact.map((x, i) => (
            <Text key={i}>{copy.tabs.impactLine(x.action, x.name)}</Text>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noImpact} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.echoes.length ? (
        <Stack space="space.050">
          {tabs.echoes.map((e, i) => (
            <Stack key={i} space="space.025">
              <Text>{copy.tabs.echoLine(e.name, e.value)}</Text>
              {e.line ? <Text>{`“${e.line}”`}</Text> : null}
            </Stack>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noEchoes} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.risk.rules.length ? (
        <Stack space="space.050">
          <Text weight="bold">{copy.panel.riskLine(tabs.risk.score, tabs.risk.band)}</Text>
          {tabs.risk.rules.map((r) => (
            <Text key={r.id}>{copy.panel.ruleLine(r.reason, r.points)}</Text>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noRisk} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.history.length ? (
        <Stack space="space.050">
          {tabs.history.map((h, i) => (
            <Text key={i}>{`${when(h.at)} · ${h.detail}`}</Text>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noHistory} />
      )}
    </TabPanel>
  </Tabs>
);

const Panel = ({ view }: { view: PanelView }) => (
  <Stack space="space.150">
    <Text>{copy.panel.versionLine(view.version.v, when(view.version.at), view.version.saves)}</Text>
    <Timeline model={view.timeline} summary={false} />
    <Headline h={view.headline} />
    {view.hidden ? <Text>{copy.headline.hiddenItems(view.hidden)}</Text> : null}
    <PanelTabsView tabs={view.tabs} />
  </Stack>
);

const App = () => {
  const [res, setRes] = useState<PanelResponse | null>(null);

  useEffect(() => {
    void invoke<PanelResponse>('getPanelState').then((r) =>
      // invoke returns the plain body unless response metadata was requested
      setRes('body' in r ? (r.body as PanelResponse) : r),
    );
  }, []);

  return (
    <Stack space="space.100">
      <Lozenge appearance="new">{copy.appName}</Lozenge>
      {!res ? (
        <Text>{copy.panel.loading}</Text>
      ) : res.ok ? (
        <Panel view={res.view} />
      ) : (
        <SectionMessage appearance="warning">
          <Text>{copy.panel.unavailable}</Text>
        </SectionMessage>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
