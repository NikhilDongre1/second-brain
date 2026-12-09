import mammoth from 'mammoth';
import { extractText } from 'unpdf';

export type DocumentKind = 'pdf' | 'docx' | 'txt';

function normalizeText(text: string): string {
  return text
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export async function extractDocumentText(kind: DocumentKind, data: Uint8Array): Promise<string> {
  let text: string;

  switch (kind) {
    case 'pdf': {
      const result = await extractText(data, { mergePages: true });
      text = result.text;
      break;
    }
    case 'docx': {
      const result = await mammoth.extractRawText({ buffer: Buffer.from(data) });
      text = result.value;
      break;
    }
    case 'txt':
      text = new TextDecoder('utf-8', { fatal: true }).decode(data);
      break;
  }

  return normalizeText(text);
}
