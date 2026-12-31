export interface QCRawQuestionEvent {
  questionId: string;
  materiaRaw: string;
  topicosRaw: string[];
  tags: string[];
  banca: string;
  ano?: number;
  orgao?: string;
  cargo?: string;
  resultado: 'ACERTO' | 'ERRO';
  enunciadoSnippet?: string;
  alternativaEscolhida?: string;
  timestamp: number;
}

export interface ExtensionConfig {
  serverUrl: string;
  userId: string;
  autoSync: boolean;
}

export interface QueueItem {
  id: string;
  data: QCRawQuestionEvent;
  attempts: number;
  createdAt: number;
}
