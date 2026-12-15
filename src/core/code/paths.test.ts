import { describe, expect, it } from 'vitest';
import { classifyFiles, globToRegExp, matchesAny } from './paths';
import { DEFAULT_MINOR_PATHS } from '../../shared/config/defaults';

const HIGH = ['src/payment/**', 'db/migrations/**'];

describe('globToRegExp', () => {
  it.each<[string, string, boolean]>([
    ['src/payment/**', 'src/payment/Rounding.java', true],
    ['src/payment/**', 'src/payment/deep/a/b.ts', true],
    ['src/payment/**', 'src/payments/x.ts', false],
    ['src/payment/**', 'lib/src/payment/x.ts', false],
    ['**/test/**', 'test/a.ts', true],
    ['**/test/**', 'src/test/java/RoundingTest.java', true],
    ['**/test/**', 'src/latest/a.ts', false],
    ['**/*.spec.*', 'web/limit.spec.ts', true],
    ['**/*.spec.*', 'limit.spec.ts', true],
    ['*.md', 'docs/deep/README.md', true],
    ['docs/', 'docs/limits.md', true],
    ['docs/', 'src/docs.ts', false],
    ['src/*.ts', 'src/a.ts', true],
    ['src/*.ts', 'src/x/a.ts', false],
    ['file?.ts', 'file1.ts', true],
    ['./src/payment/**', '/src/payment/a.ts', true],
  ])('%s vs %s → %s', (pattern, path, expected) => {
    expect(globToRegExp(pattern).test(path.replace(/^\.?\//, ''))).toBe(expected);
  });
});

describe('matchesAny with the default minor paths', () => {
  it.each([
    'test/limit.test.ts',
    'tests/e2e/flow.ts',
    'src/__tests__/a.ts',
    'web/checkout/limit.spec.ts',
    'src/limit.test.java',
    'docs/limits.md',
    'README.md',
    'src/payment/NOTES.md',
    '.github/workflows/ci.yml',
    '.gitlab-ci.yml',
    'bitbucket-pipelines.yml',
    'Jenkinsfile',
    '.circleci/config.yml',
  ])('%s is minor', (path) => {
    expect(matchesAny(path, DEFAULT_MINOR_PATHS)).toBe(true);
  });

  it.each([
    'src/payment/Rounding.java',
    'web/checkout/limit.ts',
    'package.json',
    'src/testing/helper.ts',
  ])('%s is not minor', (path) => {
    expect(matchesAny(path, DEFAULT_MINOR_PATHS)).toBe(false);
  });
});

describe('classifyFiles', () => {
  it('is minor when every file is a test, doc or CI file', () => {
    expect(
      classifyFiles(
        ['src/test/java/RoundingTest.java', 'docs/limits.md'],
        DEFAULT_MINOR_PATHS,
        HIGH,
      ),
    ).toEqual({
      class: 'minor',
      highRisk: false,
      highRiskFiles: [],
    });
  });

  it('is material when any file is outside the minor paths, and flags high-risk files', () => {
    expect(
      classifyFiles(
        ['src/payment/Rounding.java', 'test/RoundingTest.java'],
        DEFAULT_MINOR_PATHS,
        HIGH,
      ),
    ).toEqual({ class: 'material', highRisk: true, highRiskFiles: ['src/payment/Rounding.java'] });
  });

  it('is material without a high-risk flag for ordinary code', () => {
    expect(classifyFiles(['web/checkout/limit.ts'], DEFAULT_MINOR_PATHS, HIGH)).toMatchObject({
      class: 'material',
      highRisk: false,
    });
  });

  it('treats an unknown file list as material (Bitbucket push events have none)', () => {
    expect(classifyFiles(undefined, DEFAULT_MINOR_PATHS, HIGH)).toEqual({
      class: 'material',
      highRisk: false,
      highRiskFiles: [],
    });
  });

  it('treats an empty file list as minor (nothing changed)', () => {
    expect(classifyFiles([], DEFAULT_MINOR_PATHS, HIGH).class).toBe('minor');
  });

  it('a test file under a high-risk folder is still minor but flagged', () => {
    expect(
      classifyFiles(['src/payment/test/RoundingTest.java'], DEFAULT_MINOR_PATHS, HIGH),
    ).toEqual({
      class: 'minor',
      highRisk: true,
      highRiskFiles: ['src/payment/test/RoundingTest.java'],
    });
  });
});
