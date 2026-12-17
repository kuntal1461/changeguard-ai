/**
 * Issue panel UI (UI Kit). The two-lane timeline, the headline (T-0802), the sign-off button
 * (T-0503), the six tabs (T-0804) and the editor/committer nudge (T-0805). Everything shown
 * comes from view-model.ts; text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Inline,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Select,
  TextArea,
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
import { collapse } from '../collapse';
import type { ActionResponse, PanelResponse } from '../resolver';
import type {
  Headline as HeadlineModel,
  Nudge as NudgeModel,
  PanelTabs,
  PanelView,
  SignOffControl,
} from '../view-model';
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

/** A list that shows 5 items, then "Show N more" (T-0804). */
function More<T>({
  items,
  render,
}: {
  items: readonly T[];
  render: (item: T, i: number) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { shown, more } = collapse(items, open);
  return (
    <Stack space="space.050">
      {shown.map(render)}
      {more ? (
        <Inline>
          <Button appearance="subtle" onClick={() => setOpen(true)}>
            {copy.tabs.showMore(more)}
          </Button>
        </Inline>
      ) : open && items.length > 5 ? (
        <Inline>
          <Button appearance="subtle" onClick={() => setOpen(false)}>
            {copy.tabs.showLess}
          </Button>
        </Inline>
      ) : null}
    </Stack>
  );
}

type Option = { label: string; value: string };

const WhatChanged = ({ tab }: { tab: PanelTabs['whatChanged'] }) => {
  const [from, setFrom] = useState(tab.from);
  const [to, setTo] = useState(tab.to);
  if (tab.empty || from === null || to === null)
    return <Empty text={tab.empty ?? copy.tabs.noChanges} />;
  const options: Option[] = tab.versions.map((v) => ({ label: v.label, value: String(v.v) }));
  const pick = (v: number) => options.find((o) => o.value === String(v));
  const comparison = tab.comparisons[`${from}-${to}`];
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="end">
        <Stack space="space.025">
          <Label labelFor="cg-from">{copy.tabs.compareFrom}</Label>
          <Select
            inputId="cg-from"
            options={options}
            value={pick(from)}
            onChange={(o: Option) => setFrom(Number(o.value))}
          />
        </Stack>
        <Stack space="space.025">
          <Label labelFor="cg-to">{copy.tabs.compareTo}</Label>
          <Select
            inputId="cg-to"
            options={options}
            value={pick(to)}
            onChange={(o: Option) => setTo(Number(o.value))}
          />
        </Stack>
      </Inline>
      {!comparison ? (
        <Empty text={copy.tabs.pickTwoVersions} />
      ) : (
        <Stack space="space.100">
          <Text weight="bold">{comparison.title}</Text>
          {comparison.empty ? <Empty text={comparison.empty} /> : null}
          <More
            items={comparison.changes}
            render={(c, i) => (
              <Stack key={i} space="space.025">
                <Text weight="bold">{c.field}</Text>
                <Text>{`${copy.tabs.before}: ${c.before}`}</Text>
                <Text>{`${copy.tabs.after}: ${c.after}`}</Text>
                {c.removed.length || c.added.length ? (
                  <Inline space="space.050" shouldWrap>
                    {c.removed.map((w, j) => (
                      <Lozenge key={`r${j}`} appearance="removed">{`− ${w}`}</Lozenge>
                    ))}
                    {c.added.map((w, j) => (
                      <Lozenge key={`a${j}`} appearance="success">{`+ ${w}`}</Lozenge>
                    ))}
                  </Inline>
                ) : null}
                {c.numbers ? <Text weight="bold">{c.numbers}</Text> : null}
              </Stack>
            )}
          />
        </Stack>
      )}
    </Stack>
  );
};

const looksLikeAccount = (id: string) => /^[0-9a-f]{24}$|^\d+:[0-9a-f-]{36}$/i.test(id);

