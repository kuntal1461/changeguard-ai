/**
 * Project page (UI Kit), in three tabs:
 * - Releases: readiness cards (T-1101), the stale table with filters (T-1102), per-issue history
 *   (T-1105) and the release gate override (T-1104).
 * - Code connection: repository health and setup steps (T-1301), link suggestions with
 *   confirm/reject (T-1302).
 * - Exports: the CSV audit export (T-1106), the release sign-off pack (T-1204) and the release
 *   notes draft (T-1205).
 * - Demo: "Use demo data" and "Simulate a push" (T-1602), project admins only.
 * Data comes from the resolver; text comes from shared/copy.ts only.
 *
 * UI Kit has no file download, so CSV and final notes are shown in a code block to copy.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  CodeBlock,
  DynamicTable,
  Heading,
  Inline,
  Label,
  Link,
  List,
  ListItem,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { Readiness, StaleRow } from '../../../operations/get-release-readiness';
import { copy } from '../../../shared/copy';
import type { AuditLine } from '../audit-model';
import type { SuggestedChange } from '../../../operations/get-code-connection';
import type {
  AuditResponse,
  ConnectionResponse,
  CsvResponse,
  DemoStatusResponse,
  LinkDecisionResponse,
  NotesResponse,
  OverrideResponse,
  ReadinessResponse,
  SimulatePushResponse,
  UseDemoResponse,
} from '../resolver';
import {
  cardView,
  filterOptions,
  filterRows,
  NO_FILTERS,
  shortTime,
  sortRows,
  type Filters,
  type Option,
} from '../view-model';

const p = copy.project;

async function call<T>(name: string, payload?: Record<string, unknown>, fallback?: T): Promise<T> {
  try {
    const r = await invoke<T>(name, payload);
    // invoke returns the plain body unless response metadata was requested
    return r && typeof r === 'object' && 'body' in r ? (r as { body: T }).body : r;
  } catch {
    return fallback as T;
  }
}

const BAND_APPEARANCE: Record<string, 'removed' | 'moved' | 'inprogress' | 'default'> = {
  Critical: 'removed',
  High: 'moved',
  Medium: 'inprogress',
  Low: 'default',
};

const Cards = ({ readiness }: { readiness: Readiness }) => (
  <Stack space="space.150">
    <Heading size="medium">{p.readinessHeading}</Heading>
    {readiness.cards.length === 0 ? <Text>{p.noVersions}</Text> : null}
    {readiness.cards.map((card) => {
      const v = cardView(card);
      return (
        <SectionMessage key={v.name} appearance={v.appearance} title={v.headline}>
          {v.lines.map((line, i) => (
            <Text key={i}>{line}</Text>
          ))}
        </SectionMessage>
      );
    })}
  </Stack>
);

const FilterSelect = ({
  label,
  id,
  options,
  value,
  onChange,
}: {
  label: string;
  id: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
}) => (
  <Stack space="space.050">
    <Label labelFor={id}>{label}</Label>
    <Select
      inputId={id}
      options={options}
      value={options.find((o) => o.value === value) ?? options[0]}
      onChange={(o: Option | null) => onChange(o?.value ?? '')}
    />
  </Stack>
);

const History = ({
  row,
  readiness,
  onClose,
  onOverridden,
}: {
  row: StaleRow;
  readiness: Readiness;
  onClose: () => void;
  onOverridden: () => void;
}) => {
  const [lines, setLines] = useState<AuditLine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void call<AuditResponse>('getAudit', { issueId: row.issueId }, { ok: false }).then((r) =>
      r.ok ? setLines(r.lines) : setFailed(true),
    );
  }, [row.issueId]);

  const canOverride = readiness.canOverride && row.blocksRelease && !row.overridden;
  const override = async () => {
    setSaving(true);
    const r = await call<OverrideResponse>(
      'overrideGate',
      { issueId: row.issueId, reason },
      { ok: false, reason: 'unavailable' },
    );
    setSaving(false);
    if (r.ok) {
      setMessage({ ok: true, text: copy.gate.overrideDone });
      onOverridden();
    } else {
      setMessage({
        ok: false,
        text: copy.gate.overrideErrors[r.reason] ?? copy.gate.overrideErrors.unavailable!,
      });
    }
  };

  return (
    <Modal onClose={onClose} width="large">
      <ModalHeader>
        <ModalTitle>{copy.audit.title(row.key)}</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.150">
          {failed ? <Text>{copy.audit.unavailable}</Text> : null}
          {!failed && !lines ? <Spinner label={copy.audit.loading} /> : null}
          {lines && lines.length === 0 ? <Text>{copy.audit.empty}</Text> : null}
          {(lines ?? []).map((l, i) => (
            <Inline key={i} space="space.100" alignBlock="start" shouldWrap>
              <Text>{shortTime(l.at)}</Text>
              <Lozenge>{l.label}</Lozenge>
              <Text>{l.text}</Text>
            </Inline>
          ))}
          {canOverride && !message?.ok ? (
            <Stack space="space.100">
              <Heading size="small">{copy.gate.overrideTitle}</Heading>
              <Text>{copy.gate.overrideBody(readiness.gate.targetStatus)}</Text>
              <Label labelFor="override-reason">{copy.gate.overrideReason}</Label>
              <TextArea
                id="override-reason"
                defaultValue=""
                onChange={(e) => setReason(String(e.target.value ?? ''))}
              />
              <Inline>
                <Button
                  appearance="warning"
                  isDisabled={!reason.trim() || saving}
                  onClick={() => void override()}
                >
                  {copy.gate.overrideConfirm}
                </Button>
              </Inline>
            </Stack>
          ) : null}
          {message ? (
            <SectionMessage appearance={message.ok ? 'success' : 'error'}>
              <Text>{message.text}</Text>
            </SectionMessage>
          ) : null}
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button onClick={onClose}>{copy.audit.close}</Button>
      </ModalFooter>
    </Modal>
  );
};

const StaleTable = ({ readiness, reload }: { readiness: Readiness; reload: () => void }) => {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [open, setOpen] = useState<StaleRow | null>(null);
  const options = filterOptions(readiness.rows, readiness.cards);
  const rows = sortRows(filterRows(readiness.rows, filters));
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const c = p.columns;

  return (
    <Stack space="space.150">
      <Heading size="medium">{p.tableHeading}</Heading>
      {readiness.truncated ? <Text>{p.truncated(readiness.rows.length)}</Text> : null}
      <Inline space="space.200" shouldWrap>
        <FilterSelect
          label={p.filters.version}
          id="f-version"
          options={options.version}
          value={filters.version}
          onChange={(version) => set({ version })}
        />
        <FilterSelect
          label={p.filters.band}
          id="f-band"
          options={options.band}
          value={filters.band}
          onChange={(band) => set({ band })}
        />
        <FilterSelect
          label={p.filters.role}
          id="f-role"
          options={options.role}
          value={filters.role}
          onChange={(role) => set({ role })}
        />
        <FilterSelect
          label={p.filters.drift}
          id="f-drift"
          options={options.drift}
          value={filters.drift}
          onChange={(drift) => set({ drift })}
        />
      </Inline>
      <DynamicTable
        caption={p.tableHeading}
        emptyView={
          readiness.rows.length ? (
            <Text>{p.noMatch}</Text>
          ) : (
            <Stack space="space.050">
              <Text>{p.noStale}</Text>
              <Text>{p.noStaleHint}</Text>
            </Stack>
          )
        }
        rowsPerPage={20}
        head={{
          cells: [
            { key: 'issue', content: c.issue },
            { key: 'roles', content: c.roles },
            { key: 'drift', content: c.drift },
            { key: 'risk', content: c.risk },
            { key: 'last', content: c.lastChange },
            { key: 'reason', content: c.reason },
            { key: 'assignee', content: c.assignee },
            { key: 'actions', content: c.actions },
          ],
        }}
        rows={rows.map((r) => ({
          key: r.issueId,
          cells: [
            {
              key: 'issue',
              content: (
                <Stack space="space.050">
                  <Link href={`/browse/${r.key}`}>{r.key}</Link>
                  <Text>{r.summary}</Text>
                </Stack>
              ),
            },
            { key: 'roles', content: r.roles.join(', ') },
            { key: 'drift', content: r.drift.map((d) => p.drift[d] ?? d).join(', ') },
            {
              key: 'risk',
              content: (
                <Stack space="space.050">
                  <Lozenge appearance={BAND_APPEARANCE[r.band] ?? 'default'}>
                    {p.risk(r.score, r.band)}
                  </Lozenge>
                  {readiness.gate.enabled && r.blocksRelease ? (
                    <Text>{r.overridden ? p.overridden : p.blocksRelease}</Text>
                  ) : null}
                </Stack>
              ),
            },
            { key: 'last', content: shortTime(r.lastChangeAt) },
            { key: 'reason', content: r.reason ?? p.noReason },
            { key: 'assignee', content: r.assignee ?? p.unassigned },
            {
              key: 'actions',
              content: (
                <Inline space="space.050" shouldWrap>
                  <Button onClick={() => setOpen(r)}>{p.historyButton}</Button>
                  {readiness.canOverride && r.blocksRelease && !r.overridden ? (
                    <Button appearance="warning" onClick={() => setOpen(r)}>
                      {copy.gate.overrideButton}
                    </Button>
                  ) : null}
                </Inline>
              ),
            },
          ],
        }))}
      />
      <ModalTransition>
        {open ? (
          <History
            row={open}
            readiness={readiness}
            onClose={() => setOpen(null)}
            onOverridden={reload}
          />
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

const Export = ({ readiness }: { readiness: Readiness }) => {
  const versions: Option[] = readiness.cards.map((c) => ({ label: c.name, value: c.name }));
  const [version, setVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CsvResponse | null>(null);
  const t = copy.csv;

  const build = async () => {
    if (!version) {
      setResult({ ok: false, reason: 'missing-version' });
      return;
    }
    setBusy(true);
    setResult(await call<CsvResponse>('exportCsv', { version }, { ok: false }));
    setBusy(false);
  };

  return (
    <Stack space="space.150">
      <Heading size="medium">{t.heading}</Heading>
      <Text>{t.help}</Text>
      <Inline space="space.100" alignBlock="end">
        <Stack space="space.050">
          <Label labelFor="csv-version">{t.version}</Label>
          <Select
            inputId="csv-version"
            options={versions}
            value={versions.find((o) => o.value === version) ?? null}
            isClearable
            isDisabled={busy}
            onChange={(o: Option | null) => {
              setVersion(o?.value ?? '');
              setResult(null);
            }}
          />
        </Stack>
        <Button isDisabled={busy} onClick={() => void build()}>
          {t.build}
        </Button>
      </Inline>
      {busy ? <Spinner /> : null}
      {result && !result.ok ? (
        <SectionMessage appearance="error">
          <Text>{result.reason === 'missing-version' ? t.pickVersion : t.failed}</Text>
        </SectionMessage>
      ) : null}
      {result && result.ok ? (
        <Stack space="space.100">
          <Text>{t.ready(result.rows, result.version)}</Text>
          {result.truncated ? <Text>{t.truncated(result.limit)}</Text> : null}
          <CodeBlock text={result.text} language="text" showLineNumbers={false} />
        </Stack>
      ) : null}
    </Stack>
  );
};

const versionOptions = (readiness: Readiness): Option[] =>
  readiness.cards.map((c) => ({ label: c.name, value: c.name }));

const VersionPicker = ({
  id,
  readiness,
  value,
  onChange,
}: {
  id: string;
  readiness: Readiness;
  value: string;
  onChange: (v: string) => void;
}) => {
  const versions = versionOptions(readiness);
  return (
    <Stack space="space.050">
      <Label labelFor={id}>{copy.csv.version}</Label>
      <Select
        inputId={id}
        options={versions}
        value={versions.find((o) => o.value === value) ?? null}
        onChange={(o: Option | null) => onChange(o?.value ?? '')}
      />
    </Stack>
  );
};

/** Release sign-off pack (T-1204): CSV only (no Confluence scopes). */
const SignOffPack = ({ readiness }: { readiness: Readiness }) => {
  const [version, setVersion] = useState<string>(readiness.cards[0]?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CsvResponse | null>(null);
  const t = copy.releasePack;
  const build = async () => {
    setBusy(true);
    setResult(await call<CsvResponse>('exportSignOffPack', { version }, { ok: false }));
    setBusy(false);
  };
  return (
    <Stack space="space.150">
      <Heading size="medium">{t.heading}</Heading>
      <Text>{t.help}</Text>
      <Inline space="space.100" alignBlock="end">
        <VersionPicker
          id="pack-version"
          readiness={readiness}
          value={version}
          onChange={setVersion}
        />
        <Button isDisabled={!version || busy} onClick={() => void build()}>
          {t.build}
        </Button>
      </Inline>
      {busy ? <Spinner /> : null}
      {result && !result.ok ? (
        <SectionMessage appearance="error">
          <Text>{t.failed}</Text>
        </SectionMessage>
      ) : null}
      {result && result.ok ? (
        <Stack space="space.100">
          <Text>{t.ready(result.rows, result.version)}</Text>
          {result.truncated ? <Text>{copy.csv.truncated(result.limit)}</Text> : null}
          <CodeBlock text={result.text} language="text" showLineNumbers={false} />
        </Stack>
      ) : null}
    </Stack>
  );
};

/** Release notes draft (T-1205): edit in a text area, then copy the final text. Writes nothing. */
const ReleaseNotes = ({ readiness }: { readiness: Readiness }) => {
  const [version, setVersion] = useState<string>(readiness.cards[0]?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // The built text, fixed per build: the box starts from it; edits go only to `draft`.
  const [start, setStart] = useState('');
  // Uncontrolled text box: a controlled one drops keys in UI Kit; the key remounts it per build.
  const [built, setBuilt] = useState(0);
  const [final, setFinal] = useState<string | null>(null);
  const t = copy.releaseNotes;
  const build = async () => {
    setBusy(true);
    setFinal(null);
    const r = await call<NotesResponse>('draftReleaseNotes', { version }, { ok: false });
    setBusy(false);
    setFailed(!r.ok);
    setDraft(r.ok ? r.text : null);
    setStart(r.ok ? r.text : '');
    setBuilt((n) => n + 1);
  };
  return (
    <Stack space="space.150">
      <Heading size="medium">{t.heading}</Heading>
      <Text>{t.help}</Text>
      <Inline space="space.100" alignBlock="end">
        <VersionPicker
          id="notes-version"
          readiness={readiness}
          value={version}
          onChange={setVersion}
        />
        <Button isDisabled={!version || busy} onClick={() => void build()}>
          {t.build}
        </Button>
      </Inline>
      {busy ? <Spinner /> : null}
      {failed ? (
        <SectionMessage appearance="error">
          <Text>{t.failed}</Text>
        </SectionMessage>
      ) : null}
      {draft !== null ? (
        <Stack space="space.100">
          <Label labelFor="notes-draft">{t.editLabel}</Label>
          <TextArea
            key={`notes-draft-${built}`}
            id="notes-draft"
            defaultValue={start}
            minimumRows={12}
            onChange={(e) => {
              setDraft(String(e.target.value ?? ''));
              setFinal(null);
            }}
          />
          <Inline>
            <Button appearance="primary" isDisabled={!draft.trim()} onClick={() => setFinal(draft)}>
              {t.publish}
            </Button>
          </Inline>
        </Stack>
      ) : null}
      {final !== null ? (
        <Stack space="space.100">
          <Text>{t.published}</Text>
          <CodeBlock text={final} language="text" showLineNumbers={false} />
        </Stack>
      ) : null}
    </Stack>
  );
};

const c = copy.connection;

const SetupSteps = ({ setup }: { setup: { isAdmin: boolean; url?: string } }) => (
  <Stack space="space.100">
    <Heading size="small">{c.setupHeading}</Heading>
    {!setup.isAdmin ? <Text>{c.setupAdminOnly}</Text> : null}
    {setup.isAdmin && setup.url ? (
      <Stack space="space.050">
        <Text>{c.setupUrlLabel}</Text>
        <CodeBlock text={c.setupUrl(setup.url)} language="text" showLineNumbers={false} />
        <Text>{c.tokenWhere}</Text>
      </Stack>
    ) : null}
    {setup.isAdmin && !setup.url ? <Text>{c.setupUrlMissing}</Text> : null}
    <List type="ordered">
      {c.bitbucketSteps.map((step, i) => (
        <ListItem key={i}>{step}</ListItem>
      ))}
    </List>
    <List type="ordered">
      {c.githubSteps.map((step, i) => (
        <ListItem key={i}>{step}</ListItem>
      ))}
    </List>
  </Stack>
);

const CONFIDENCE_APPEARANCE: Record<string, 'success' | 'inprogress' | 'default'> = {
  high: 'success',
  medium: 'inprogress',
  low: 'default',
};

const changeLabel = (ch: SuggestedChange) =>
  c.change(ch.prId !== undefined ? 'pr' : 'commit', ch.sha.slice(0, 7), ch.title, ch.prId);

const Suggestions = ({ view, reload }: { view: ConnectionView; reload: () => void }) => {
  const [asking, setAsking] = useState<{ change: SuggestedChange; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const decide = async (name: 'confirmLink' | 'rejectLink', ch: SuggestedChange, key: string) => {
    setBusy(true);
    const r = await call<LinkDecisionResponse>(
      name,
      {
        repo: ch.repo,
        sha: ch.sha,
        issueKey: key,
        ...(ch.prId !== undefined ? { prId: ch.prId } : {}),
      },
      { ok: false, reason: 'unavailable' },
    );
    setBusy(false);
    setAsking(null);
    setMessage(
      r.ok
        ? {
            ok: true,
            text: name === 'confirmLink' ? c.confirmed(r.issueKey) : c.rejected(r.issueKey),
          }
        : { ok: false, text: c.errors[r.reason] ?? c.errors.unavailable! },
    );
    if (r.ok) reload();
  };

  return (
    <Stack space="space.150">
      <Heading size="small">{c.suggestionsHeading}</Heading>
      <Text>{c.suggestionsHelp}</Text>
      {message ? (
        <SectionMessage appearance={message.ok ? 'success' : 'error'}>
          <Text>{message.text}</Text>
        </SectionMessage>
      ) : null}
      {view.suggestions.length === 0 ? <Text>{c.noSuggestions}</Text> : null}
      {view.suggestions.map((ch) => (
        <Stack key={`${ch.repo}:${ch.sha}`} space="space.100">
          <Inline space="space.100" shouldWrap alignBlock="center">
            <Text>{changeLabel(ch)}</Text>
            <Text>{c.onBranch(ch.branch, ch.repo)}</Text>
            {ch.url ? (
              <Link href={ch.url} openNewTab>
                {c.openOnHost}
              </Link>
            ) : null}
          </Inline>
          {ch.suggestions.map((s) => (
            <Inline key={s.key} space="space.100" shouldWrap alignBlock="center">
              <Lozenge appearance={CONFIDENCE_APPEARANCE[s.confidence] ?? 'default'}>
                {c.confidence[s.confidence] ?? s.confidence}
              </Lozenge>
              <Link href={`/browse/${s.key}`}>{s.key}</Link>
              <Text>{s.summary}</Text>
              <Text>{c.why(s.signals.map((x) => c.signals[x] ?? x))}</Text>
              <Button isDisabled={busy} onClick={() => setAsking({ change: ch, key: s.key })}>
                {c.confirm}
              </Button>
              <Button
                appearance="subtle"
                isDisabled={busy}
                onClick={() => void decide('rejectLink', ch, s.key)}
              >
                {c.reject}
              </Button>
            </Inline>
          ))}
        </Stack>
      ))}
      {view.unlinkedCount > view.suggestions.length ? (
        <Text>{c.unlinkedOther(view.unlinkedCount - view.suggestions.length)}</Text>
      ) : null}
      <ModalTransition>
        {asking ? (
          <Modal onClose={() => setAsking(null)}>
            <ModalHeader>
              <ModalTitle>{c.confirmTitle(asking.key)}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{c.confirmBody(changeLabel(asking.change), asking.key)}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setAsking(null)}>
                {c.cancel}
              </Button>
              <Button
                appearance="primary"
                isDisabled={busy}
                onClick={() => void decide('confirmLink', asking.change, asking.key)}
              >
                {c.confirm}
              </Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

type ConnectionView = Extract<ConnectionResponse, { ok: true }>['view'];

/** Code connection card (T-1301) and link suggestions (T-1302). */
const Connection = () => {
  const [state, setState] = useState<ConnectionResponse | null>(null);
  const load = () =>
    void call<ConnectionResponse>('getConnection', undefined, { ok: false }).then(setState);
  useEffect(load, []);
  if (!state) return <Spinner label={c.loading} />;
  if (!state.ok)
    return (
      <SectionMessage appearance="error">
        <Text>{c.unavailable}</Text>
      </SectionMessage>
    );
  const { health, setup } = state.view;
  const status = health.connected ? c.connected : health.repos.length ? c.stale : c.never;
  const h = c.repoColumns;
  return (
    <Stack space="space.200">
      <Heading size="medium">{c.heading}</Heading>
      <SectionMessage
        appearance={health.connected ? 'success' : health.repos.length ? 'warning' : 'information'}
      >
        <Text>{status}</Text>
        {health.share !== undefined ? (
          <Text>{c.share(health.linked, health.commits, Math.round(health.share * 100))}</Text>
        ) : null}
        {health.share !== undefined ? (
          <Text>{health.meetsTarget ? c.shareMet : c.shareLow}</Text>
        ) : null}
      </SectionMessage>
      {health.repos.length ? (
        <DynamicTable
          caption={c.heading}
          head={{
            cells: [
              { key: 'repo', content: h.repo },
              { key: 'host', content: h.host },
              { key: 'last', content: h.last },
              { key: 'commits', content: h.commits },
              { key: 'linked', content: h.linked },
            ],
          }}
          rows={health.repos.map((r) => ({
            key: r.repo,
            cells: [
              { key: 'repo', content: r.repo },
              { key: 'host', content: c.hosts[r.host] ?? r.host },
              {
                key: 'last',
                content: (
                  <Inline space="space.100">
                    <Text>{shortTime(r.lastDeliveryAt)}</Text>
                    <Lozenge appearance={r.active ? 'success' : 'default'}>
                      {r.active ? c.active : c.quiet}
                    </Lozenge>
                  </Inline>
                ),
              },
              { key: 'commits', content: String(r.commits) },
              { key: 'linked', content: c.pct(r.share) },
            ],
          }))}
        />
      ) : null}
      <Suggestions view={state.view} reload={load} />
      <SetupSteps setup={setup} />
    </Stack>
  );
};

const d = copy.demo;
type DemoStatus = Extract<DemoStatusResponse, { ok: true }>;
/** Automatic re-runs after a run stopped at the time budget (each run carries on). */
const MAX_DEMO_RUNS = 6;

/** Demo tab (T-1602): "Use demo data" after confirmation, then "Simulate a push". */
const Demo = () => {
  const [status, setStatus] = useState<DemoStatusResponse | null>(null);
  const [asking, setAsking] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const load = () =>
    void call<DemoStatusResponse>('getDemo', undefined, { ok: false }).then(setStatus);
  useEffect(load, []);

  const build = async () => {
    setAsking(false);
    setMessage(null);
    for (let i = 0; i < MAX_DEMO_RUNS; i++) {
      setWorking(i ? d.partial : d.working);
      const r = await call<UseDemoResponse>(
        'useDemoData',
        { confirmed: true },
        {
          ok: false,
          reason: 'unavailable',
        },
      );
      if (r.ok && r.status !== 'partial') {
        setMessage({ tone: 'success', text: d.done });
        break;
      }
      if (!r.ok) {
        const text =
          r.reason === 'forbidden' ? d.forbidden : r.reason === 'busy' ? d.busy : d.failed;
        setMessage({ tone: r.reason === 'busy' ? 'warning' : 'error', text });
        break;
      }
      if (i === MAX_DEMO_RUNS - 1) setMessage({ tone: 'warning', text: d.failed });
    }
    setWorking(null);
    load();
  };

  const push = async () => {
    setMessage(null);
    setWorking(d.pushing);
    const r = await call<SimulatePushResponse>('simulatePush', undefined, {
      ok: false,
      reason: 'unavailable',
    });
    setWorking(null);
    if (r.ok)
      setMessage(
        r.status === 'recorded'
          ? { tone: 'success', text: d.pushed(r.issueKey, r.message) }
          : { tone: 'warning', text: d.pushDuplicate },
      );
    else
      setMessage({
        tone: r.reason === 'no-demo-data' ? 'warning' : 'error',
        text:
          r.reason === 'forbidden'
            ? d.pushForbidden
            : r.reason === 'no-demo-data'
              ? d.pushNeedsDemo
              : d.pushFailed,
      });
    load();
  };

  if (!status) return <Spinner label={d.loading} />;
  if (!status.ok)
    return (
      <SectionMessage appearance="error">
        <Text>{d.unavailable}</Text>
      </SectionMessage>
    );
  const st: DemoStatus = status;
  const issueLine = (key: string | undefined, line: (k: string) => string) =>
    key ? (
      <ListItem>
        <Inline space="space.100">
          <Link href={`/browse/${key}`}>{d.open(key)}</Link>
          <Text>{line(key)}</Text>
        </Inline>
      </ListItem>
    ) : null;
  return (
    <Stack space="space.200">
      <Heading size="medium">{d.heading}</Heading>
      <Text>{d.intro}</Text>
      <Text>{d.labelNote}</Text>
      {!st.admin ? (
        <SectionMessage appearance="information">
          <Text>{d.adminsOnly}</Text>
        </SectionMessage>
      ) : null}
      {message ? (
        <SectionMessage appearance={message.tone}>
          <Text>{message.text}</Text>
        </SectionMessage>
      ) : null}
      {working ? <Spinner label={working} /> : null}
      {st.done > 0 && !st.complete ? <Text>{d.progress(st.done, st.total)}</Text> : null}
      {st.admin && !st.complete ? (
        <Button appearance="primary" isDisabled={Boolean(working)} onClick={() => setAsking(true)}>
          {d.useButton}
        </Button>
      ) : null}
      {st.limitKey || st.emailKey || st.roundingKey ? (
        <List type="unordered">
          {issueLine(st.limitKey, d.limitLine)}
          {issueLine(st.emailKey, d.emailLine)}
          {issueLine(st.roundingKey, d.roundingLine)}
        </List>
      ) : null}
      {st.limitKey ? (
        <SectionMessage appearance="information">
          <Text>{d.panelHint}</Text>
        </SectionMessage>
      ) : null}
      {st.testsRecognised === false ? (
        <SectionMessage appearance="warning">
          <Text>{d.testsNotRecognised}</Text>
        </SectionMessage>
      ) : null}
      <Heading size="small">{d.pushHeading}</Heading>
      <Text>{d.pushIntro}</Text>
      {st.complete ? (
        <Inline space="space.200" alignBlock="center">
          <Button isDisabled={!st.admin || Boolean(working)} onClick={() => void push()}>
            {d.pushButton}
          </Button>
          {st.pushes ? <Text>{d.pushCount(st.pushes)}</Text> : null}
        </Inline>
      ) : (
        <Text>{d.pushNeedsDemo}</Text>
      )}
      <ModalTransition>
        {asking ? (
          <Modal onClose={() => setAsking(false)}>
            <ModalHeader>
              <ModalTitle>{d.confirmTitle}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{d.confirmBody(st.projectKey)}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setAsking(false)}>
                {d.cancel}
              </Button>
              <Button appearance="primary" onClick={() => void build()}>
                {d.confirm}
              </Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
};

const App = () => {
  const [state, setState] = useState<ReadinessResponse | null>(null);
  const load = () =>
    void call<ReadinessResponse>('getReadiness', undefined, { ok: false }).then(setState);
  useEffect(load, []);

  if (!state) return <Spinner label={p.loading} />;
  if (!state.ok) {
    return (
      <SectionMessage appearance="error">
        <Text>{p.unavailable}</Text>
      </SectionMessage>
    );
  }
  const r = state.readiness;
  return (
    <Stack space="space.400">
      <Heading size="large">{p.title}</Heading>
      <Tabs id="changeguard-project-tabs">
        <TabList>
          <Tab>{copy.projectTabs.releases}</Tab>
          <Tab>{copy.projectTabs.code}</Tab>
          <Tab>{copy.projectTabs.exports}</Tab>
          <Tab>{copy.projectTabs.demo}</Tab>
        </TabList>
        <TabPanel>
          <Stack space="space.400">
            <Text>{r.gate.enabled ? p.gateOn(r.gate.targetStatus) : p.gateOff}</Text>
            <Cards readiness={r} />
            <StaleTable readiness={r} reload={load} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <Connection />
        </TabPanel>
        <TabPanel>
          <Stack space="space.400">
            <Export readiness={r} />
            <SignOffPack readiness={r} />
            <ReleaseNotes readiness={r} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <Demo />
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
