export type FactStatus = 'pending' | 'active' | 'superseded' | 'rejected';
export type FactVisibility = 'private' | 'public';
export type DocumentStatus = 'pending' | 'processed' | 'failed';

export interface OwnerFact {
  id: string;
  text: string;
  sourceType: 'chat' | 'document';
  sourceRef: string | null;
  visibility: FactVisibility;
  importance: number;
  confidence: number;
  reason: string | null;
  status: FactStatus;
  supersededBy: string | null;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
  useCount: number;
}

export interface FactListResponse {
  items: OwnerFact[];
  total: number;
}

export interface FactResponse {
  fact: OwnerFact;
}

export interface ChatAnswer {
  answer: string;
  sources: string[];
}

export interface RememberedFact {
  id: string;
  text: string;
  status: FactStatus;
  visibility: FactVisibility;
  importance: number;
  confidence: number;
  reason: string | null;
  createdAt: string;
}

export interface RememberResult {
  saved: RememberedFact[];
  queued: RememberedFact[];
  rejected: RememberedFact[];
  duplicates: string[];
}

export interface UploadedDocument {
  id: string;
  filename: string;
  status: DocumentStatus;
  characterCount: number;
  createdAt: string;
}

export interface ProcessedDocument {
  id: string;
  filename: string;
  status: DocumentStatus;
  processedChunks: number;
  totalChunks: number;
}

export interface ProcessedFact {
  id: string;
  text: string;
  status: FactStatus;
  importance: number;
  confidence: number;
  reason: string | null;
}

export interface ProcessDocumentResult {
  document: ProcessedDocument;
  created: ProcessedFact[];
  duplicates: string[];
}

export interface SafeApiKey {
  id: string;
  name: string;
  scope: 'ask';
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface ApiKeyListResponse {
  items: SafeApiKey[];
}

export interface CreatedApiKey {
  apiKey: SafeApiKey;
  key: string;
}

export interface ApiKeyResponse {
  apiKey: SafeApiKey;
}