const CodeTabView = ({ code }: { code: PanelTabs['code'] }) =>
  !code.prs.length && !code.events.length ? (
    <Empty text={copy.tabs.noCode} />
  ) : (
    <Stack space="space.150">
      {code.prs.length ? (
        <Stack space="space.050">
          <Text weight="bold">{copy.tabs.linkedPrs}</Text>
          <More
            items={code.prs}
            render={(p, i) => (
              <Stack key={i} space="space.025">
                <Text>{p.line}</Text>
                {p.files.length ? <Text>{p.files.join(', ')}</Text> : null}
              </Stack>
            )}
          />
        </Stack>
      ) : null}
      {code.events.length ? (
        <Stack space="space.050">
          <Text weight="bold">{copy.tabs.activity}</Text>
          <More
            items={code.events}
            render={(c, i) => (
              <Stack key={i} space="space.025">
                <Inline space="space.050" alignBlock="center" shouldWrap>
                  <Lozenge appearance={c.minor ? 'default' : 'inprogress'}>{c.sha}</Lozenge>
                  <Text>{`${c.label} · ${when(c.at)}`}</Text>
                  {c.author ? (
                    looksLikeAccount(c.author) ? (
                      <User accountId={c.author} />
                    ) : (
                      <Text>{copy.tabs.by(c.author)}</Text>
                    )
                  ) : null}
                  <Lozenge>{c.minor ? copy.tabs.minor : copy.tabs.material}</Lozenge>
                  {c.highRisk ? <Lozenge appearance="removed">{copy.tabs.highRisk}</Lozenge> : null}
                </Inline>
                {c.files.length ? (
                  <Text>{c.files.join(', ')}</Text>
                ) : c.filesUnknown ? (
                  <Text>{copy.tabs.filesUnknown}</Text>
                ) : null}
              </Stack>
            )}
          />
        </Stack>
      ) : null}
    </Stack>
  );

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
      <WhatChanged tab={tabs.whatChanged} />
    </TabPanel>
    <TabPanel>
      <CodeTabView code={tabs.code} />
    </TabPanel>
    <TabPanel>
      {tabs.impact.length ? (
        <Stack space="space.150">
          {tabs.impact.map((g) => (
            <Stack key={g.kind} space="space.050">
              <Text weight="bold">{g.label}</Text>
              <More
                items={g.items}
                render={(x, i) => <Text key={i}>{copy.tabs.impactLine(x.action, x.name)}</Text>}
              />
            </Stack>
          ))}
        </Stack>
      ) : (
        <Empty text={copy.tabs.noImpact} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.echoes.length ? (
        <More
          items={tabs.echoes}
          render={(e, i) => (
            <Stack key={i} space="space.025">
              <Text>{copy.tabs.echoLine(e.name, e.value)}</Text>
              {e.line ? <Text>{`“${e.line}”`}</Text> : null}
            </Stack>
          )}
        />
      ) : (
        <Empty text={copy.tabs.noEchoes} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.risk.rules.length ? (
        <Stack space="space.050">
          <Text weight="bold">{copy.panel.riskLine(tabs.risk.score, tabs.risk.band)}</Text>
          <More
            items={tabs.risk.rules}
            render={(r) => <Text key={r.id}>{copy.panel.ruleLine(r.reason, r.points)}</Text>}
          />
        </Stack>
      ) : (
        <Empty text={copy.tabs.noRisk} />
      )}
    </TabPanel>
    <TabPanel>
      {tabs.history.length ? (
        <More
          items={tabs.history}
          render={(h, i) => <Text key={i}>{`${when(h.at)} · ${h.detail}`}</Text>}
        />
      ) : (
        <Empty text={copy.tabs.noHistory} />
      )}
    </TabPanel>
  </Tabs>
);

type Run = (fn: string, payload?: Record<string, unknown>) => Promise<boolean>;

const SignOff = ({ control, busy, run }: { control: SignOffControl; busy: boolean; run: Run }) => {
  const options: Option[] = control.roles.map((r) => ({ label: r.label, value: r.value }));
  const [role, setRole] = useState<string>(control.defaultRole);
  return (
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="end">
        <Stack space="space.025">
          <Label labelFor="cg-role">{copy.signOff.roleLabel}</Label>
          <Select
            inputId="cg-role"
            options={options}
            value={options.find((o) => o.value === role)}
            onChange={(o: Option) => setRole(o.value)}
          />
        </Stack>
        <Button
          appearance="primary"
          isDisabled={busy}
          onClick={() => void run('signOffVersion', { role })}
        >
          {control.label}
        </Button>
      </Inline>
      <Text size="small">{copy.signOff.hint}</Text>
    </Stack>
  );
};

const NudgeView = ({ nudge, busy, run }: { nudge: NudgeModel; busy: boolean; run: Run }) => {
  const [reason, setReason] = useState(nudge.reason ?? '');
  const [confirming, setConfirming] = useState(false);
  return (
    <SectionMessage appearance="information" title={nudge.text}>
      <Stack space="space.100">
        {nudge.kind === 'editor' && nudge.version !== undefined ? (
          <Stack space="space.050">
            <Label labelFor="cg-reason">{copy.nudge.reasonLabel}</Label>
            <TextArea
              id="cg-reason"
              value={reason}
              maxLength={300}
              minimumRows={1}
              placeholder={copy.nudge.reasonPlaceholder}
              onChange={(e) => setReason(String(e.target.value ?? ''))}
            />
            <Inline>
              <Button
                isDisabled={busy || !reason.trim() || reason.trim() === nudge.reason}
                onClick={() => void run('saveChangeReason', { version: nudge.version, reason })}
              >
                {copy.nudge.saveReason}
              </Button>
            </Inline>
          </Stack>
        ) : null}
        <Inline>
          <Button appearance="primary" isDisabled={busy} onClick={() => setConfirming(true)}>
            {nudge.action}
          </Button>
        </Inline>
      </Stack>
      <ModalTransition>
        {confirming ? (
          <Modal onClose={() => setConfirming(false)}>
            <ModalHeader>
              <ModalTitle>{copy.nudge.confirmTitle}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{copy.nudge.confirmBody(nudge.roles)}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setConfirming(false)}>
                {copy.nudge.cancel}
              </Button>
              <Button
                appearance="primary"
                isDisabled={busy}
                onClick={() => {
                  setConfirming(false);
                  void run('notifyApprovers');
                }}
              >
                {copy.nudge.confirm}
              </Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </SectionMessage>
  );
};

const Panel = ({ view, busy, run }: { view: PanelView; busy: boolean; run: Run }) => (
  <Stack space="space.150">
    <Text>{copy.panel.versionLine(view.version.v, when(view.version.at), view.version.saves)}</Text>
    {view.nudge ? <NudgeView nudge={view.nudge} busy={busy} run={run} /> : null}
    <Timeline model={view.timeline} summary={false} />
    <Headline h={view.headline} />
    {view.signOff ? <SignOff control={view.signOff} busy={busy} run={run} /> : null}
    {view.hidden ? <Text>{copy.headline.hiddenItems(view.hidden)}</Text> : null}
    <PanelTabsView tabs={view.tabs} />
  </Stack>
);

const unwrap = <T,>(r: T | { body: T }): T =>
  // invoke returns the plain body unless response metadata was requested
  r && typeof r === 'object' && 'body' in r ? (r as { body: T }).body : (r as T);

const App = () => {
  const [res, setRes] = useState<PanelResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{
    text: string;
    tone: 'success' | 'information' | 'error';
  } | null>(null);

  useEffect(() => {
    void invoke<PanelResponse>('getPanelState').then((r) => setRes(unwrap(r)));
  }, []);

  const run: Run = async (fn, payload) => {
    setBusy(true);
    setNote(null);
    try {
      const r = unwrap(await invoke<ActionResponse>(fn, payload));
      if (r.ok) {
        setRes({ ok: true, view: r.view });
        setNote({ text: r.message, tone: r.tone });
      } else setNote({ text: r.message, tone: 'error' });
      return r.ok;
    } catch {
      setNote({ text: copy.panel.unavailable, tone: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack space="space.100">
      <Lozenge appearance="new">{copy.appName}</Lozenge>
      {note ? (
        <SectionMessage appearance={note.tone}>
          <Text>{note.text}</Text>
        </SectionMessage>
      ) : null}
      {!res ? (
        <Text>{copy.panel.loading}</Text>
      ) : res.ok ? (
        <Panel view={res.view} busy={busy} run={run} />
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
