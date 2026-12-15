# Test fixtures

Shared, typed test data for the PRD's worked examples. **Everyone's tests use these**, so:

- Add new fixtures freely.
- Don't change existing values without telling your teammate (docs/folder-structure.md §8).
- Real SHAs from the demo repo differ; these use the PRD's short ids (`a1b2c3`, `d4e5f6`, `7a8b9c`).

| File                                    | Scenario                                                                                    | Expected                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `pay-102.ts`                            | Requirement drift: limit 1,00,000 → 50,000 plus the premium exemption, after QA approved v2 | 94, Critical; rules R1 R4 R5 R7 R8 R9 R11 R12 |
| `pay-118.ts`                            | Code drift: commit 7a8b9c touches `src/payment/**` after QA approved d4e5f6                 | 76, High; rules R1 R13 R14 R7 R8 R9           |
| `small-changes.ts` → `TYPO_FIX`         | PAY-121 description "dialy" → "daily"                                                       | cosmetic; evidence stays valid                |
| `small-changes.ts` → `REWORD`           | PAY-122 AC-2 "the payment" → "a payment"                                                    | editorial; AC id kept; evidence stays valid   |
| `small-changes.ts` → `TEST_ONLY_COMMIT` | Commit 9c0d1e on PAY-118 touches only `src/test/**` and `docs/`                             | minor; evidence stays valid                   |

`test/golden/fixtures.test.ts` loads every fixture and checks the requirement ones against the real classifier.
