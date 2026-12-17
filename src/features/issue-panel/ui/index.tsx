/**
 * Issue panel UI (UI Kit). The two-lane timeline, the headline (T-0802), the sign-off button
 * (T-0503), the six tabs (T-0804), the editor/committer nudge (T-0805), next steps (T-1001 to
 * T-1003), "Not relevant here" on each rule (T-0603) and ready-made filters (T-0904). Every action
 * that writes to Jira asks for confirmation first. Everything shown comes from view-model.ts;
 * text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  CodeBlock,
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
  FilterView,
  Headline as HeadlineModel,
  Nudge as NudgeModel,
  PanelActions,
  PanelTabs,
  PanelView,
  RuleFeedbackView,
  SignOffControl,
} from '../view-model';
import { DesignDocs } from './DesignDocs';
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

type Run = (fn: string, payload?: Record<string, unknown>) => Promise<boolean>;

/** A confirmation dialog: nothing is written until the user clicks `confirm`. */
const Confirm = ({
  title,
  body,
  confirm,
  busy,
  canConfirm = true,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  body: string;
  confirm: string;
  busy: boolean;
  canConfirm?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}) => (
  <Modal onClose={onClose}>
    <ModalHeader>
      <ModalTitle>{title}</ModalTitle>
    </ModalHeader>
    <ModalBody>
      <Stack space="space.100">
        <Text>{body}</Text>
        {children}
      </Stack>
    </ModalBody>
    <ModalFooter>
      <Button appearance="subtle" onClick={onClose}>
        {copy.actions.cancel}
      </Button>
      <Button appearance="primary" isDisabled={busy || !canConfirm} onClick={onConfirm}>
        {confirm}
      </Button>
    </ModalFooter>
  </Modal>
);

