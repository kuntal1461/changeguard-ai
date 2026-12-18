/**
 * Project settings page (UI Kit, T-1103). Project admins only: the resolver refuses everyone
 * else. The form model lives in form-model.ts; text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Checkbox,
  ErrorMessage,
  Heading,
  HelperMessage,
  Label,
  SectionMessage,
  Select,
  Stack,
  Text,
  TextArea,
  Textfield,
  Toggle,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import type { SettingsField, SettingsView } from '../../../operations/update-project-settings';
import { RULES } from '../../../shared/config/defaults';
import { copy } from '../../../shared/copy';
import type { SettingsResponse } from '../resolver';
import { fromForm, roleRows, toForm, type SettingsForm } from '../form-model';

const t = copy.settings;

const call = async (name: string, payload?: unknown): Promise<SettingsResponse> => {
  try {
    const r = await invoke<SettingsResponse>(name, payload as Record<string, unknown>);
    // invoke returns the plain body unless response metadata was requested
    return 'body' in r ? (r.body as SettingsResponse) : r;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
};

const FieldError = ({ field, errors }: { field: SettingsField; errors: SettingsField[] }) =>
  errors.includes(field) ? <ErrorMessage>{t.errors[field]}</ErrorMessage> : null;

const SettingsPage = ({ initial }: { initial: SettingsView }) => {
  const [view, setView] = useState(initial);
  const [form, setForm] = useState<SettingsForm>(toForm(initial.config));
  // Text boxes are uncontrolled (controlled ones drop keys in UI Kit); `rev` remounts them on reload.
  const [rev, setRev] = useState(0);
  // Start values for the text boxes: fixed until the next load, never the live form.
  const [start, setStart] = useState<SettingsForm>(toForm(initial.config));
  const [errors, setErrors] = useState<SettingsField[]>([]);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'invalid' | 'failed'>('idle');
  const set = (patch: Partial<SettingsForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setStatus('idle');
  };

  const save = async () => {
    setStatus('saving');
    const res = await call('saveSettings', { settings: fromForm(form) });
    if (res.ok) {
      setView(res.settings);
      setForm(toForm(res.settings.config));
      setStart(toForm(res.settings.config));
      setRev((n) => n + 1);
      setErrors([]);
      setStatus('saved');
    } else if (res.reason === 'invalid') {
      setErrors(res.errors);
      setStatus('invalid');
    } else setStatus('failed');
  };

  const detected = view.fields.find((f) => f.id === view.detectedAcFieldId);
  const acOptions = [
    { label: t.acField.automatic(detected?.name ?? null), value: '' },
    ...view.fields.map((f) => ({ label: f.name, value: f.id })),
  ];

  return (
    <Stack space="space.300">
      <Heading size="large">{t.title}</Heading>
      {status === 'saved' ? (
        <SectionMessage appearance="success">
          <Text>{t.saved}</Text>
        </SectionMessage>
      ) : null}
      {status === 'invalid' ? (
        <SectionMessage appearance="error">
          <Text>{t.saveFailed}</Text>
        </SectionMessage>
      ) : null}
      {status === 'failed' ? (
        <SectionMessage appearance="warning">
          <Text>{t.unavailable}</Text>
        </SectionMessage>
      ) : null}

      <Stack space="space.100">
        <Heading size="small">{t.signOffs.heading}</Heading>
        <Text>{t.signOffs.help}</Text>
        {roleRows().map(({ kind, label }) => (
          <Stack key={kind} space="space.050">
            <Label labelFor={`status-${kind}`}>{t.signOffs.role(label)}</Label>
            <Textfield
              key={`status-${kind}-${rev}`}
              id={`status-${kind}`}
              defaultValue={start.statuses[kind]}
              onChange={(e) => set({ statuses: { ...form.statuses, [kind]: e.target.value } })}
            />
          </Stack>
        ))}
        <FieldError field="status-map" errors={errors} />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">{t.acField.heading}</Heading>
        <Label labelFor="ac-field">{t.acField.heading}</Label>
        <Select
          inputId="ac-field"
          options={acOptions}
          value={acOptions.find((o) => o.value === form.acFieldId) ?? acOptions[0]}
          onChange={(o: { value?: string } | null) => set({ acFieldId: o?.value ?? '' })}
        />
        <HelperMessage>{t.acField.help}</HelperMessage>
        <FieldError field="ac-field" errors={errors} />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">{t.paths.heading}</Heading>
        <Label labelFor="high-risk-paths">{t.paths.highRisk}</Label>
        <TextArea
          key={`high-risk-paths-${rev}`}
          id="high-risk-paths"
          defaultValue={start.highRiskPaths}
          onChange={(e) => set({ highRiskPaths: e.target.value })}
        />
        <HelperMessage>{t.paths.highRiskHelp}</HelperMessage>
        <FieldError field="high-risk-paths" errors={errors} />
        <Label labelFor="minor-paths">{t.paths.minor}</Label>
        <TextArea
          key={`minor-paths-${rev}`}
          id="minor-paths"
          defaultValue={start.minorPaths}
          onChange={(e) => set({ minorPaths: e.target.value })}
        />
        <HelperMessage>{t.paths.minorHelp}</HelperMessage>
        <FieldError field="minor-paths" errors={errors} />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">{t.notifications.heading}</Heading>
        <Label labelFor="auto-comment">{t.notifications.autoComment}</Label>
        <Toggle
          id="auto-comment"
          isChecked={form.autoCommentHighRisk}
          onChange={() => set({ autoCommentHighRisk: !form.autoCommentHighRisk })}
        />
        <HelperMessage>{t.notifications.help}</HelperMessage>
        <FieldError field="auto-comment" errors={errors} />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">{t.gate.heading}</Heading>
        <Label labelFor="gate-enabled">{t.gate.enabled}</Label>
        <Toggle
          id="gate-enabled"
          isChecked={form.gateEnabled}
          onChange={() => set({ gateEnabled: !form.gateEnabled })}
        />
        <Label labelFor="gate-status">{t.gate.targetStatus}</Label>
        <Textfield
          key={`gate-status-${rev}`}
          id="gate-status"
          defaultValue={start.gateTargetStatus}
          onChange={(e) => set({ gateTargetStatus: e.target.value })}
        />
        <FieldError field="target-status" errors={errors} />
        <Checkbox
          label={t.gate.allowOverride}
          isChecked={form.gateAllowOverride}
          onChange={() => set({ gateAllowOverride: !form.gateAllowOverride })}
        />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">{t.weights.heading}</Heading>
        <Text>{t.weights.help}</Text>
        {RULES.map((r) => (
          <Stack key={r.id} space="space.050">
            <Label labelFor={`weight-${r.id}`}>{t.weights.rule(r.id, r.summary)}</Label>
            <Textfield
              key={`weight-${r.id}-${rev}`}
              id={`weight-${r.id}`}
              type="number"
              defaultValue={start.weights[r.id] ?? '1'}
              onChange={(e) => set({ weights: { ...form.weights, [r.id]: e.target.value } })}
            />
          </Stack>
        ))}
        <FieldError field="rule-weight" errors={errors} />
      </Stack>

      <Button appearance="primary" isDisabled={status === 'saving'} onClick={() => void save()}>
        {t.save}
      </Button>
    </Stack>
  );
};

const App = () => {
  const [res, setRes] = useState<SettingsResponse | null>(null);

  useEffect(() => {
    void call('getSettings').then(setRes);
  }, []);

  if (!res) return <Text>{t.loading}</Text>;
  if (res.ok) return <SettingsPage initial={res.settings} />;
  return (
    <SectionMessage appearance="warning">
      <Text>{res.reason === 'forbidden' ? t.forbidden : t.unavailable}</Text>
    </SectionMessage>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
