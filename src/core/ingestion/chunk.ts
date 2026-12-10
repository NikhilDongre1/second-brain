import { config } from '@/lib/config';

function splitLongPart(part: string, maxChars: number): string[] {
  const pieces: string[] = [];

  for (let index = 0; index < part.length; index += maxChars) {
    pieces.push(part.slice(index, index + maxChars));
  }

  return pieces;
}

function pack(parts: string[], separator: string, maxChars: number): string[] {
  const chunks: string[] = [];
  let current = '';

  for (const part of parts) {
    if (!part) {
      continue;
    }

    if (part.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }

      chunks.push(...splitLongPart(part, maxChars));
      continue;
    }

    if (!current) {
      current = part;
    } else if (current.length + separator.length + part.length <= maxChars) {
      current += separator + part;
    } else {
      chunks.push(current);
      current = part;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function splitParagraph(paragraph: string, maxChars: number): string[] {
  if (paragraph.length <= maxChars) {
    return [paragraph];
  }

  const sentences = paragraph.split(/(?<=[.!?])\s+/);
  const parts = sentences.flatMap((sentence) =>
    sentence.length <= maxChars ? [sentence] : pack(sentence.split(/\s+/), ' ', maxChars),
  );

  return pack(parts, ' ', maxChars);
}

export function splitIntoChunks(
  text: string,
  maxChars: number = config.documents.chunkSizeChars,
): string[] {
  const normalized = text.trim();

  if (!normalized) {
    return [];
  }

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

  return pack(
    paragraphs.flatMap((paragraph) => splitParagraph(paragraph, maxChars)),
    '\n\n',
    maxChars,
  );
}
