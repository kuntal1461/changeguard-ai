/** R3: a Tech (PR) or UAT approval is now stale. */
import { approvalRule } from './approval';

export const r03 = approvalRule('R3', ['pr', 'uat']);
