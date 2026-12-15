/**
 * Issue panel UI (UI Kit). M0: hello screen to prove deploy + install (T-0102).
 * Text comes from shared/copy.ts only.
 */
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Lozenge, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { copy } from '../../../shared/copy';
import type { HelloResponse } from '../resolver';

const App = () => {
  const [data, setData] = useState<HelloResponse | null>(null);

  useEffect(() => {
    void invoke<HelloResponse>('getHello').then((res) =>
      // invoke returns the plain body unless response metadata was requested
      setData('body' in res ? res.body : res),
    );
  }, []);

  return (
    <Stack space="space.100">
      <Lozenge appearance="new">{copy.appName}</Lozenge>
      <Text>{data ? data.message : copy.panel.loading}</Text>
      {data?.detail ? <Text>{data.detail}</Text> : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
