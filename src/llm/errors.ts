export type LlmErrorCode = 'timeout' | 'network' | 'http' | 'invalid_response';

export class LlmError extends Error {
  readonly code: LlmErrorCode;
  readonly status?: number;

  constructor(message: string, code: LlmErrorCode, status?: number) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.status = status;
  }
}
