/** Rule registry R1–R17 (architecture.md "Scoring"). Points live in shared/config RULES. */
import { r01 } from './r01-qa-stale';
import { r02 } from './r02-product-stale';
import { r03 } from './r03-tech-uat-stale';
import { r04 } from './r04-number-changed';
import { r05 } from './r05-condition-changed';
import { r06 } from './r06-ac-changed';
import { r07 } from './r07-linked-tests';
import { r08 } from './r08-late-stage';
import { r09 } from './r09-unreleased-version';
import { r10 } from './r10-scope-growth';
import { r11 } from './r11-echoes';
import { r12 } from './r12-dev-started-earlier';
import { r13 } from './r13-code-after-signoff';
import { r14 } from './r14-high-risk-path';
import { r15 } from './r15-built-on-older-version';
import { r16 } from './r16-design-drift';
import { r17 } from './r17-deploy-drift';
import type { Rule } from './rule';

export type { Rule, RuleCategory, RuleResult } from './rule';

export const RULE_REGISTRY: readonly Rule[] = [
  r01,
  r02,
  r03,
  r04,
  r05,
  r06,
  r07,
  r08,
  r09,
  r10,
  r11,
  r12,
  r13,
  r14,
  r15,
  r16,
  r17,
];
