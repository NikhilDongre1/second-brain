import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { extractDocumentText } from '@/core/ingestion/extract';

async function fixture(name: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(new URL(`../fixtures/${name}`, import.meta.url)));
}

describe('document text extraction', () => {
  it('extracts text from a PDF sample', async () => {
    const text = await extractDocumentText('pdf', await fixture('sample.pdf'));

    expect(text).toContain('Sample PDF fact.');
  });

  it('extracts text from a DOCX sample', async () => {
    const text = await extractDocumentText('docx', await fixture('sample.docx'));

    expect(text).toContain('Sample DOCX fact.');
  });

  it('extracts text from a TXT sample', async () => {
    const text = await extractDocumentText('txt', await fixture('sample.txt'));

    expect(text).toBe('Sample TXT fact.\nSecond line.');
  });

  it('rejects a corrupt PDF', async () => {
    const corrupt = new TextEncoder().encode('not a pdf');

    await expect(extractDocumentText('pdf', corrupt)).rejects.toThrow();
  });
});
