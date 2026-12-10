import { describe, expect, it } from 'vitest';

import { splitIntoChunks } from '@/core/ingestion/chunk';

describe('splitIntoChunks', () => {
  it('returns no chunks for empty text', () => {
    expect(splitIntoChunks('   \n\n  ')).toEqual([]);
  });

  it('keeps short paragraphs together', () => {
    expect(splitIntoChunks('First paragraph.\n\nSecond paragraph.', 100)).toEqual([
      'First paragraph.\n\nSecond paragraph.',
    ]);
  });

  it('starts a new chunk when the next paragraph would exceed the limit', () => {
    const chunks = splitIntoChunks('First paragraph.\n\nSecond paragraph.', 20);

    expect(chunks).toEqual(['First paragraph.', 'Second paragraph.']);
  });

  it('splits a long paragraph without losing words', () => {
    const text = 'One two three four five six seven eight nine ten.';
    const chunks = splitIntoChunks(text, 20);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 20)).toBe(true);
    expect(chunks.join(' ')).toBe(text);
  });

  it('hard-splits an oversized word', () => {
    const text = 'x'.repeat(25);
    const chunks = splitIntoChunks(text, 10);

    expect(chunks).toEqual(['xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxx']);
  });
});
