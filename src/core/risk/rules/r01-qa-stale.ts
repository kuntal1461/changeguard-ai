/** R1: a QA approval is now stale (either cause). */
import { approvalRule } from './approval';

export const r01 = approvalRule('R1', ['qa']);
