export type CourseColor = 'indigo' | 'violet' | 'teal' | 'emerald' | 'amber' | 'rose';

export interface Course {
  id: string;
  userId: string;
  title: string;
  description: string;
  subject?: string;
  color: CourseColor;
  progress: number; // 0..100
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  version: number;
  baseVersion?: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export type DocumentFormat = 'pdf' | 'txt' | 'md';
export type DocumentProcessingStatus = 'queued' | 'extracting' | 'ready' | 'error';

export interface DocumentPageText {
  pageNumber: number;
  text: string;
}

export interface DocumentChapter {
  title: string;
  pageStart: number;
  pageEnd?: number;
}

export interface CourseDocument {
  id: string;
  userId: string;
  courseId: string;
  title: string;
  fileName: string;
  format: DocumentFormat;
  fileSize: number;
  pageCount: number;
  charCount: number;
  extractedText: string;
  pages?: DocumentPageText[];
  hasBinaryFile?: boolean;
  chapters: DocumentChapter[];
  status: DocumentProcessingStatus;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  version: number;
  baseVersion?: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export interface DocumentFile {
  id: string;
  userId: string;
  documentId: string;
  mimeType: string;
  data: ArrayBuffer;
  createdAt: number;
}

export interface DocumentChunk {
  id: string;
  userId: string;
  courseId: string;
  documentId: string;
  chunkIndex: number;
  pageNumber: number | null;
  sectionTitle?: string;
  text: string;
  embedding?: number[];
  embeddingModel?: string;
  createdAt: number;
}

export type SummaryKind =
  | 'quick'
  | 'detailed'
  | 'academic_notes'
  | 'exam_revision'
  | 'chapter'
  | 'definitions'
  | 'key_concepts'
  | 'formulas';

export interface CourseSummary {
  id: string;
  userId: string;
  courseId: string | null;
  documentId: string | null;
  title: string;
  kind: SummaryKind;
  content: string;
  pageReferences: number[];
  source: 'ON_DEVICE' | 'IN_CLOUD' | 'UNKNOWN';
  createdAt: number;
  updatedAt: number;
  version: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export type QuizQuestionType = 'mcq' | 'true_false' | 'short_answer' | 'conceptual';
export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  topic: string;
  pageRef?: number;
}

export interface Quiz {
  id: string;
  userId: string;
  courseId: string | null;
  documentId: string | null;
  title: string;
  difficulty: QuizDifficulty;
  questions: QuizQuestion[];
  timeLimitMinutes: number | null;
  createdAt: number;
  updatedAt: number;
  version: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export interface QuizAttempt {
  id: string;
  userId: string;
  quizId: string;
  courseId: string | null;
  quizTitle: string;
  score: number; // 0..100
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  weakTopics: string[];
  answers: Record<string, string>;
  completedAt: number;
  syncStatus: 'pending' | 'synced' | 'error';
}

export type FlashcardStatus = 'new' | 'learning' | 'learned';

export interface Flashcard {
  id: string;
  userId: string;
  courseId: string | null;
  documentId: string | null;
  front: string;
  back: string;
  topic: string;
  difficulty: QuizDifficulty;
  status: FlashcardStatus;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: number;
  lastReviewedAt: number | null;
  createdAt: number;
  updatedAt: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export interface FlashcardReview {
  id: string;
  userId: string;
  flashcardId: string;
  rating: 'difficult' | 'good' | 'easy';
  reviewedAt: number;
}

export interface StudyPlan {
  id: string;
  userId: string;
  courseId: string | null;
  title: string;
  examDate: string; // YYYY-MM-DD
  dailyHours: number;
  difficultTopics: string[];
  masteredTopics: string[];
  createdAt: number;
  updatedAt: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export type StudyActivityKind = 'reading' | 'flashcards' | 'quiz' | 'revision' | 'break';

export interface StudySession {
  id: string;
  userId: string;
  planId: string | null;
  courseId: string | null;
  courseName?: string;
  title: string;
  kind: StudyActivityKind;
  scheduledDate: string; // YYYY-MM-DD
  estimatedMinutes: number;
  completed: boolean;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
  syncStatus: 'pending' | 'synced' | 'error';
  deletedAt?: number;
}

export interface ChatConversation {
  id: string;
  userId: string;
  title: string;
  courseId: string | null;
  documentIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ChatCitation {
  documentId: string;
  documentTitle: string;
  pageNumber: number | null;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  citations: ChatCitation[];
  source?: 'ON_DEVICE' | 'IN_CLOUD' | 'UNKNOWN';
  createdAt: number;
}
