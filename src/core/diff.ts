import { DiffRow } from './types';

export interface DiffResult {
  rows: DiffRow[];
  additions: number;
  removals: number;
}

/**
 * Computes a clean LCS line-by-line diff suitable for side-by-side and unified views.
 */
export function computeLineDiff(original: string, proposed: string): DiffResult {
  const a = original.split(/\r?\n/);
  const b = proposed.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Build DP table (safe for typical markdown note sizes)
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  let additions = 0;
  let removals = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      rows.push({
        type: 'equal',
        leftLineNo: i + 1,
        rightLineNo: j + 1,
        leftText: a[i],
        rightText: b[j],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({
        type: 'remove',
        leftLineNo: i + 1,
        rightLineNo: null,
        leftText: a[i],
        rightText: '',
      });
      removals++;
      i++;
    } else {
      rows.push({
        type: 'add',
        leftLineNo: null,
        rightLineNo: j + 1,
        leftText: '',
        rightText: b[j],
      });
      additions++;
      j++;
    }
  }

  while (i < m) {
    rows.push({
      type: 'remove',
      leftLineNo: i + 1,
      rightLineNo: null,
      leftText: a[i],
      rightText: '',
    });
    removals++;
    i++;
  }

  while (j < n) {
    rows.push({
      type: 'add',
      leftLineNo: null,
      rightLineNo: j + 1,
      leftText: '',
      rightText: b[j],
    });
    additions++;
    j++;
  }

  return { rows, additions, removals };
}

export function compactDiffRows(rows: DiffRow[], context = 2): Array<DiffRow | { type: 'ellipsis' }> {
  const changedIndices = new Set<number>();
  rows.forEach((r, idx) => {
    if (r.type !== 'equal') {
      for (let k = Math.max(0, idx - context); k <= Math.min(rows.length - 1, idx + context); k++) {
        changedIndices.add(k);
      }
    }
  });
  if (changedIndices.size === 0) {
    return rows.slice(0, 12);
  }
  const out: Array<DiffRow | { type: 'ellipsis' }> = [];
  let skipping = false;
  rows.forEach((r, idx) => {
    if (changedIndices.has(idx)) {
      skipping = false;
      out.push(r);
    } else if (!skipping) {
      skipping = true;
      out.push({ type: 'ellipsis' });
    }
  });
  return out;
}
