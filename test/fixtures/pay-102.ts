/**
 * Worked example A — requirement drift on PAY-102 "Implement payment transaction limit".
 * Source: docs/architecture.md "Worked example A". Expected: 94, Critical.
 */
import type { Evidence, RuleHit } from '../../src/core/types';

export const PAY_102 = {
  issueKey: 'PAY-102',
  projectKey: 'PAY',
  status: 'QA Approved',
  fixVersion: { name: '2.4', released: false },
  highRiskPaths: [] as string[],

  descriptionV2: 'Maximum transaction amount is ₹1,00,000.',
  descriptionV3: 'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
  /** v3 was three quick saves by the product owner, merged into one version. */
  v3Saves: [
    { at: '2026-12-15T10:31:00Z', by: 'po-account' },
    { at: '2026-12-15T10:36:00Z', by: 'po-account' },
    { at: '2026-12-15T10:40:00Z', by: 'po-account' },
  ],
  v3Reason: 'Compliance asked for a lower cap',

  evidence: [
    {
      id: 'e1',
      kind: 'dev-start',
      by: 'dev-account',
      at: '2026-12-12T09:10:00Z',
      version: 1,
      codeBaseline: { shas: [], prs: [] },
      source: 'status:In Progress',
      state: 'superseded',
    },
    {
      id: 'e2',
      kind: 'qa',
      by: 'qa-account',
      at: '2026-12-14T16:05:00Z',
      version: 2,
      codeBaseline: { shas: ['a1b2c3'], prs: [{ id: 41, headSha: 'a1b2c3' }] },
      source: 'status:QA Approved',
      state: 'valid',
    },
  ] satisfies Evidence[],

  pr41: {
    id: 41,
    title: 'PAY-102 transaction limit',
    state: 'OPEN' as const,
    headSha: 'a1b2c3',
    files: ['src/payment/LimitValidator.java', 'web/checkout/limit.ts'],
  },
  /** No code activity after QA sign-off: no implementation drift. */
  codeEventsAfterQa: [],

  linkedTests: ['PAY-110', 'PAY-111', 'PAY-112'],
  subtasks: ['PAY-103'],
  dependents: ['PAY-104'],
  confluencePages: ['Payment limits spec'],
  echoes: [
    { kind: 'issue' as const, key: 'PAY-130', value: '1,00,000' },
    { kind: 'page' as const, title: 'Payment limits spec', value: '1,00,000' },
  ],

  expected: {
    numbers: ['100000 → 50000'],
    conditions: ['+exempt'],
    score: 94,
    band: 'Critical' as const,
    rules: [
      {
        id: 'R1',
        points: 25,
        reason: 'QA approval by the QA lead covers v2; v3 changed the requirement',
      },
      // PRD wording is "Transaction limit changed from …", a paraphrase no deterministic engine can
      // produce; the engine names the words before the number (agreed change, see milestones log).
      {
        id: 'R4',
        points: 20,
        reason: 'Maximum transaction amount changed from 1,00,000 to 50,000',
      },
      { id: 'R5', points: 15, reason: 'New exception added: premium customers are exempt' },
      { id: 'R7', points: 9, reason: '3 linked tests (PAY-110, PAY-111, PAY-112)' },
      { id: 'R8', points: 10, reason: 'Issue is in QA Approved' },
      { id: 'R9', points: 5, reason: 'Fix version 2.4 is unreleased' },
      {
        id: 'R11',
        points: 10,
        reason: '"1,00,000" still appears in PAY-130 and the Payment limits spec',
      },
      { id: 'R12', points: 0, reason: 'Development started on v1; the developer is notified' },
    ] satisfies RuleHit[],
  },
} as const;
