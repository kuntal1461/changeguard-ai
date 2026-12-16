/** Project settings merged over the engine defaults. */
import type { AssessConfig } from '../core/assess';
import type { ProjectConfig } from '../core/types';
import { DEFAULT_ASSESS_CONFIG } from '../shared/config/defaults';

export function assessConfigFor(project: ProjectConfig): AssessConfig {
  return {
    ...DEFAULT_ASSESS_CONFIG,
    minorPaths: project.minorPaths,
    highRiskPaths: project.highRiskPaths,
    score: { ...DEFAULT_ASSESS_CONFIG.score, weights: project.ruleWeights },
  };
}
