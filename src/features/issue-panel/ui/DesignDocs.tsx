/**
 * Design docs card (T-1201 to T-1203): linked Confluence pages and repo design files with their
 * version, what changed after a sign-off (with Confluence's version compare), and, while no page
 * is linked, CQL suggestions the user can link after confirming. Self-contained: it loads its own
 * data; linking goes through the panel's `run`, so the whole panel refreshes.
 */
import React, { useEffect, useState } from 'react';
import {
  Button,
  Inline,
  Link,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { copy } from '../../../shared/copy';
import type { DesignCardView, SuggestionRow } from '../design-model';
import type { DesignCardResponse, SuggestionsResponse } from '../resolver';

type Run = (fn: string, payload?: Record<string, unknown>) => Promise<boolean>;

const unwrap = <T,>(r: T | { body: T }): T =>
  r && typeof r === 'object' && 'body' in r ? (r as { body: T }).body : (r as T);

export const DesignDocs = ({ busy, run }: { busy: boolean; run: Run }) => {
  const [card, setCard] = useState<DesignCardView | null | 'failed'>(null);
  const [rows, setRows] = useState<SuggestionRow[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [asking, setAsking] = useState<SuggestionRow | null>(null);

  const load = () =>
    void invoke<DesignCardResponse>('getDesignDocs')
      .then((r) => {
        const res = unwrap(r);
        setCard(res.ok ? res.card : 'failed');
      })
      .catch(() => setCard('failed'));

  useEffect(load, []);

  const suggest = async () => {
    setSearching(true);
    setNote(null);
    try {
      const res = unwrap(await invoke<SuggestionsResponse>('suggestDesignDocs'));
      setRows(res.ok ? res.rows : []);
      setNote(res.message ?? null);
    } catch {
      setNote(copy.design.suggestionsFailed);
    } finally {
      setSearching(false);
    }
  };

  if (card === null) return <Text size="small">{copy.design.loading}</Text>;
  if (card === 'failed') return <Text size="small">{copy.design.unavailable}</Text>;

  return (
    <Stack space="space.100">
      <Text weight="bold">{copy.design.title}</Text>
      {card.rows.length ? (
        card.rows.map((d) => (
          <Stack key={d.ref} space="space.025">
            <Inline space="space.100">
              {d.url ? (
                <Link href={d.url} openNewTab>
                  {d.title}
                </Link>
              ) : (
                <Text>{d.title}</Text>
              )}
              <Text size="small">{d.version}</Text>
            </Inline>
            {d.changed ? (
              <Inline space="space.100">
                <Text size="small">{d.changed.text}</Text>
                {d.changed.compareUrl ? (
                  <Link href={d.changed.compareUrl} openNewTab>
                    {copy.design.compare}
                  </Link>
                ) : null}
              </Inline>
            ) : null}
          </Stack>
        ))
      ) : (
        <Text size="small">{copy.design.none}</Text>
      )}
      {card.canSuggest ? (
        <Stack space="space.050">
          <Button isDisabled={busy || searching} onClick={() => void suggest()}>
            {searching ? copy.design.searching : copy.design.find}
          </Button>
          {note ? <Text size="small">{note}</Text> : null}
          {(rows ?? []).map((s) => (
            <Inline key={s.pageId} space="space.100" alignBlock="center">
              {s.url ? (
                <Link href={s.url} openNewTab>
                  {s.title}
                </Link>
              ) : (
                <Text>{s.title}</Text>
              )}
              <Text size="small">{s.why}</Text>
              <Button appearance="subtle" isDisabled={busy} onClick={() => setAsking(s)}>
                {copy.design.link}
              </Button>
            </Inline>
          ))}
        </Stack>
      ) : null}
      <ModalTransition>
        {asking ? (
          <Modal onClose={() => setAsking(null)}>
            <ModalHeader>
              <ModalTitle>{copy.design.confirmTitle}</ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Text>{copy.design.confirmBody(asking.title)}</Text>
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setAsking(null)}>
                {copy.design.cancel}
              </Button>
              <Button
                appearance="primary"
                isDisabled={busy}
                onClick={() => {
                  const pageId = asking.pageId;
                  setAsking(null);
                  void run('linkDesignDoc', { pageId }).then((ok) => {
                    if (ok) {
                      setRows(null);
                      load();
                    }
                  });
                }}
              >
                {copy.design.confirm}
              </Button>
            </ModalFooter>
          </Modal>
        ) : null}
      </ModalTransition>
    </Stack>
  );
};
