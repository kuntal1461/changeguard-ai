/**
 * The PAY demo content (FR-5, FR-35, T-1602), shared by the in-app "Use demo data" action
 * (operations/use-demo-data.ts), "Simulate a push" (operations/simulate-push.ts) and the seed
 * script (scripts/seed/plan.ts). Worked example A: the transaction limit drops from ₹1,00,000 to
 * ₹50,000 after QA approved. Worked example B: the rounding code changes after QA approved.
 * Plain data, no I/O. This is content written into Jira, not UI text (that lives in copy.ts).
 */

/** Label put on every issue the in-app demo creates, so it is easy to find and delete. */
export const DEMO_ISSUE_LABEL = 'changeguard-demo';

/** Delivery ids of simulated pushes start with this ("Simulate a push" and the demo data). */
export const DEMO_DELIVERY_PREFIX = 'changeguard-demo:';

/** Repository name of simulated pushes: never a real repository, so never confused with one. */
export const DEMO_REPO = 'demo/payment-service';

export interface DemoTest {
  summary: string;
  description: string;
}

/** Worked example A: PAY-102 "Implement payment transaction limit". */
export const LIMIT_STORY = {
  summary: 'Implement payment transaction limit',
  v1: 'Add a maximum amount for a single payment transaction.',
  v2: 'Maximum transaction amount is ₹1,00,000.',
  v3: 'Maximum transaction amount is ₹50,000. Premium customers are exempt.',
  reason: 'Compliance asked for a lower cap',
  acceptanceCriteria: [
    'A payment above the maximum transaction amount is rejected before it is sent.',
    'The customer sees the limit in the error message at checkout.',
  ],
  tests: [
    {
      summary: 'Test: AC-1: payment above the limit is rejected',
      description: 'Pay one rupee more than the limit. Expected: the payment is rejected.',
    },
    {
      summary: 'Test: AC-1: payment at the limit goes through',
      description: 'Pay exactly the limit. Expected: the payment goes through.',
    },
    {
      summary: 'Test: AC-2: limit shown in the checkout error',
      description: 'Pay more than the limit. Expected: the error message names the limit.',
    },
  ] satisfies DemoTest[],
} as const;

/** PAY-130: still names the old limit after the change (an echo, rule R11). */
export const ECHO_STORY = {
  summary: 'Show the transaction limit in the confirmation email',
  description: 'The confirmation email states the maximum transaction amount of ₹1,00,000.',
} as const;

/** Worked example B: PAY-118 "Round limit checks to two decimals". */
export const ROUNDING_STORY = {
  summary: 'Round limit checks to two decimals',
  v1: 'Round amounts to two decimals before the transaction limit is checked, so ₹49,999.995 is checked as ₹50,000.00.',
  tests: [
    {
      summary: 'Test: Rounding: amounts with three decimals',
      description: 'Pay ₹10.005. Expected: the amount is checked as ₹10.01.',
    },
    {
      summary: 'Test: Rounding: amount just under the limit',
      description: 'Pay ₹49,999.994. Expected: the payment goes through.',
    },
  ] satisfies DemoTest[],
  /** Branch name after the issue key: "PAY-118-rounding". */
  branchSuffix: 'rounding',
  /** The code QA tested (before sign-off). */
  approvedCommits: [
    { message: 'Round amounts to two decimals', files: ['src/payment/Rounding.java'] },
    {
      message: 'Use rounded amounts in the limit check',
      files: ['src/payment/LimitValidator.java'],
    },
  ],
  /** The commit worked example B calls 7a8b9c: lands after QA signed off. */
  driftCommit: {
    message: 'Refactor limit rounding',
    files: ['src/payment/Rounding.java', 'src/payment/LimitValidator.java'],
  },
} as const;
