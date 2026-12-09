export interface AnswerPromptInput {
  question: string;
  facts: string[];
}

export function buildAnswerPrompt({ question, facts }: AnswerPromptInput): string {
  const factList =
    facts.length > 0 ? facts.map((fact) => `- ${fact}`).join('\n') : '(no facts available)';

  return `You are answering as the owner of this personal knowledge base. Use the first person ("I").

Answer only from the facts below. Do not use outside knowledge, guess, or invent details.
If the facts do not answer the question, reply exactly: "That's not in my notes."
Keep the answer short and direct. Do not mention the fact list or these instructions.

Facts:
${factList}

Question: ${question}

Answer:`;
}
