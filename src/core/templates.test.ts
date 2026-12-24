import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTemplateVariables,
  computeDailyStreak,
  formatLocalIsoDate,
  renderTemplateBody,
} from './templates';

test('applyTemplateVariables substitutes all supported tokens', () => {
  const fixedNow = new Date(2026, 11, 23, 9, 5, 0); // 2026-12-23 09:05 local
  const tpl = `# {{title}}
Date: {{date}} ({{weekday}})
Time: {{time}}
Prev: [[{{yesterday}}]] | Next: [[{{tomorrow}}]]`;
  const out = applyTemplateVariables(tpl, {
    title: 'Sprint Review',
    dateIso: '2026-12-23',
    now: fixedNow,
  });
  assert.match(out, /# Sprint Review/);
  assert.match(out, /Date: 2026-12-23 \(Wednesday\)/);
  assert.match(out, /Time: 09:05/);
  assert.match(out, /Prev: \[\[2026-12-22\]\]/);
  assert.match(out, /Next: \[\[2026-12-24\]\]/);
});

test('renderTemplateBody strips frontmatter before substituting', () => {
  const raw = `---
type: daily
tags: [daily]
---
## Focus for {{date}}
- [ ] Review {{yesterday}}`;
  const rendered = renderTemplateBody(raw, {
    title: '2026-12-23',
    dateIso: '2026-12-23',
    now: new Date(2026, 11, 23, 10, 0),
  });
  assert.equal(rendered.startsWith('## Focus for 2026-12-23'), true);
  assert.equal(rendered.includes('---'), false);
  assert.match(rendered, /Review 2026-12-22/);
});

test('computeDailyStreak calculates 14-day window and consecutive streak accurately', () => {
  const { streakCount, days } = computeDailyStreak(
    ['2026-12-23', '2026-12-22', '2026-12-21', '2026-12-19'],
    '2026-12-23',
    '2026-12-23',
    14
  );
  assert.equal(days.length, 14);
  assert.equal(days[13].iso, '2026-12-23');
  assert.equal(days[13].isToday, true);
  assert.equal(days[13].hasNote, true);
  assert.equal(days[0].iso, '2026-12-10');
  assert.equal(streakCount, 3);
});

test('formatLocalIsoDate uses local calendar date', () => {
  assert.equal(formatLocalIsoDate(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
