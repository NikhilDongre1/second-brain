import { describe, expect, it } from 'vitest';

import {
  formatBytes,
  formatCount,
  formatDate,
  formatPercent,
  statusLabel,
  visibilityLabel,
} from '@/components/owner/format';

describe('owner UI formatting', () => {
  it('formats percentages and counts', () => {
    expect(formatPercent(0.876)).toBe('88%');
    expect(formatCount(1, 'fact')).toBe('1 fact');
    expect(formatCount(2, 'fact')).toBe('2 facts');
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(4 * 1024 * 1024)).toBe('4.0 MB');
  });

  it('formats missing dates', () => {
    expect(formatDate(null)).toBe('Not yet');
    expect(formatDate('not-a-date')).toBe('Unknown');
  });

  it('labels statuses and visibility', () => {
    expect(statusLabel('active')).toBe('Active');
    expect(statusLabel('superseded')).toBe('Superseded');
    expect(visibilityLabel('private')).toBe('Private');
    expect(visibilityLabel('public')).toBe('Public');
  });
});
