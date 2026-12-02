import assert from 'node:assert/strict';
import test from 'node:test';
import { findBrandViolations, isCheckedPath } from './check-brand-name.mjs';

test('flags the brand written as AIRS in copy, docs and comments', () => {
  const text = [
    'You received 10 AIRS.',
    '"title": "AIRS"',
    '// Fetch the AIRS balance',
    '# Welcome to AIRS',
  ].join('\n');
  assert.deepEqual(
    findBrandViolations(text).map((violation) => violation.line),
    [1, 2, 3, 4]
  );
});

test('accepts Airs, identifiers, file names, paths and referral codes', () => {
  const text = [
    'You received 10 Airs.',
    'AIRS_SMTP_SECRET_ARN=alternun/tlao/smtp',
    'const AIRS_LOGO_DARK = require("../assets/SVGs/AIRS-logo-dark.svg");',
    '<AIRSLedger amountAIRS={entry.amountAIRS} />',
    "select 'AIRS-' || upper(substr(md5(id), 1, 12))",
    'Source: assets/Badges AIRS V-1 Assets/Badges AIRS V-1.ai',
    'Links/Pantalla Profile AIRS.jpg',
    "message.includes('AIRS user id') // brand-guard-ignore: matches the database error",
  ].join('\n');
  assert.deepEqual(findBrandViolations(text), []);
});

test('skips history that must not be rewritten and binary files', () => {
  assert.equal(isCheckedPath('CHANGELOG.md'), false);
  assert.equal(isCheckedPath('apps/mobile/utils/changelogData.ts'), false);
  assert.equal(
    isCheckedPath('supabase/migrations/20260417_0006_create_airs_accumulation.sql'),
    false
  );
  assert.equal(isCheckedPath('apps/mobile/assets/badges/honor/foil.webp'), false);
  assert.equal(isCheckedPath('packages/i18n/src/catalogs/es.json'), true);
  assert.equal(isCheckedPath('apps/docs/src/pages/terms.md'), true);
});
