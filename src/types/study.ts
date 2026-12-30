export type SpecialtyId =
  | 'clinica_medica'
  | 'cirurgia_geral'
  | 'ginecologia_obstetricia'
  | 'pediatria'
  | 'preventiva';

export type DayOfWeek = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';

export type StudySessionMode = 'pomodoro' | 'cronometro' | 'manual';

export interface StudySession {
  id: string;
  specialty: SpecialtyId;
  mode: StudySessionMode;
  topic: string;
  durationSeconds: number;
  studyDate: string; // YYYY-MM-DD
}

export type ActiveTab =
  | 'painel'
  | 'aproveitamento'
  | 'questoes'
  | 'erros'
  | 'simulados'
  | 'flashcards'
  | 'pomodoro'
  | 'caderno'
  | 'cronograma';


export type DifficultyLevel = 'baixa' | 'media' | 'alta';

export interface SpecialtyMeta {
  id: SpecialtyId;
  label: string;
  shortLabel: string;
  weightPercent: number;
  accentColor: string;
}

export interface MedicalQuestion {
  id: string;
  institution: string;
  year: number;
  specialty: SpecialtyId;
  subarea: string;
  subtopic: string;
  difficulty: DifficultyLevel;
  vignette: string;
  options: string[];
  optionComments: string[];
  correctIndex: number;
  keyTakeaway: string;
  ownerId?: string;
  isShared?: boolean;
}

export interface CustomTopicBox {
  id: string;
  specialty: SpecialtyId;
  subarea: string;
  lessonTopic: string; // empty string '' when defining a subarea box only; non-empty for a lesson topic box
}

export interface QuestionPrefillContext {
  specialty: SpecialtyId;
  subarea?: string;
  subtopic?: string;
}

export interface QuestionAttempt {
  questionId: string;
  specialty: SpecialtyId;
  selectedIndex: number;
  isCorrect: boolean;
  flagged: boolean;
  attemptsCount: number;
  wrongCount: number;
  answeredDate: string; // YYYY-MM-DD
}

export type SM2Rating = 1 | 2 | 3 | 4; // 1: Errei, 2: Difícil, 3: Bom, 4: Fácil

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  specialty: SpecialtyId;
  subarea: string;
  topic: string;
  isCustom: boolean;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string; // YYYY-MM-DD
}

export type PerformanceTier = 'forte' | 'atencao' | 'prioridade';

export interface SimuladoBreakdownItem {
  specialty: SpecialtyId;
  label: string;
  shortLabel: string;
  total: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracyPercent: number;
  tier: PerformanceTier;
}

export interface SimuladoResult {
  id: string;
  title: string;
  specialtyFilter: SpecialtyId | 'todas';
  totalQuestions: number;
  correctCount: number;
  unansweredCount: number;
  accuracyPercent: number;
  timeLimitSeconds: number;
  durationSeconds: number;
  areaTotals: Record<SpecialtyId, number>;
  areaCorrects: Record<SpecialtyId, number>;
  status: 'completed';
  completedDate: string; // YYYY-MM-DD
}

export interface ClinicalNote {
  id: string;
  title: string;
  specialty: SpecialtyId;
  topic: string;
  content: string;
  highYieldPearl: string;
  updatedDate: string; // YYYY-MM-DD
}

export interface StudyTask {
  id: string;
  title: string;
  specialty: SpecialtyId;
  dayOfWeek: DayOfWeek;
  scheduledDate: string; // YYYY-MM-DD (2027 calendar)
  durationMinutes: number;
  completed: boolean;
}

export interface UserStudyProfile {
  targetSpecialty: string;
  targetExam: string;
  dailyQuestionGoal: number;
  examDate: string; // YYYY-MM-DD
}

export interface SpecialtyStat {
  specialty: SpecialtyId;
  label: string;
  shortLabel: string;
  totalBank: number;
  answered: number;
  correct: number;
  accuracyPercent: number;
}

export type StudyActivityType = 'question' | 'simulado' | 'flashcard';

export interface StudyActivityEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: StudyActivityType;
  specialty?: SpecialtyId;
  isCorrect?: boolean;
  scorePercent?: number;
  refId?: string;
}
