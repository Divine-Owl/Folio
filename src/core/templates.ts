import { parseFrontmatter, shiftIsoDate } from './parser';

export interface TemplateContext {
  title: string;
  dateIso?: string;
  now?: Date;
}

/**
 * Formats a local Date as YYYY-MM-DD without UTC timezone drift.
 */
export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date at noon (avoids DST shifts).
 */
export function parseLocalIsoDate(iso: string): Date {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

/**
 * Substitutes standard vault template variables:
 * {{title}}, {{date}}, {{time}}, {{yesterday}}, {{tomorrow}}, {{weekday}}
 */
export function applyTemplateVariables(raw: string, ctx: TemplateContext): string {
  const now = ctx.now ?? new Date();
  const dateIso =
    ctx.dateIso && /^\d{4}-\d{2}-\d{2}$/.test(ctx.dateIso)
      ? ctx.dateIso
      : formatLocalIsoDate(now);
  const dateObj = parseLocalIsoDate(dateIso);
  const weekday = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
  const yesterday = shiftIsoDate(dateIso, -1);
  const tomorrow = shiftIsoDate(dateIso, 1);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const timeStr = `${hh}:${mm}`;

  const map: Record<string, string> = {
    title: ctx.title,
    date: dateIso,
    time: timeStr,
    yesterday,
    tomorrow,
    weekday,
  };

  return raw.replace(/\{\{\s*(title|date|time|yesterday|tomorrow|weekday)\s*\}\}/gi, (_, key: string) => {
    return map[key.toLowerCase()] ?? '';
  });
}

/**
 * Returns a template's body (frontmatter stripped) with variables substituted.
 */
export function renderTemplateBody(rawTemplate: string, ctx: TemplateContext): string {
  const { body } = parseFrontmatter(rawTemplate);
  return applyTemplateVariables(body.trimStart(), ctx);
}

export interface StreakDay {
  iso: string;
  hasNote: boolean;
  isToday: boolean;
  isSelected: boolean;
}

/**
 * Computes a 14-day window ending on `todayIso` plus the consecutive streak count.
 */
export function computeDailyStreak(
  existingDailyIsos: Iterable<string>,
  todayIso: string,
  selectedIso: string = todayIso,
  windowDays = 14
): { streakCount: number; days: StreakDay[] } {
  const set = new Set<string>(existingDailyIsos);

  // Build window ending at todayIso
  const days: StreakDay[] = [];
  for (let offset = -(windowDays - 1); offset <= 0; offset++) {
    const iso = shiftIsoDate(todayIso, offset);
    days.push({
      iso,
      hasNote: set.has(iso),
      isToday: iso === todayIso,
      isSelected: iso === selectedIso,
    });
  }

  // Count consecutive days ending at today (or yesterday if today isn't created yet)
  let cursor = set.has(todayIso) ? todayIso : shiftIsoDate(todayIso, -1);
  let streakCount = 0;
  while (set.has(cursor)) {
    streakCount++;
    cursor = shiftIsoDate(cursor, -1);
    if (streakCount > 3650) break;
  }

  return { streakCount, days };
}