/** Risk tab: each fired rule with "Not relevant here" (T-0603), and undo for the viewer's own. */
const RiskTab = ({
  risk,
  feedback,
  busy,
  run,
}: {
  risk: PanelTabs['risk'];
  feedback: RuleFeedbackView;
  busy: boolean;
  run: Run;
}) => {
  const [asking, setAsking] = useState<string | null>(null);
  const can = new Set(feedback.rules);
  return (
    <Stack space="space.100">
      {risk.rules.length ? (
        <Stack space="space.050">
          <Text weight="bold">{copy.panel.riskLine(risk.score, risk.band)}</Text>
          <More
            items={risk.rules}
            render={(r) => (
              <Inline key={r.id} space="space.100" alignBlock="center" shouldWrap>
                <Text>{copy.panel.ruleLine(r.reason, r.points)}</Text>
                {can.has(r.id) ? (
                  <Button appearance="subtle" isDisabled={busy} onClick={() => setAsking(r.id)}>
                    {copy.ruleFeedback.button}
                  </Button>
                ) : null}
              </Inline>
            )}
          />
        </Stack>
      ) : (
        <Empty text={copy.tabs.noRisk} />
      )}
      {feedback.undo.length ? (
        <Inline space="space.100" shouldWrap>
          {feedback.undo.map((f) => (
            <Button
              key={f.id}
              appearance="subtle"
              isDisabled={busy}
              onClick={() => void run('undoRuleFeedback', { feedbackId: f.id })}
            >
              {f.label}
            </Button>
          ))}
        </Inline>
      ) : null}
      <ModalTransition>
        {asking ? (
          <Confirm
            title={copy.ruleFeedback.confirmTitle}
            body={copy.ruleFeedback.confirmBody(asking)}
            confirm={copy.ruleFeedback.confirm}
            busy={busy}
            onClose={() => setAsking(null)}
            onConfirm={() => {
              const rule = asking;
              setAsking(null);
              void run('markRuleNotRelevant', { rule });
            }}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

const PanelTabsView = ({
  tabs,
  feedback,
  busy,
  run,
}: {
  tabs: PanelTabs;
  feedback: RuleFeedbackView;
  busy: boolean;
  run: Run;
}) => (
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
      <RiskTab risk={tabs.risk} feedback={feedback} busy={busy} run={run} />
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

type Asking = 'retest' | 'reapproval' | 'dismiss' | null;

/** Next steps after a sign-off went stale (T-1001 to T-1003). */
const NextSteps = ({ actions, busy, run }: { actions: PanelActions; busy: boolean; run: Run }) => {
  const [asking, setAsking] = useState<Asking>(null);
  const [reason, setReason] = useState('');
  const close = () => setAsking(null);
  const go = (fn: string, payload?: Record<string, unknown>) => {
    setAsking(null);
    void run(fn, payload).then((ok) => {
      if (ok) setReason('');
    });
  };
  return (
    <Stack space="space.050">
      <Text weight="bold">{copy.actions.heading}</Text>
      <Inline space="space.100" shouldWrap>
        {actions.retest ? (
          <Button isDisabled={busy} onClick={() => setAsking('retest')}>
            {actions.retest.label}
          </Button>
        ) : null}
        {actions.reapproval ? (
          <Button isDisabled={busy} onClick={() => setAsking('reapproval')}>
            {copy.reapproval.button}
          </Button>
        ) : null}
        {actions.dismiss ? (
          <Button isDisabled={busy} onClick={() => setAsking('dismiss')}>
            {copy.decisions.dismissButton}
          </Button>
        ) : null}
        {actions.undoReapproval ? (
          <Button appearance="subtle" isDisabled={busy} onClick={() => void run('undoReapproval')}>
            {copy.decisions.undoReapprove}
          </Button>
        ) : null}
        {actions.undoDismissal ? (
          <Button appearance="subtle" isDisabled={busy} onClick={() => void run('undoNotMaterial')}>
            {copy.decisions.undoDismiss}
          </Button>
        ) : null}
      </Inline>
      <ModalTransition>
        {asking === 'retest' && actions.retest ? (
          <Confirm
            title={copy.remediation.confirmTitle}
            body={copy.remediation.confirmBody(actions.retest.tests)}
            confirm={copy.remediation.confirm}
            busy={busy}
            onClose={close}
            onConfirm={() => go('createRetestTasks')}
          />
        ) : null}
        {asking === 'reapproval' && actions.reapproval ? (
          <Confirm
            title={copy.nudge.confirmTitle}
            body={copy.nudge.confirmBody(actions.reapproval.roles)}
            confirm={copy.nudge.confirm}
            busy={busy}
            onClose={close}
            onConfirm={() => go('notifyApprovers')}
          />
        ) : null}
        {asking === 'dismiss' && actions.dismiss ? (
          <Confirm
            title={copy.decisions.dismissTitle}
            body={copy.decisions.dismissBody(actions.dismiss.roles)}
            confirm={copy.decisions.dismissConfirm}
            busy={busy}
            canConfirm={reason.trim().length > 0}
            onClose={close}
            onConfirm={() => go('markNotMaterial', { reason })}
          >
            <Label labelFor="cg-dismiss-reason">{copy.decisions.reasonLabel}</Label>
            <TextArea
              id="cg-dismiss-reason"
              value={reason}
              maxLength={300}
              minimumRows={2}
              placeholder={copy.decisions.reasonPlaceholder}
              onChange={(e) => setReason(String(e.target.value ?? ''))}
            />
          </Confirm>
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

/** Ready-made filters (T-0904): the JQL to paste, and "Save as filter" after confirming. */
const Filters = ({ filters, busy, run }: { filters: FilterView[]; busy: boolean; run: Run }) => {
  const [asking, setAsking] = useState<FilterView | null>(null);
  if (!filters.length) return null;
  return (
    <Stack space="space.100">
      <Text weight="bold">{copy.filters.heading}</Text>
      <Text size="small">{copy.filters.help}</Text>
      {filters.map((f) => (
        <Stack key={f.id} space="space.050">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Text>{f.label}</Text>
            <Button appearance="subtle" isDisabled={busy} onClick={() => setAsking(f)}>
              {copy.filters.save}
            </Button>
          </Inline>
          <CodeBlock text={f.jql} language="text" showLineNumbers={false} />
        </Stack>
      ))}
      <ModalTransition>
        {asking ? (
          <Confirm
            title={copy.filters.confirmTitle}
            body={copy.filters.confirmBody(asking.name)}
            confirm={copy.filters.confirm}
            busy={busy}
            onClose={() => setAsking(null)}
            onConfirm={() => {
              const id = asking.id;
              setAsking(null);
              void run('saveFilter', { filter: id });
            }}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

const Panel = ({ view, busy, run }: { view: PanelView; busy: boolean; run: Run }) => (
  <Stack space="space.150">
    <Text>{copy.panel.versionLine(view.version.v, when(view.version.at), view.version.saves)}</Text>
    {view.nudge ? <NudgeView nudge={view.nudge} busy={busy} run={run} /> : null}
    <Timeline model={view.timeline} summary={false} />
    <Headline h={view.headline} />
    {view.signOff ? <SignOff control={view.signOff} busy={busy} run={run} /> : null}
    {view.actions ? <NextSteps actions={view.actions} busy={busy} run={run} /> : null}
    {view.hidden ? <Text>{copy.headline.hiddenItems(view.hidden)}</Text> : null}
    <PanelTabsView tabs={view.tabs} feedback={view.ruleFeedback} busy={busy} run={run} />
    <Filters filters={view.filters} busy={busy} run={run} />
    <DesignDocs busy={busy} run={run} />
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
