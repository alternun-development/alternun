#!/usr/bin/env node
/**
 * Editorial guard: the brand is written "Airs", never "AIRS".
 *
 * Checks tracked text files (all of them, or only the staged ones with --staged) and fails on
 * "AIRS" written as a word. Identifiers and file names are fine: AIRS_SMTP_SECRET_ARN,
 * AIRSLedger, amountAIRS, AIRS-logo-dark.svg, AIRS-1A2B referral codes, /assets/AIRS...
 *
 * Not checked: history that must not be rewritten (CHANGELOG.md and the changelog data the app
 * builds from it, applied database migrations) and binary files. A line that has to keep
 * "AIRS" (for example to match an error raised by an old migration) can end with the comment
 * "brand-guard-ignore".
 *
 *   node scripts/check-brand-name.mjs            # every tracked file (CI)
 *   node scripts/check-brand-name.mjs --staged   # staged files (pre-commit)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** "AIRS" as a word: not part of an identifier, a file name, a path or a code like AIRS-1A2B. */
export const BRAND_PATTERN = /(?<![A-Za-z0-9_\-/.])AIRS(?![A-Za-z0-9_\-])/g;

/** Mentions that name a file or folder, not the brand. */
const ALLOWED_MENTIONS = [
  /Badges AIRS V-1/g,
  /AIRS(?=\.(?:jpe?g|png|svg|pdf|ai|psd|mp4|webp|gif)\b)/g,
];

const IGNORE_MARKER = 'brand-guard-ignore';

const EXCLUDED_PATHS = [
  /^CHANGELOG\.md$/,
  /^apps\/mobile\/utils\/changelogData\.ts$/,
  /^supabase\/migrations\//,
  /^scripts\/check-brand-name(\.test)?\.mjs$/,
  /(^|\/)node_modules\//,
  /(^|\/)dist(-lambda)?\//,
  /(^|\/)pnpm-lock\.yaml$/,
];

const BINARY_EXTENSIONS =
  /\.(png|jpe?g|gif|webp|ico|icns|pdf|ai|psd|mp4|mov|webm|mp3|wav|ttf|otf|woff2?|eot|zip|gz|tgz|db|sqlite|jar|keystore|p12|bin)$/i;

export function isCheckedPath(path) {
  return !BINARY_EXTENSIONS.test(path) && !EXCLUDED_PATHS.some((pattern) => pattern.test(path));
}

/** Every "AIRS" written as the brand in the text, as { line, column, text }. */
export function findBrandViolations(text) {
  const violations = [];
  text.split('\n').forEach((line, index) => {
    if (line.includes(IGNORE_MARKER)) return;
    let checked = line;
    for (const allowed of ALLOWED_MENTIONS)
      checked = checked.replace(allowed, (m) => ' '.repeat(m.length));
    for (const match of checked.matchAll(BRAND_PATTERN)) {
      violations.push({ line: index + 1, column: match.index + 1, text: line.trim() });
    }
  });
  return violations;
}

function listFiles(staged) {
  const args = staged
    ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']
    : ['ls-files', '-z'];
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean);
}

function readStaged(path) {
  return execFileSync('git', ['show', `:${path}`], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function main() {
  const staged = process.argv.includes('--staged');
  const problems = [];
  for (const path of listFiles(staged).filter(isCheckedPath)) {
    let text;
    try {
      text = staged ? readStaged(path) : readFileSync(path, 'utf8');
    } catch {
      continue;
    }
    if (text.slice(0, 8000).includes('\0')) continue;
    for (const violation of findBrandViolations(text)) {
      problems.push(
        `${path}:${violation.line}:${violation.column}  ${violation.text.slice(0, 140)}`
      );
    }
  }
  if (problems.length > 0) {
    console.error(`Brand check failed: write "Airs", not "AIRS" (${problems.length}).`);
    for (const problem of problems) console.error(`  ${problem}`);
    console.error(
      'If a line must keep "AIRS" (e.g. it matches an old database error), end it with a "brand-guard-ignore" comment.'
    );
    process.exit(1);
  }
  console.log(`Brand check passed: "Airs" everywhere${staged ? ' in the staged files' : ''}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
