/**
 * Issue sidebar glance (UI Kit, T-0902): a worded, coloured lozenge and one line of cause.
 * Everything shown comes from view-model.ts; text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Inline, Lozenge, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { copy } from '../../../shared/copy';
import type { GlanceResponse } from '../resolver';

const App = () => {
  const [res, setRes] = useState<GlanceResponse | null>(null);

  useEffect(() => {
    invoke<GlanceResponse>('getGlance')
      // invoke returns the plain body unless response metadata was requested
      .then((r) => setRes('body' in r ? (r.body as GlanceResponse) : r))
      .catch(() => setRes({ ok: false }));
  }, []);

  if (!res) return <Text>{copy.glance.loading}</Text>;
  if (!res.ok) return <Text>{copy.glance.unavailable}</Text>;
  const v = res.view;
  return (
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={v.appearance} isBold>
          {v.label}
        </Lozenge>
        {v.risk ? <Text size="small">{v.risk}</Text> : null}
      </Inline>
      <Text>{v.cause}</Text>
      {v.more ? <Text size="small">{v.more}</Text> : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
