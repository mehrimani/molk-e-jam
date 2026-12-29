import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fa, getLocale, setLocale, t, td } from '../src/index.ts';

test('fa.json loads cleanly with populated feature namespaces', () => {
  assert.equal(getLocale(), 'fa');
  setLocale('fa');
  const namespaces = Object.keys(fa);
  for (const ns of ['common', 'app', 'nav', 'dashboard', 'board', 'modals', 'market', 'treasury', 'season', 'quests', 'rajaz', 'social']) {
    assert.ok(namespaces.includes(ns), `Missing namespace: ${ns}`);
  }
  assert.equal(t('common.brandName'), 'مُلکِ جَم');
});

test('t() and td() interpolate {{params}} cleanly', () => {
  const daysLeft = t('format.daysHoursRemaining', { days: '۴', hours: '۱۲' });
  assert.ok(daysLeft.includes('۴') && daysLeft.includes('۱۲'));

  const unknown = td('nonexistent.dynamic.key', undefined, 'fallback');
  assert.equal(unknown, 'fallback');
});

test('apps/web/src contains zero hardcoded Persian UI strings outside unicode normalization', () => {
  const webSrc = path.resolve(import.meta.dirname, '../../../apps/web/src');
  const persianRe = /[\u0600-\u06FF]/;
  const offenders: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const rel = path.relative(webSrc, full).replace(/\\/g, '/');
        if (rel.endsWith('rajazSearch.ts')) continue;
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (!persianRe.test(line)) return;
          if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return;
          offenders.push(`${rel}:${idx + 1}: ${trimmed}`);
        });
      }
    }
  }

  walk(webSrc);
  assert.deepEqual(offenders, [], `Found hardcoded Persian strings:\n${offenders.join('\n')}`);
});

test('apps/mobile/src contains zero hardcoded Persian UI strings outside unicode normalization', () => {
  const mobileSrc = path.resolve(import.meta.dirname, '../../../apps/mobile/src');
  const persianRe = /[\u0600-\u06FF]/;
  const offenders: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const rel = path.relative(mobileSrc, full).replace(/\\/g, '/');
        if (rel.endsWith('rajazSearch.ts')) continue;
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (!persianRe.test(line)) return;
          if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return;
          offenders.push(`${rel}:${idx + 1}: ${trimmed}`);
        });
      }
    }
  }

  walk(mobileSrc);
  assert.deepEqual(offenders, [], `Found hardcoded Persian strings in mobile:\n${offenders.join('\n')}`);
});

test('packages/ui/src contains zero hardcoded Persian UI strings', () => {
  const uiSrc = path.resolve(import.meta.dirname, '../../../packages/ui/src');
  const persianRe = /[\u0600-\u06FF]/;
  const offenders: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const rel = path.relative(uiSrc, full).replace(/\\/g, '/');
        const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
        lines.forEach((line, idx) => {
          const trimmed = line.trim();
          if (!persianRe.test(line)) return;
          if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return;
          offenders.push(`${rel}:${idx + 1}: ${trimmed}`);
        });
      }
    }
  }

  walk(uiSrc);
  assert.deepEqual(offenders, [], `Found hardcoded Persian strings in packages/ui:\n${offenders.join('\n')}`);
});
