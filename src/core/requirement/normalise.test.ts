import { describe, expect, it } from 'vitest';
import { adfToText, normaliseFields, normaliseList } from './normalise';

const doc = (...content: unknown[]) => ({ type: 'doc', version: 1, content });
const p = (...content: unknown[]) => ({ type: 'paragraph', content });
const t = (text: string, marks?: unknown[]) => ({
  type: 'text',
  text,
  ...(marks ? { marks } : {}),
});
const li = (...content: unknown[]) => ({ type: 'listItem', content });

describe('adfToText', () => {
  it('puts each paragraph on its own line and joins text runs', () => {
    const input = doc(
      p(t('Daily limit is '), t('₹1,00,000', [{ type: 'strong' }]), t('.')),
      p(t('Second line')),
    );
    expect(adfToText(input)).toBe('Daily limit is ₹1,00,000.\nSecond line');
  });

  it('collapses whitespace and drops empty paragraphs', () => {
    expect(adfToText(doc(p(t('  a   b  ')), p(), p(t('   '))))).toBe('a b');
  });

  it('renders bullet lists with "- " and ordered lists with numbers', () => {
    const input = doc(
      { type: 'bulletList', content: [li(p(t('one'))), li(p(t('two')))] },
      { type: 'orderedList', attrs: { order: 3 }, content: [li(p(t('three'))), li(p(t('four')))] },
    );
    expect(adfToText(input)).toBe('- one\n- two\n3. three\n4. four');
  });

  it('indents nested list items', () => {
    const input = doc({
      type: 'bulletList',
      content: [li(p(t('parent')), { type: 'bulletList', content: [li(p(t('child')))] })],
    });
    expect(adfToText(input)).toBe('- parent\n  - child');
  });

  it('renders each table row as one line with cells separated by " | "', () => {
    const cell = (s: string) => ({ type: 'tableCell', content: [p(t(s))] });
    const input = doc({
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            { type: 'tableHeader', content: [p(t('Tier'))] },
            { type: 'tableHeader', content: [p(t('Limit'))] },
          ],
        },
        { type: 'tableRow', content: [cell('Standard'), cell('50000')] },
      ],
    });
    expect(adfToText(input)).toBe('Tier | Limit\nStandard | 50000');
  });

  it('renders mentions, emoji, hard breaks, inline cards and headings', () => {
    const input = doc(
      { type: 'heading', attrs: { level: 2 }, content: [t('Rules')] },
      p(
        t('Ask '),
        { type: 'mention', attrs: { id: 'abc', text: '@Priya' } },
        t(' '),
        { type: 'emoji', attrs: { shortName: ':smile:', text: '😄' } },
        { type: 'hardBreak' },
        { type: 'inlineCard', attrs: { url: 'https://example.com/spec' } },
      ),
    );
    expect(adfToText(input)).toBe('Rules\nAsk @Priya 😄\nhttps://example.com/spec');
  });

  it('renders dates, status lozenges and emoji without text', () => {
    const input = doc(
      p(
        { type: 'date', attrs: { timestamp: '1765843200000' } },
        t(' '),
        { type: 'status', attrs: { text: 'APPROVED' } },
        t(' '),
        { type: 'emoji', attrs: { shortName: ':warning:' } },
      ),
    );
    expect(adfToText(input)).toBe('1765843200000 APPROVED :warning:');
  });

  it('adds @ to a mention whose text lacks it', () => {
    expect(adfToText(doc(p({ type: 'mention', attrs: { text: 'Priya' } })))).toBe('@Priya');
  });

  it('treats null, undefined and an empty doc as empty text', () => {
    expect(adfToText(null)).toBe('');
    expect(adfToText(undefined)).toBe('');
    expect(adfToText(doc())).toBe('');
  });

  it('accepts plain strings (wiki-style fields) and normalises line endings', () => {
    expect(adfToText('  line one \r\n\r\nline   two ')).toBe('line one\nline two');
  });

  it('keeps code block lines and ignores unknown nodes without text', () => {
    const input = doc(
      { type: 'codeBlock', content: [t('a = 1\nb = 2')] },
      { type: 'rule' },
      { type: 'mediaSingle', content: [{ type: 'media' }] },
    );
    expect(adfToText(input)).toBe('a = 1\nb = 2');
  });
});

describe('normaliseList', () => {
  it('sorts, trims and de-duplicates names from strings or objects', () => {
    expect(normaliseList([{ name: 'Payments ' }, 'API', { value: 'API' }, { name: '' }])).toEqual([
      'API',
      'Payments',
    ]);
  });

  it('returns an empty list for missing values', () => {
    expect(normaliseList(undefined)).toEqual([]);
    expect(normaliseList(null)).toEqual([]);
  });
});

describe('normaliseFields', () => {
  it('builds tracked fields: text fields as plain text, multi-value fields as sorted lists', () => {
    const fields = normaliseFields({
      summary: '  Daily transfer limit ',
      description: doc(p(t('Limit is 100000'))),
      acceptanceCriteria: doc({ type: 'bulletList', content: [li(p(t('Blocks above limit')))] }),
      components: [{ name: 'Transfers' }, { name: 'Limits' }],
      fixVersions: [{ name: '2.4' }],
      priority: { name: 'High' },
      labels: ['risk', 'payments'],
    });
    expect(fields).toEqual({
      summary: 'Daily transfer limit',
      description: 'Limit is 100000',
      acceptanceCriteria: '- Blocks above limit',
      components: ['Limits', 'Transfers'],
      fixVersions: ['2.4'],
      priority: 'High',
      labels: ['payments', 'risk'],
    });
  });

  it('gives empty values for empty or missing fields', () => {
    expect(normaliseFields({})).toEqual({
      summary: '',
      description: '',
      acceptanceCriteria: '',
      components: [],
      fixVersions: [],
      priority: '',
      labels: [],
    });
  });
});
