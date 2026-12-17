/**
 * Project page (UI Kit): release readiness cards (T-1101), the stale table with filters
 * (T-1102), per-issue history (T-1105), the CSV audit export (T-1106) and the release gate
 * override (T-1104). Data comes from the resolver; text comes from shared/copy.ts only.
 *
 * UI Kit has no file download, so the CSV is shown in a code block to copy into a .csv file.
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
  Text,
  TextArea,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { Readiness, StaleRow } from '../../../operations/get-release-readiness';
import { copy } from '../../../shared/copy';
import type { AuditLine } from '../audit-model';
import type { AuditResponse, CsvResponse, OverrideResponse, ReadinessResponse } from '../resolver';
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
                value={reason}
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
        emptyView={<Text>{readiness.rows.length ? p.noMatch : p.noStale}</Text>}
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
              content: <Button onClick={() => setOpen(r)}>{p.historyButton}</Button>,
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
  const [version, setVersion] = useState<string>(versions[0]?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CsvResponse | null>(null);
  const t = copy.csv;

  const build = async () => {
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
            onChange={(o: Option | null) => setVersion(o?.value ?? '')}
          />
        </Stack>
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
          {result.truncated ? <Text>{t.truncated(result.limit)}</Text> : null}
          <CodeBlock text={result.text} language="text" showLineNumbers={false} />
        </Stack>
      ) : null}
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
      <Text>{r.gate.enabled ? p.gateOn(r.gate.targetStatus) : p.gateOff}</Text>
      <Cards readiness={r} />
      <StaleTable readiness={r} reload={load} />
      <Export readiness={r} />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
