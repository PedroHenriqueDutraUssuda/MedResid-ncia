import type {
  ClinicalNote,
  CustomTopicBox,
  DayOfWeek,
  DifficultyLevel,
  Flashcard,
  MedicalQuestion,
  PerformanceTier,
  QuestionAttempt,
  SM2Rating,
  SimuladoBreakdownItem,
  SimuladoResult,
  SpecialtyId,
  SpecialtyMeta,
  SpecialtyStat,
  StudyActivityEntry,
  StudySession,
  StudySessionMode,
  StudyTask,
} from '../types/study';
import { DEFAULT_MEDICAL_CURRICULUM } from '../data/medicalCurriculum';

export const SPECIALTIES: SpecialtyMeta[] = [
  {
    id: 'clinica_medica',
    label: 'Clínica Médica',
    shortLabel: 'Clínica',
    weightPercent: 20,
    accentColor: '#EF4444',
  },
  {
    id: 'cirurgia_geral',
    label: 'Cirurgia Geral',
    shortLabel: 'Cirurgia',
    weightPercent: 20,
    accentColor: '#F97316',
  },
  {
    id: 'ginecologia_obstetricia',
    label: 'Ginecologia e Obstetrícia',
    shortLabel: 'GO',
    weightPercent: 20,
    accentColor: '#F43F5E',
  },
  {
    id: 'pediatria',
    label: 'Pediatria',
    shortLabel: 'Pediatria',
    weightPercent: 20,
    accentColor: '#F59E0B',
  },
  {
    id: 'preventiva',
    label: 'Medicina Preventiva e Social',
    shortLabel: 'Preventiva',
    weightPercent: 20,
    accentColor: '#38BDF8',
  },
];

export const SPECIALTY_MAP: Record<SpecialtyId, SpecialtyMeta> = SPECIALTIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SpecialtyId, SpecialtyMeta>,
);

export const VALID_SPECIALTY_IDS = new Set<SpecialtyId>(SPECIALTIES.map((s) => s.id));
export const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['baixa', 'media', 'alta']);

export const DAYS_OF_WEEK: { id: DayOfWeek; label: string; shortLabel: string }[] = [
  { id: 'seg', label: 'Segunda-feira', shortLabel: 'Seg' },
  { id: 'ter', label: 'Terça-feira', shortLabel: 'Ter' },
  { id: 'qua', label: 'Quarta-feira', shortLabel: 'Qua' },
  { id: 'qui', label: 'Quinta-feira', shortLabel: 'Qui' },
  { id: 'sex', label: 'Sexta-feira', shortLabel: 'Sex' },
  { id: 'sab', label: 'Sábado', shortLabel: 'Sáb' },
  { id: 'dom', label: 'Domingo', shortLabel: 'Dom' },
];

export const PLANNER_YEAR = 2027 as const;

export const WEEKDAY_SUN_FIRST = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export const MONTHS_PT_BR: { index: number; name: string; shortName: string }[] = [
  { index: 0, name: 'Janeiro', shortName: 'Jan' },
  { index: 1, name: 'Fevereiro', shortName: 'Fev' },
  { index: 2, name: 'Março', shortName: 'Mar' },
  { index: 3, name: 'Abril', shortName: 'Abr' },
  { index: 4, name: 'Maio', shortName: 'Mai' },
  { index: 5, name: 'Junho', shortName: 'Jun' },
  { index: 6, name: 'Julho', shortName: 'Jul' },
  { index: 7, name: 'Agosto', shortName: 'Ago' },
  { index: 8, name: 'Setembro', shortName: 'Set' },
  { index: 9, name: 'Outubro', shortName: 'Out' },
  { index: 10, name: 'Novembro', shortName: 'Nov' },
  { index: 11, name: 'Dezembro', shortName: 'Dez' },
];

const UTC_DAY_TO_ID: DayOfWeek[] = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const UTC_DAY_TO_LABEL = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;

export const LEGACY_DAY_TO_2027_DATE: Record<DayOfWeek, string> = {
  seg: '2027-01-04',
  ter: '2027-01-05',
  qua: '2027-01-06',
  qui: '2027-01-07',
  sex: '2027-01-08',
  sab: '2027-01-09',
  dom: '2027-01-10',
};

// Mirrors firebase-blueprint.json volumetric constraints verbatim
export const FIELD_LIMITS = {
  profileTargetSpecialtyMax: 80,
  profileTargetExamMax: 60,
  dailyGoalMin: 5,
  dailyGoalMax: 200,
  questionInstitutionMin: 2,
  questionInstitutionMax: 80,
  questionYearMin: 1990,
  questionYearMax: 2035,
  questionSubareaMin: 2,
  questionSubareaMax: 80,
  questionSubtopicMin: 2,
  questionSubtopicMax: 100,
  questionVignetteMin: 10,
  questionVignetteMax: 4000,
  questionOptionMin: 1,
  questionOptionMax: 600,
  questionCommentMin: 3,
  questionCommentMax: 1200,
  questionTakeawayMax: 500,
  flashcardFrontMin: 3,
  flashcardFrontMax: 400,
  flashcardBackMin: 3,
  flashcardBackMax: 1000,
  flashcardSubareaMin: 2,
  flashcardSubareaMax: 80,
  flashcardTopicMin: 2,
  flashcardTopicMax: 100,
  noteTitleMin: 3,
  noteTitleMax: 120,
  noteTopicMin: 2,
  noteTopicMax: 80,
  noteContentMin: 5,
  noteContentMax: 3000,
  notePearlMax: 300,
  taskTitleMin: 3,
  taskTitleMax: 120,
  taskDurationMin: 15,
  taskDurationMax: 480,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysUntilDate(targetDateStr: string, todayStr: string = getLocalDateString()): number {
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [cy, cm, cd] = todayStr.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const todayMs = Date.UTC(cy, cm - 1, cd);
  return Math.max(0, Math.round((targetMs - todayMs) / 86_400_000));
}

export function isCardDue(
  card: Pick<Flashcard, 'nextReviewDate'>,
  todayStr: string = getLocalDateString(),
): boolean {
  return card.nextReviewDate <= todayStr;
}

export interface SM2Result {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string;
}

/**
 * Pure SM-2 spaced repetition transition tailored for medical board review.
 * Ratings: 1 (Errei), 2 (Difícil), 3 (Bom), 4 (Fácil)
 */
export function calculateNextSM2Review(
  current: Pick<Flashcard, 'easeFactor' | 'intervalDays' | 'repetitions'>,
  rating: SM2Rating,
  todayStr: string = getLocalDateString(),
): SM2Result {
  let easeFactor = Math.max(1.3, current.easeFactor);
  let intervalDays = current.intervalDays;
  let repetitions = current.repetitions;

  if (rating === 1) {
    repetitions = 0;
    intervalDays = 1;
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
  } else if (rating === 2) {
    repetitions = repetitions + 1;
    intervalDays = repetitions === 1 ? 1 : Math.max(2, Math.round(intervalDays * 1.2));
    easeFactor = Math.max(1.3, Number((easeFactor - 0.14).toFixed(2)));
  } else if (rating === 3) {
    repetitions = repetitions + 1;
    if (repetitions === 1) {
      intervalDays = 1;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor);
    }
    easeFactor = Math.max(1.3, Number(easeFactor.toFixed(2)));
  } else {
    repetitions = repetitions + 1;
    if (repetitions === 1) {
      intervalDays = 4;
    } else if (repetitions === 2) {
      intervalDays = 10;
    } else {
      intervalDays = Math.round(intervalDays * easeFactor * 1.3);
    }
    easeFactor = Math.min(3.0, Number((easeFactor + 0.15).toFixed(2)));
  }

  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewDate: addDaysToDateString(todayStr, intervalDays),
  };
}

export function formatIntervalLabel(days: number): string {
  if (days <= 1) return '1 dia';
  if (days < 30) return `${days} dias`;
  const months = Math.round(days / 30);
  return months === 1 ? '1 mês' : `${months} meses`;
}

export function getAvailableYears(questions: MedicalQuestion[]): number[] {
  const unique = new Set<number>();
  for (const q of questions) {
    unique.add(q.year);
  }
  return Array.from(unique).sort((a, b) => b - a);
}

export function getAvailableInstitutions(questions: MedicalQuestion[]): string[] {
  const unique = new Set<string>();
  for (const q of questions) {
    if (q.institution.trim()) {
      unique.add(q.institution.trim());
    }
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function isAttemptAnswered(attempt?: QuestionAttempt): boolean {
  return Boolean(attempt && attempt.attemptsCount > 0 && attempt.selectedIndex >= 0);
}

export function isQuestionPendingError(attempt?: QuestionAttempt): boolean {
  return Boolean(isAttemptAnswered(attempt) && attempt && !attempt.isCorrect);
}

export function isQuestionMasteredError(attempt?: QuestionAttempt): boolean {
  return Boolean(
    isAttemptAnswered(attempt) &&
      attempt &&
      attempt.isCorrect &&
      (attempt.wrongCount ?? 0) > 0,
  );
}

export function calculateSpecialtyStats(
  questions: MedicalQuestion[],
  attemptsMap: Record<string, QuestionAttempt>,
): SpecialtyStat[] {
  return SPECIALTIES.map((spec) => {
    const specQuestions = questions.filter((q) => q.specialty === spec.id);
    let answered = 0;
    let correct = 0;

    for (const q of specQuestions) {
      const attempt = attemptsMap[q.id];
      if (isAttemptAnswered(attempt)) {
        answered += 1;
        if (attempt.isCorrect) {
          correct += 1;
        }
      }
    }

    const accuracyPercent = answered > 0 ? Math.round((correct / answered) * 100) : 0;

    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      totalBank: specQuestions.length,
      answered,
      correct,
      accuracyPercent,
    };
  });
}

export function calculateOverallStats(
  questions: MedicalQuestion[],
  attemptsMap: Record<string, QuestionAttempt>,
  todayStr: string = getLocalDateString(),
) {
  const validIds = new Set(questions.map((q) => q.id));
  const validAttempts = Object.values(attemptsMap).filter((a) => validIds.has(a.questionId));
  const answeredAttempts = validAttempts.filter((a) => isAttemptAnswered(a));
  const totalAnswered = answeredAttempts.length;
  const totalCorrect = answeredAttempts.filter((a) => a.isCorrect).length;
  const totalIncorrect = totalAnswered - totalCorrect;
  const totalFlagged = validAttempts.filter((a) => a.flagged).length;
  const answeredToday = answeredAttempts.filter((a) => a.answeredDate === todayStr).length;
  const accuracyPercent = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const coveragePercent =
    questions.length > 0 ? Math.round((totalAnswered / questions.length) * 100) : 0;

  return {
    totalQuestions: questions.length,
    totalAnswered,
    totalCorrect,
    totalIncorrect,
    totalFlagged,
    answeredToday,
    accuracyPercent,
    coveragePercent,
  };
}

export interface StreakDayEntry {
  dateStr: string;
  shortWeekday: string;
  dayNumber: number;
  active: boolean;
  isToday: boolean;
}

export interface QuestionStreakSummary {
  currentStreak: number;
  bestStreak: number;
  answeredToday: boolean;
  streakAtRisk: boolean;
  totalActiveDays: number;
  last7Days: StreakDayEntry[];
}

/**
 * Computes consecutive days ("foguinhos") where the user answered at least one question
 * across Banco de Questões, Caderno de Erros, or Simulados Cronometrados.
 */
export function calculateQuestionStreak(
  attemptsMap: Record<string, QuestionAttempt>,
  simulados: SimuladoResult[] = [],
  extraActivityDates: string[] = [],
  todayStr: string = getLocalDateString(),
): QuestionStreakSummary {
  const activeDates = new Set<string>();

  for (const attempt of Object.values(attemptsMap)) {
    if (isAttemptAnswered(attempt) && DATE_PATTERN.test(attempt.answeredDate)) {
      activeDates.add(attempt.answeredDate);
    }
  }

  for (const sim of simulados) {
    const answeredInSim = Math.max(0, sim.totalQuestions - (sim.unansweredCount ?? 0));
    if (answeredInSim > 0 && DATE_PATTERN.test(sim.completedDate)) {
      activeDates.add(sim.completedDate);
    }
  }

  for (const d of extraActivityDates) {
    if (DATE_PATTERN.test(d)) {
      activeDates.add(d);
    }
  }

  const answeredToday = activeDates.has(todayStr);
  const yesterdayStr = addDaysToDateString(todayStr, -1);

  let currentStreak = 0;
  let streakAtRisk = false;

  if (answeredToday) {
    let cursor = todayStr;
    while (activeDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateString(cursor, -1);
    }
  } else if (activeDates.has(yesterdayStr)) {
    streakAtRisk = true;
    let cursor = yesterdayStr;
    while (activeDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateString(cursor, -1);
    }
  }

  const sortedDates = Array.from(activeDates).sort();
  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const d of sortedDates) {
    if (prevDate && addDaysToDateString(prevDate, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) {
      bestStreak = run;
    }
    prevDate = d;
  }

  const last7Days: StreakDayEntry[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dateStr = addDaysToDateString(todayStr, offset);
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    last7Days.push({
      dateStr,
      shortWeekday: WEEKDAY_SUN_FIRST[utcDay] ?? 'Dom',
      dayNumber: d,
      active: activeDates.has(dateStr),
      isToday: offset === 0,
    });
  }

  return {
    currentStreak,
    bestStreak,
    answeredToday,
    streakAtRisk,
    totalActiveDays: activeDates.size,
    last7Days,
  };
}

export interface SpecialtyPeriodMetric {
  answered: number;
  correct: number;
  incorrect: number;
  accuracyPercent: number;
}

export interface PeriodMetrics {
  questionsAnswered: number;
  correct: number;
  incorrect: number;
  accuracyPercent: number;
  simuladosCount: number;
  avgSimuladoScore: number | null;
  flashcardReviews: number;
  activeDays: number;
  bySpecialty: Record<SpecialtyId, SpecialtyPeriodMetric>;
}

export interface MonthlyPerformanceRow {
  year: number;
  monthIndex: number;
  monthName: string;
  shortName: string;
  metrics: PeriodMetrics;
}

export interface YearlyPerformanceSummary {
  year: number;
  metrics: PeriodMetrics;
  months: MonthlyPerformanceRow[];
}

export interface DashboardPeriodStats {
  week: PeriodMetrics;
  month: PeriodMetrics;
  weekStart: string;
  weekEnd: string;
  monthName: string;
  year: number;
}

export interface YearlyPerformanceAnalytics {
  availableYears: number[];
  byYear: Record<number, YearlyPerformanceSummary>;
  allTime: PeriodMetrics;
}

/**
 * Returns the Monday..Sunday calendar week bounds (YYYY-MM-DD) containing `todayStr`.
 */
export function getWeekBoundsForDate(todayStr: string = getLocalDateString()): {
  start: string;
  end: string;
} {
  const safeToday = DATE_PATTERN.test(todayStr) ? todayStr : getLocalDateString();
  const [y, m, d] = safeToday.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const start = addDaysToDateString(safeToday, offsetToMonday);
  const end = addDaysToDateString(start, 6);
  return { start, end };
}

function createEmptyBySpecialtyMetrics(): Record<SpecialtyId, SpecialtyPeriodMetric> {
  return {
    clinica_medica: { answered: 0, correct: 0, incorrect: 0, accuracyPercent: 0 },
    cirurgia_geral: { answered: 0, correct: 0, incorrect: 0, accuracyPercent: 0 },
    ginecologia_obstetricia: { answered: 0, correct: 0, incorrect: 0, accuracyPercent: 0 },
    pediatria: { answered: 0, correct: 0, incorrect: 0, accuracyPercent: 0 },
    preventiva: { answered: 0, correct: 0, incorrect: 0, accuracyPercent: 0 },
  };
}

/**
 * Combines explicit append-only activityLog entries with any pre-existing historical
 * attempts or simulados that were recorded before activityLog existed (without double-counting).
 */
export function normalizeStudyEvents(
  activityLog: StudyActivityEntry[] = [],
  attemptsMap: Record<string, QuestionAttempt> = {},
  simulados: SimuladoResult[] = [],
): StudyActivityEntry[] {
  const validLog = activityLog.filter((e) => DATE_PATTERN.test(e.date));
  const loggedQuestionKeys = new Set<string>();
  const loggedSimuladoIds = new Set<string>();

  for (const e of validLog) {
    if (e.type === 'question' && e.refId) {
      loggedQuestionKeys.add(`${e.refId}::${e.date}`);
    } else if (e.type === 'simulado' && e.refId) {
      loggedSimuladoIds.add(e.refId);
    }
  }

  const synthetic: StudyActivityEntry[] = [];

  for (const attempt of Object.values(attemptsMap)) {
    if (!isAttemptAnswered(attempt) || !DATE_PATTERN.test(attempt.answeredDate)) continue;
    const key = `${attempt.questionId}::${attempt.answeredDate}`;
    if (!loggedQuestionKeys.has(key)) {
      synthetic.push({
        id: `legacy-q-${attempt.questionId}-${attempt.answeredDate}`,
        date: attempt.answeredDate,
        type: 'question',
        specialty: attempt.specialty,
        isCorrect: attempt.isCorrect,
        refId: attempt.questionId,
      });
    }
  }

  for (const sim of simulados) {
    if (!DATE_PATTERN.test(sim.completedDate)) continue;
    if (!loggedSimuladoIds.has(sim.id)) {
      synthetic.push({
        id: `legacy-sim-${sim.id}`,
        date: sim.completedDate,
        type: 'simulado',
        scorePercent: sim.accuracyPercent,
        refId: sim.id,
      });
    }
  }

  return [...validLog, ...synthetic];
}

export function aggregatePeriodMetrics(events: StudyActivityEntry[]): PeriodMetrics {
  let questionsAnswered = 0;
  let correct = 0;
  let incorrect = 0;
  let simuladosCount = 0;
  let simuladoScoreSum = 0;
  let flashcardReviews = 0;
  const activeDateSet = new Set<string>();
  const bySpecialty = createEmptyBySpecialtyMetrics();

  for (const ev of events) {
    if (DATE_PATTERN.test(ev.date)) {
      activeDateSet.add(ev.date);
    }
    if (ev.type === 'question') {
      questionsAnswered += 1;
      if (ev.isCorrect) {
        correct += 1;
      } else {
        incorrect += 1;
      }
      if (ev.specialty && VALID_SPECIALTY_IDS.has(ev.specialty)) {
        const bucket = bySpecialty[ev.specialty];
        bucket.answered += 1;
        if (ev.isCorrect) bucket.correct += 1;
        else bucket.incorrect += 1;
      }
    } else if (ev.type === 'simulado') {
      simuladosCount += 1;
      simuladoScoreSum += Number(ev.scorePercent ?? 0);
    } else if (ev.type === 'flashcard') {
      flashcardReviews += 1;
    }
  }

  for (const spec of SPECIALTIES) {
    const b = bySpecialty[spec.id];
    b.accuracyPercent = b.answered > 0 ? Math.round((b.correct / b.answered) * 100) : 0;
  }

  return {
    questionsAnswered,
    correct,
    incorrect,
    accuracyPercent: questionsAnswered > 0 ? Math.round((correct / questionsAnswered) * 100) : 0,
    simuladosCount,
    avgSimuladoScore:
      simuladosCount > 0 ? Math.round(simuladoScoreSum / simuladosCount) : null,
    flashcardReviews,
    activeDays: activeDateSet.size,
    bySpecialty,
  };
}

export function calculateDashboardPeriodStats(
  activityLog: StudyActivityEntry[] = [],
  attemptsMap: Record<string, QuestionAttempt> = {},
  simulados: SimuladoResult[] = [],
  todayStr: string = getLocalDateString(),
): DashboardPeriodStats {
  const events = normalizeStudyEvents(activityLog, attemptsMap, simulados);
  const { start: weekStart, end: weekEnd } = getWeekBoundsForDate(todayStr);
  const year = Number(todayStr.slice(0, 4)) || PLANNER_YEAR;
  const monthIndex = Math.min(11, Math.max(0, (Number(todayStr.slice(5, 7)) || 1) - 1));
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;

  const weekEvents = events.filter((e) => e.date >= weekStart && e.date <= weekEnd);
  const monthEvents = events.filter((e) => e.date.startsWith(monthPrefix));

  return {
    week: aggregatePeriodMetrics(weekEvents),
    month: aggregatePeriodMetrics(monthEvents),
    weekStart,
    weekEnd,
    monthName: MONTHS_PT_BR[monthIndex]?.name ?? 'Mês atual',
    year,
  };
}

export function buildYearlyPerformanceAnalytics(
  activityLog: StudyActivityEntry[] = [],
  attemptsMap: Record<string, QuestionAttempt> = {},
  simulados: SimuladoResult[] = [],
  todayStr: string = getLocalDateString(),
): YearlyPerformanceAnalytics {
  const events = normalizeStudyEvents(activityLog, attemptsMap, simulados);
  const currentYear = Number(todayStr.slice(0, 4)) || 2026;

  const yearSet = new Set<number>([currentYear, PLANNER_YEAR]);
  for (const ev of events) {
    const y = Number(ev.date.slice(0, 4));
    if (Number.isInteger(y) && y >= 2020 && y <= 2035) {
      yearSet.add(y);
    }
  }

  const availableYears = Array.from(yearSet).sort((a, b) => b - a);
  const byYear: Record<number, YearlyPerformanceSummary> = {};

  for (const year of availableYears) {
    const yearPrefix = `${year}-`;
    const yearEvents = events.filter((e) => e.date.startsWith(yearPrefix));
    const months: MonthlyPerformanceRow[] = MONTHS_PT_BR.map((m) => {
      const mPrefix = `${year}-${String(m.index + 1).padStart(2, '0')}-`;
      const mEvents = yearEvents.filter((e) => e.date.startsWith(mPrefix));
      return {
        year,
        monthIndex: m.index,
        monthName: m.name,
        shortName: m.shortName,
        metrics: aggregatePeriodMetrics(mEvents),
      };
    });

    byYear[year] = {
      year,
      metrics: aggregatePeriodMetrics(yearEvents),
      months,
    };
  }

  return {
    availableYears,
    byYear,
    allTime: aggregatePeriodMetrics(events),
  };
}

export interface QuestionsChartPoint {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  correct: number;
  incorrect: number;
  accuracyPercent: number;
  monthIndex?: number;
  year?: number;
}

export interface QuestionsChartSeries {
  mode: 'mensal' | 'anual';
  points: QuestionsChartPoint[];
  maxValue: number;
  yAxisMax: number;
  yTicks: number[];
  totalQuestions: number;
  peakPoint: QuestionsChartPoint | null;
}

function computeNiceChartCeiling(maxValue: number): number {
  if (maxValue <= 4) return 4;
  const rawStep = maxValue / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceStep = 1;
  if (normalized <= 1) niceStep = 1;
  else if (normalized <= 2) niceStep = 2;
  else if (normalized <= 2.5) niceStep = 2.5;
  else if (normalized <= 5) niceStep = 5;
  else niceStep = 10;
  return Math.ceil(niceStep * magnitude) * 4;
}

/**
 * Builds chronological chart data for "Número de Questões × Mês" or "Número de Questões × Ano"
 * with clean integer Y-axis ticks.
 */
export function buildQuestionsChartSeries(
  analytics: YearlyPerformanceAnalytics,
  mode: 'mensal' | 'anual',
  selectedYear: number,
): QuestionsChartSeries {
  let points: QuestionsChartPoint[] = [];

  if (mode === 'mensal') {
    const yearSummary =
      analytics.byYear[selectedYear] ?? analytics.byYear[analytics.availableYears[0]];
    if (yearSummary) {
      points = yearSummary.months.map((row) => ({
        key: `${yearSummary.year}-${row.monthIndex}`,
        label: row.shortName,
        fullLabel: `${row.monthName} de ${yearSummary.year}`,
        total: row.metrics.questionsAnswered,
        correct: row.metrics.correct,
        incorrect: row.metrics.incorrect,
        accuracyPercent: row.metrics.accuracyPercent,
        monthIndex: row.monthIndex,
        year: yearSummary.year,
      }));
    }
  } else {
    const sortedYearsAsc = [...analytics.availableYears].sort((a, b) => a - b);
    points = sortedYearsAsc.map((year) => {
      const m = analytics.byYear[year]?.metrics;
      return {
        key: String(year),
        label: String(year),
        fullLabel: `Ano ${year}`,
        total: m?.questionsAnswered ?? 0,
        correct: m?.correct ?? 0,
        incorrect: m?.incorrect ?? 0,
        accuracyPercent: m?.accuracyPercent ?? 0,
        year,
      };
    });
  }

  const maxValue = points.reduce((max, p) => Math.max(max, p.total), 0);
  const yAxisMax = computeNiceChartCeiling(maxValue);
  const step = yAxisMax / 4;
  const yTicks = [0, step, step * 2, step * 3, yAxisMax];
  const totalQuestions = points.reduce((sum, p) => sum + p.total, 0);
  const peakPoint =
    maxValue > 0
      ? points.reduce<QuestionsChartPoint | null>(
          (best, p) => (!best || p.total > best.total ? p : best),
          null,
        )
      : null;

  return {
    mode,
    points,
    maxValue,
    yAxisMax,
    yTicks,
    totalQuestions,
    peakPoint,
  };
}

export interface ErrorAreaSummary {
  specialty: SpecialtyId;
  label: string;
  shortLabel: string;
  accentColor: string;
  pendingQuestions: MedicalQuestion[];
  masteredQuestions: MedicalQuestion[];
  pendingCount: number;
  masteredCount: number;
  totalEverMissed: number;
  recoveryPercent: number;
  affectedSubareas: string[];
}

export interface ErrorNotebookSummary {
  areas: ErrorAreaSummary[];
  totalPending: number;
  totalMastered: number;
  totalEverMissed: number;
  recoveryPercent: number;
  worstArea: ErrorAreaSummary | null;
}

export function buildErrorNotebookSummary(
  questions: MedicalQuestion[],
  attemptsMap: Record<string, QuestionAttempt>,
): ErrorNotebookSummary {
  const sortErrorQuestions = (list: MedicalQuestion[]) =>
    [...list].sort((a, b) => {
      const attA = attemptsMap[a.id];
      const attB = attemptsMap[b.id];
      const dateCmp = (attB?.answeredDate ?? '').localeCompare(attA?.answeredDate ?? '');
      if (dateCmp !== 0) return dateCmp;
      const wrongCmp = (attB?.wrongCount ?? 0) - (attA?.wrongCount ?? 0);
      if (wrongCmp !== 0) return wrongCmp;
      return b.year - a.year;
    });

  const areas: ErrorAreaSummary[] = SPECIALTIES.map((spec) => {
    const specQuestions = questions.filter((q) => q.specialty === spec.id);
    const pendingQuestions = sortErrorQuestions(
      specQuestions.filter((q) => isQuestionPendingError(attemptsMap[q.id])),
    );
    const masteredQuestions = sortErrorQuestions(
      specQuestions.filter((q) => isQuestionMasteredError(attemptsMap[q.id])),
    );

    const pendingCount = pendingQuestions.length;
    const masteredCount = masteredQuestions.length;
    const totalEverMissed = pendingCount + masteredCount;
    const recoveryPercent =
      totalEverMissed > 0 ? Math.round((masteredCount / totalEverMissed) * 100) : 0;

    const subareaSet = new Set<string>();
    for (const q of pendingQuestions) {
      subareaSet.add(resolveQuestionSubarea(q));
    }
    const affectedSubareas = Array.from(subareaSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      accentColor: spec.accentColor,
      pendingQuestions,
      masteredQuestions,
      pendingCount,
      masteredCount,
      totalEverMissed,
      recoveryPercent,
      affectedSubareas,
    };
  });

  const totalPending = areas.reduce((sum, a) => sum + a.pendingCount, 0);
  const totalMastered = areas.reduce((sum, a) => sum + a.masteredCount, 0);
  const totalEverMissed = totalPending + totalMastered;
  const recoveryPercent =
    totalEverMissed > 0 ? Math.round((totalMastered / totalEverMissed) * 100) : 0;

  const areasWithPending = areas.filter((a) => a.pendingCount > 0);
  const worstArea =
    areasWithPending.length > 0
      ? [...areasWithPending].sort((a, b) => b.pendingCount - a.pendingCount)[0]
      : null;

  return {
    areas,
    totalPending,
    totalMastered,
    totalEverMissed,
    recoveryPercent,
    worstArea,
  };
}

export function getWeakestSpecialty(stats: SpecialtyStat[]): SpecialtyStat | null {
  const attempted = stats.filter((s) => s.answered > 0);
  if (attempted.length === 0) return null;
  return [...attempted].sort((a, b) => {
    if (a.accuracyPercent !== b.accuracyPercent) {
      return a.accuracyPercent - b.accuracyPercent;
    }
    return b.answered - a.answered;
  })[0];
}

export function normalizeTopicKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function resolveQuestionSubarea(
  q: Pick<MedicalQuestion, 'subarea' | 'subtopic'>,
): string {
  const direct = (q.subarea ?? '').trim();
  if (direct.length >= FIELD_LIMITS.questionSubareaMin) {
    return direct;
  }
  const rawTopic = (q.subtopic ?? '').trim();
  if (rawTopic.includes('·')) {
    const prefix = rawTopic.split('·')[0].trim();
    if (prefix.length >= FIELD_LIMITS.questionSubareaMin) return prefix;
  }
  return 'Geral';
}

export function resolveQuestionLessonTopic(
  q: Pick<MedicalQuestion, 'subarea' | 'subtopic'>,
): string {
  const rawTopic = (q.subtopic ?? '').trim();
  if (!(q.subarea ?? '').trim() && rawTopic.includes('·')) {
    const parts = rawTopic.split('·').slice(1).join('·').trim();
    if (parts.length >= FIELD_LIMITS.questionSubtopicMin) return parts;
  }
  return rawTopic || 'Tema Geral';
}

export interface LessonTopicBoxStats {
  name: string;
  key: string;
  specialty: SpecialtyId;
  subarea: string;
  totalQuestions: number;
  answered: number;
  correct: number;
  accuracyPercent: number;
  isCustom: boolean;
  customBoxId?: string;
}

export interface SubareaBoxStats {
  name: string;
  key: string;
  description: string;
  specialty: SpecialtyId;
  lessonTopics: LessonTopicBoxStats[];
  totalQuestions: number;
  answered: number;
  correct: number;
  accuracyPercent: number;
  isCustom: boolean;
  customBoxId?: string;
}

export interface AreaBoxStats {
  specialty: SpecialtyId;
  label: string;
  shortLabel: string;
  accentColor: string;
  subareas: SubareaBoxStats[];
  totalSubareas: number;
  totalLessonTopics: number;
  totalQuestions: number;
  answered: number;
  correct: number;
  accuracyPercent: number;
}

/**
 * Builds the 3-level drill-down box hierarchy:
 * Grande Área -> Subárea -> Tema da Aula,
 * merging default medical curriculum, user-created custom boxes, and questions.
 */
export function buildBankHierarchy(
  questions: MedicalQuestion[],
  attemptsMap: Record<string, QuestionAttempt>,
  customTopics: CustomTopicBox[] = [],
): AreaBoxStats[] {
  return SPECIALTIES.map((spec) => {
    const subareaMap = new Map<
      string,
      {
        name: string;
        description: string;
        isCustom: boolean;
        customBoxId?: string;
        topics: Map<
          string,
          {
            name: string;
            isCustom: boolean;
            customBoxId?: string;
            totalQuestions: number;
            answered: number;
            correct: number;
          }
        >;
      }
    >();

    const ensureSubarea = (
      name: string,
      description: string,
      isCustom: boolean,
      customBoxId?: string,
    ) => {
      const cleanName = name.trim();
      const key = normalizeTopicKey(cleanName);
      let entry = subareaMap.get(key);
      if (!entry) {
        entry = {
          name: cleanName,
          description,
          isCustom,
          customBoxId,
          topics: new Map(),
        };
        subareaMap.set(key, entry);
      } else if (customBoxId && !entry.customBoxId && entry.isCustom) {
        entry.customBoxId = customBoxId;
      }
      return entry;
    };

    const ensureLessonTopic = (
      subareaEntry: NonNullable<ReturnType<typeof subareaMap.get>>,
      topicName: string,
      isCustom: boolean,
      customBoxId?: string,
    ) => {
      const cleanTopic = topicName.trim();
      const tKey = normalizeTopicKey(cleanTopic);
      let topicEntry = subareaEntry.topics.get(tKey);
      if (!topicEntry) {
        topicEntry = {
          name: cleanTopic,
          isCustom,
          customBoxId,
          totalQuestions: 0,
          answered: 0,
          correct: 0,
        };
        subareaEntry.topics.set(tKey, topicEntry);
      } else if (customBoxId && !topicEntry.customBoxId && topicEntry.isCustom) {
        topicEntry.customBoxId = customBoxId;
      }
      return topicEntry;
    };

    // 1. Seed default curated curriculum
    const defaultSubs = DEFAULT_MEDICAL_CURRICULUM[spec.id] ?? [];
    for (const def of defaultSubs) {
      const subEntry = ensureSubarea(def.name, def.description, false);
      for (const topic of def.lessonTopics) {
        ensureLessonTopic(subEntry, topic, false);
      }
    }

    // 2. Merge user-created custom subarea & lesson topic boxes
    for (const box of customTopics) {
      if (box.specialty !== spec.id) continue;
      const subName = box.subarea.trim();
      if (!subName) continue;
      const isSubareaOnly = box.lessonTopic.trim().length === 0;
      const subEntry = ensureSubarea(
        subName,
        'Subárea personalizada criada por você',
        true,
        isSubareaOnly ? box.id : undefined,
      );
      if (!isSubareaOnly) {
        ensureLessonTopic(subEntry, box.lessonTopic, true, box.id);
      }
    }

    // 3. Tally questions & attempts across the 3 levels
    const specQuestions = questions.filter((q) => q.specialty === spec.id);
    for (const q of specQuestions) {
      const subName = resolveQuestionSubarea(q);
      const topicName = resolveQuestionLessonTopic(q);
      // If a subarea or lesson topic is not part of the default seeded curriculum,
      // treat it as user-added (isCustom: true) so it can be cleanly removed.
      const subEntry = ensureSubarea(subName, 'Questões cadastradas nesta subárea', true);
      const topicEntry = ensureLessonTopic(subEntry, topicName, true);
      topicEntry.totalQuestions += 1;
      const attempt = attemptsMap[q.id];
      if (attempt) {
        topicEntry.answered += 1;
        if (attempt.isCorrect) {
          topicEntry.correct += 1;
        }
      }
    }

    // 4. Flatten to typed stats
    const subareas: SubareaBoxStats[] = Array.from(subareaMap.entries()).map(([sKey, sub]) => {
      const lessonTopics: LessonTopicBoxStats[] = Array.from(sub.topics.entries()).map(
        ([tKey, topic]) => ({
          name: topic.name,
          key: tKey,
          specialty: spec.id,
          subarea: sub.name,
          totalQuestions: topic.totalQuestions,
          answered: topic.answered,
          correct: topic.correct,
          accuracyPercent:
            topic.answered > 0 ? Math.round((topic.correct / topic.answered) * 100) : 0,
          isCustom: topic.isCustom,
          customBoxId: topic.customBoxId,
        }),
      );

      const totalQuestions = lessonTopics.reduce((sum, t) => sum + t.totalQuestions, 0);
      const answered = lessonTopics.reduce((sum, t) => sum + t.answered, 0);
      const correct = lessonTopics.reduce((sum, t) => sum + t.correct, 0);

      return {
        name: sub.name,
        key: sKey,
        description: sub.description,
        specialty: spec.id,
        lessonTopics,
        totalQuestions,
        answered,
        correct,
        accuracyPercent: answered > 0 ? Math.round((correct / answered) * 100) : 0,
        isCustom: sub.isCustom,
        customBoxId: sub.customBoxId,
      };
    });

    const totalQuestions = subareas.reduce((sum, s) => sum + s.totalQuestions, 0);
    const answered = subareas.reduce((sum, s) => sum + s.answered, 0);
    const correct = subareas.reduce((sum, s) => sum + s.correct, 0);
    const totalLessonTopics = subareas.reduce((sum, s) => sum + s.lessonTopics.length, 0);

    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      accentColor: spec.accentColor,
      subareas,
      totalSubareas: subareas.length,
      totalLessonTopics,
      totalQuestions,
      answered,
      correct,
      accuracyPercent: answered > 0 ? Math.round((correct / answered) * 100) : 0,
    };
  });
}

export function getSubareasForSpecialty(
  specialty: SpecialtyId,
  questions: MedicalQuestion[] = [],
  customTopics: CustomTopicBox[] = [],
): string[] {
  const seen = new Map<string, string>();
  for (const def of DEFAULT_MEDICAL_CURRICULUM[specialty] ?? []) {
    seen.set(normalizeTopicKey(def.name), def.name);
  }
  for (const box of customTopics) {
    if (box.specialty === specialty && box.subarea.trim()) {
      const key = normalizeTopicKey(box.subarea);
      if (!seen.has(key)) seen.set(key, box.subarea.trim());
    }
  }
  for (const q of questions) {
    if (q.specialty === specialty) {
      const sub = resolveQuestionSubarea(q);
      const key = normalizeTopicKey(sub);
      if (!seen.has(key)) seen.set(key, sub);
    }
  }
  return Array.from(seen.values());
}

export function getLessonTopicsForSubarea(
  specialty: SpecialtyId,
  subarea: string,
  questions: MedicalQuestion[] = [],
  customTopics: CustomTopicBox[] = [],
): string[] {
  const targetSubKey = normalizeTopicKey(subarea);
  if (!targetSubKey) return [];
  const seen = new Map<string, string>();

  const defaultSub = (DEFAULT_MEDICAL_CURRICULUM[specialty] ?? []).find(
    (s) => normalizeTopicKey(s.name) === targetSubKey,
  );
  if (defaultSub) {
    for (const topic of defaultSub.lessonTopics) {
      seen.set(normalizeTopicKey(topic), topic);
    }
  }

  for (const box of customTopics) {
    if (
      box.specialty === specialty &&
      normalizeTopicKey(box.subarea) === targetSubKey &&
      box.lessonTopic.trim()
    ) {
      const key = normalizeTopicKey(box.lessonTopic);
      if (!seen.has(key)) seen.set(key, box.lessonTopic.trim());
    }
  }

  for (const q of questions) {
    if (
      q.specialty === specialty &&
      normalizeTopicKey(resolveQuestionSubarea(q)) === targetSubKey
    ) {
      const topic = resolveQuestionLessonTopic(q);
      const key = normalizeTopicKey(topic);
      if (!seen.has(key)) seen.set(key, topic);
    }
  }

  return Array.from(seen.values());
}

export function resolveFlashcardSubarea(
  card: Pick<Flashcard, 'specialty' | 'topic'> & { subarea?: string },
): string {
  const direct = (card.subarea ?? '').trim();
  if (direct.length >= FIELD_LIMITS.flashcardSubareaMin) {
    return direct;
  }

  const rawTopic = (card.topic ?? '').trim();
  const normalizedTopic = normalizeTopicKey(rawTopic);

  // Match against curated subareas for the specialty (backwards compatibility for legacy cards)
  const defaultSubs = DEFAULT_MEDICAL_CURRICULUM[card.specialty] ?? [];
  for (const sub of defaultSubs) {
    if (normalizeTopicKey(sub.name) === normalizedTopic) {
      return sub.name;
    }
    if (sub.lessonTopics.some((lesson) => normalizeTopicKey(lesson) === normalizedTopic)) {
      return sub.name;
    }
  }

  if (rawTopic.includes('·')) {
    const prefix = rawTopic.split('·')[0].trim();
    if (prefix.length >= FIELD_LIMITS.flashcardSubareaMin) {
      const matched = defaultSubs.find((s) =>
        normalizeTopicKey(s.name).includes(normalizeTopicKey(prefix)),
      );
      return matched ? matched.name : prefix;
    }
  }

  if (normalizedTopic.length >= 2) {
    const partialMatch = defaultSubs.find((s) =>
      normalizeTopicKey(s.name).includes(normalizedTopic),
    );
    if (partialMatch) return partialMatch.name;
  }

  return 'Geral';
}

export function resolveFlashcardLessonTopic(
  card: Pick<Flashcard, 'specialty' | 'topic'> & { subarea?: string },
): string {
  const rawTopic = (card.topic ?? '').trim();
  if (!(card.subarea ?? '').trim() && rawTopic.includes('·')) {
    const parts = rawTopic.split('·').slice(1).join('·').trim();
    if (parts.length >= FIELD_LIMITS.flashcardTopicMin) return parts;
  }
  return rawTopic || 'Tema Geral';
}

export interface FlashcardLessonTopicBoxStats {
  name: string;
  key: string;
  specialty: SpecialtyId;
  subarea: string;
  totalCards: number;
  dueCards: number;
  isCustom: boolean;
  customBoxId?: string;
}

export interface FlashcardSubareaBoxStats {
  name: string;
  key: string;
  description: string;
  specialty: SpecialtyId;
  lessonTopics: FlashcardLessonTopicBoxStats[];
  totalCards: number;
  dueCards: number;
  isCustom: boolean;
  customBoxId?: string;
}

export interface FlashcardAreaBoxStats {
  specialty: SpecialtyId;
  label: string;
  shortLabel: string;
  accentColor: string;
  subareas: FlashcardSubareaBoxStats[];
  totalSubareas: number;
  totalLessonTopics: number;
  totalCards: number;
  dueCards: number;
}

/**
 * Builds the exact same 3-level drill-down box hierarchy as the Question Bank:
 * Grande Área -> Subárea -> Tema da Aula,
 * merging default medical curriculum, user-created custom boxes, and flashcards with due-today SM-2 counts.
 */
export function buildHiddenFlashcardAreaKey(specialty: SpecialtyId): string {
  return `area::${specialty}`;
}

export function buildHiddenFlashcardSubareaKey(
  specialty: SpecialtyId,
  subareaName: string,
): string {
  return `sub::${specialty}::${normalizeTopicKey(subareaName)}`;
}

export function buildHiddenFlashcardLessonKey(
  specialty: SpecialtyId,
  subareaName: string,
  lessonTopicName: string,
): string {
  return `les::${specialty}::${normalizeTopicKey(subareaName)}::${normalizeTopicKey(lessonTopicName)}`;
}

export function buildFlashcardHierarchy(
  flashcards: Flashcard[],
  customTopics: CustomTopicBox[] = [],
  todayStr: string = getLocalDateString(),
  hiddenKeys: ReadonlySet<string> = new Set(),
): FlashcardAreaBoxStats[] {
  return SPECIALTIES.filter((spec) => !hiddenKeys.has(buildHiddenFlashcardAreaKey(spec.id))).map((spec) => {
    const subareaMap = new Map<
      string,
      {
        name: string;
        description: string;
        isCustom: boolean;
        customBoxId?: string;
        topics: Map<
          string,
          {
            name: string;
            isCustom: boolean;
            customBoxId?: string;
            totalCards: number;
            dueCards: number;
          }
        >;
      }
    >();

    const ensureSubarea = (
      name: string,
      description: string,
      isCustom: boolean,
      customBoxId?: string,
    ) => {
      const cleanName = name.trim();
      const key = normalizeTopicKey(cleanName);
      let entry = subareaMap.get(key);
      if (!entry) {
        entry = {
          name: cleanName,
          description,
          isCustom,
          customBoxId,
          topics: new Map(),
        };
        subareaMap.set(key, entry);
      } else if (customBoxId && !entry.customBoxId && entry.isCustom) {
        entry.customBoxId = customBoxId;
      }
      return entry;
    };

    const ensureLessonTopic = (
      subareaEntry: NonNullable<ReturnType<typeof subareaMap.get>>,
      topicName: string,
      isCustom: boolean,
      customBoxId?: string,
    ) => {
      const cleanTopic = topicName.trim();
      const tKey = normalizeTopicKey(cleanTopic);
      let topicEntry = subareaEntry.topics.get(tKey);
      if (!topicEntry) {
        topicEntry = {
          name: cleanTopic,
          isCustom,
          customBoxId,
          totalCards: 0,
          dueCards: 0,
        };
        subareaEntry.topics.set(tKey, topicEntry);
      } else if (customBoxId && !topicEntry.customBoxId && topicEntry.isCustom) {
        topicEntry.customBoxId = customBoxId;
      }
      return topicEntry;
    };

    // 1. Seed default curated curriculum (skipping areas/topics hidden by the user)
    const defaultSubs = DEFAULT_MEDICAL_CURRICULUM[spec.id] ?? [];
    for (const def of defaultSubs) {
      if (hiddenKeys.has(buildHiddenFlashcardSubareaKey(spec.id, def.name))) continue;
      const subEntry = ensureSubarea(def.name, def.description, false);
      for (const topic of def.lessonTopics) {
        if (hiddenKeys.has(buildHiddenFlashcardLessonKey(spec.id, def.name, topic))) continue;
        ensureLessonTopic(subEntry, topic, false);
      }
    }

    // 2. Merge user-created custom subarea & lesson topic boxes
    for (const box of customTopics) {
      if (box.specialty !== spec.id) continue;
      const subName = box.subarea.trim();
      if (!subName) continue;
      const isSubareaOnly = box.lessonTopic.trim().length === 0;
      const subEntry = ensureSubarea(
        subName,
        'Subárea personalizada criada por você',
        true,
        isSubareaOnly ? box.id : undefined,
      );
      if (!isSubareaOnly) {
        ensureLessonTopic(subEntry, box.lessonTopic, true, box.id);
      }
    }

    // 3. Tally flashcards & due-today counts across the 3 levels
    const specCards = flashcards.filter((c) => c.specialty === spec.id);
    for (const card of specCards) {
      const subName = resolveFlashcardSubarea(card);
      const topicName = resolveFlashcardLessonTopic(card);
      const subEntry = ensureSubarea(subName, 'Flashcards cadastrados nesta subárea', false);
      const topicEntry = ensureLessonTopic(subEntry, topicName, false);
      topicEntry.totalCards += 1;
      if (isCardDue(card, todayStr)) {
        topicEntry.dueCards += 1;
      }
    }

    // 4. Flatten to typed stats
    const subareas: FlashcardSubareaBoxStats[] = Array.from(subareaMap.entries()).map(
      ([sKey, sub]) => {
        const lessonTopics: FlashcardLessonTopicBoxStats[] = Array.from(sub.topics.entries()).map(
          ([tKey, topic]) => ({
            name: topic.name,
            key: tKey,
            specialty: spec.id,
            subarea: sub.name,
            totalCards: topic.totalCards,
            dueCards: topic.dueCards,
            isCustom: topic.isCustom,
            customBoxId: topic.customBoxId,
          }),
        );

        const totalCards = lessonTopics.reduce((sum, t) => sum + t.totalCards, 0);
        const dueCards = lessonTopics.reduce((sum, t) => sum + t.dueCards, 0);

        return {
          name: sub.name,
          key: sKey,
          description: sub.description,
          specialty: spec.id,
          lessonTopics,
          totalCards,
          dueCards,
          isCustom: sub.isCustom,
          customBoxId: sub.customBoxId,
        };
      },
    );

    const totalCards = subareas.reduce((sum, s) => sum + s.totalCards, 0);
    const dueCards = subareas.reduce((sum, s) => sum + s.dueCards, 0);
    const totalLessonTopics = subareas.reduce((sum, s) => sum + s.lessonTopics.length, 0);

    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      accentColor: spec.accentColor,
      subareas,
      totalSubareas: subareas.length,
      totalLessonTopics,
      totalCards,
      dueCards,
    };
  });
}

export function getFlashcardSubareasForSpecialty(
  specialty: SpecialtyId,
  flashcards: Flashcard[] = [],
  customTopics: CustomTopicBox[] = [],
): string[] {
  const seen = new Map<string, string>();
  for (const def of DEFAULT_MEDICAL_CURRICULUM[specialty] ?? []) {
    seen.set(normalizeTopicKey(def.name), def.name);
  }
  for (const box of customTopics) {
    if (box.specialty === specialty && box.subarea.trim()) {
      const key = normalizeTopicKey(box.subarea);
      if (!seen.has(key)) seen.set(key, box.subarea.trim());
    }
  }
  for (const card of flashcards) {
    if (card.specialty === specialty) {
      const sub = resolveFlashcardSubarea(card);
      const key = normalizeTopicKey(sub);
      if (!seen.has(key)) seen.set(key, sub);
    }
  }
  return Array.from(seen.values());
}

export function getFlashcardLessonTopicsForSubarea(
  specialty: SpecialtyId,
  subarea: string,
  flashcards: Flashcard[] = [],
  customTopics: CustomTopicBox[] = [],
): string[] {
  const targetSubKey = normalizeTopicKey(subarea);
  if (!targetSubKey) return [];
  const seen = new Map<string, string>();

  const defaultSub = (DEFAULT_MEDICAL_CURRICULUM[specialty] ?? []).find(
    (s) => normalizeTopicKey(s.name) === targetSubKey,
  );
  if (defaultSub) {
    for (const topic of defaultSub.lessonTopics) {
      seen.set(normalizeTopicKey(topic), topic);
    }
  }

  for (const box of customTopics) {
    if (
      box.specialty === specialty &&
      normalizeTopicKey(box.subarea) === targetSubKey &&
      box.lessonTopic.trim()
    ) {
      const key = normalizeTopicKey(box.lessonTopic);
      if (!seen.has(key)) seen.set(key, box.lessonTopic.trim());
    }
  }

  for (const card of flashcards) {
    if (
      card.specialty === specialty &&
      normalizeTopicKey(resolveFlashcardSubarea(card)) === targetSubKey
    ) {
      const topic = resolveFlashcardLessonTopic(card);
      const key = normalizeTopicKey(topic);
      if (!seen.has(key)) seen.set(key, topic);
    }
  }

  return Array.from(seen.values());
}

export function validateTopicBoxInput(input: {
  specialty: SpecialtyId;
  subarea: string;
  lessonTopic: string;
  requireLessonTopic?: boolean;
}): string | null {
  if (!VALID_SPECIALTY_IDS.has(input.specialty)) {
    return 'Selecione uma grande área válida.';
  }
  const sub = input.subarea.trim();
  if (sub.length < FIELD_LIMITS.questionSubareaMin || sub.length > FIELD_LIMITS.questionSubareaMax) {
    return `Informe o nome da subárea (entre ${FIELD_LIMITS.questionSubareaMin} e ${FIELD_LIMITS.questionSubareaMax} caracteres).`;
  }
  const lesson = input.lessonTopic.trim();
  if (input.requireLessonTopic) {
    if (
      lesson.length < FIELD_LIMITS.questionSubtopicMin ||
      lesson.length > FIELD_LIMITS.questionSubtopicMax
    ) {
      return `Informe o tema da aula (entre ${FIELD_LIMITS.questionSubtopicMin} e ${FIELD_LIMITS.questionSubtopicMax} caracteres).`;
    }
  } else if (lesson.length > FIELD_LIMITS.questionSubtopicMax) {
    return `O tema da aula deve ter no máximo ${FIELD_LIMITS.questionSubtopicMax} caracteres.`;
  }
  return null;
}

export interface QuestionFilters {
  specialty: SpecialtyId | 'todas';
  subarea?: string | 'todas';
  subtopic?: string | 'todos';
  year: number | 'todos';
  institution: string | 'todas';
  status: 'todas' | 'nao_resolvidas' | 'erradas' | 'favoritas';
  difficulty: DifficultyLevel | 'todas';
  searchQuery: string;
}

export function filterQuestions(
  questions: MedicalQuestion[],
  attemptsMap: Record<string, QuestionAttempt>,
  filters: QuestionFilters,
): MedicalQuestion[] {
  const normalizedSearch = filters.searchQuery.trim().toLowerCase();
  const targetSubareaKey =
    filters.subarea && filters.subarea !== 'todas' ? normalizeTopicKey(filters.subarea) : null;
  const targetSubtopicKey =
    filters.subtopic && filters.subtopic !== 'todos' ? normalizeTopicKey(filters.subtopic) : null;

  return questions.filter((q) => {
    if (filters.specialty !== 'todas' && q.specialty !== filters.specialty) {
      return false;
    }
    if (targetSubareaKey && normalizeTopicKey(resolveQuestionSubarea(q)) !== targetSubareaKey) {
      return false;
    }
    if (
      targetSubtopicKey &&
      normalizeTopicKey(resolveQuestionLessonTopic(q)) !== targetSubtopicKey
    ) {
      return false;
    }
    if (filters.year !== 'todos' && q.year !== filters.year) {
      return false;
    }
    if (
      filters.institution !== 'todas' &&
      q.institution.trim().toLowerCase() !== filters.institution.trim().toLowerCase()
    ) {
      return false;
    }
    if (filters.difficulty !== 'todas' && q.difficulty !== filters.difficulty) {
      return false;
    }

    const attempt = attemptsMap[q.id];
    if (filters.status === 'nao_resolvidas' && isAttemptAnswered(attempt)) {
      return false;
    }
    if (filters.status === 'erradas' && !isQuestionPendingError(attempt)) {
      return false;
    }
    if (filters.status === 'favoritas' && (!attempt || !attempt.flagged)) {
      return false;
    }

    if (normalizedSearch.length > 0) {
      const subareaStr = resolveQuestionSubarea(q);
      const haystack = `${q.institution} ${q.year} ${subareaStr} ${q.subtopic} ${q.vignette} ${q.keyTakeaway}`.toLowerCase();
      if (!haystack.includes(normalizedSearch)) {
        return false;
      }
    }

    return true;
  });
}

export interface SimuladoSelectionConfig {
  specialtyFilter: SpecialtyId | 'todas';
  yearFilter: number | 'todos';
  institutionFilter: string | 'todas';
  count: number;
}

export function buildSimuladoQuestions(
  questions: MedicalQuestion[],
  config: SimuladoSelectionConfig,
): MedicalQuestion[] {
  const pool = questions.filter((q) => {
    if (config.specialtyFilter !== 'todas' && q.specialty !== config.specialtyFilter) {
      return false;
    }
    if (config.yearFilter !== 'todos' && q.year !== config.yearFilter) {
      return false;
    }
    if (
      config.institutionFilter !== 'todas' &&
      q.institution.trim().toLowerCase() !== config.institutionFilter.trim().toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  if (config.specialtyFilter !== 'todas') {
    return pool.slice(0, Math.min(config.count, pool.length));
  }

  // Balanced interleave across the 5 Grandes Áreas to imitate real residency board exams
  const buckets: Record<SpecialtyId, MedicalQuestion[]> = {
    clinica_medica: [],
    cirurgia_geral: [],
    ginecologia_obstetricia: [],
    pediatria: [],
    preventiva: [],
  };
  for (const q of pool) {
    buckets[q.specialty].push(q);
  }

  const ordered: MedicalQuestion[] = [];
  let round = 0;
  while (ordered.length < config.count && ordered.length < pool.length) {
    let addedInRound = false;
    for (const spec of SPECIALTIES) {
      const item = buckets[spec.id][round];
      if (item && ordered.length < config.count) {
        ordered.push(item);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }
  return ordered;
}

export function classifyPerformanceTier(accuracyPercent: number): PerformanceTier {
  if (accuracyPercent >= 80) return 'forte';
  if (accuracyPercent >= 60) return 'atencao';
  return 'prioridade';
}

export function createEmptyAreaMap(): Record<SpecialtyId, number> {
  return {
    clinica_medica: 0,
    cirurgia_geral: 0,
    ginecologia_obstetricia: 0,
    pediatria: 0,
    preventiva: 0,
  };
}

export function gradeSimulado(
  questions: MedicalQuestion[],
  answers: Record<string, number>,
): {
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  accuracyPercent: number;
  areaTotals: Record<SpecialtyId, number>;
  areaCorrects: Record<SpecialtyId, number>;
  breakdown: SimuladoBreakdownItem[];
} {
  let correctCount = 0;
  let unansweredCount = 0;
  const areaTotals = createEmptyAreaMap();
  const areaCorrects = createEmptyAreaMap();
  const areaUnanswered = createEmptyAreaMap();

  for (const q of questions) {
    areaTotals[q.specialty] += 1;
    const selected = answers[q.id];
    if (selected === undefined) {
      unansweredCount += 1;
      areaUnanswered[q.specialty] += 1;
    } else if (selected === q.correctIndex) {
      correctCount += 1;
      areaCorrects[q.specialty] += 1;
    }
  }

  const totalQuestions = questions.length;
  const incorrectCount = totalQuestions - correctCount - unansweredCount;
  const accuracyPercent =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const breakdown: SimuladoBreakdownItem[] = SPECIALTIES.filter(
    (s) => areaTotals[s.id] > 0,
  ).map((spec) => {
    const total = areaTotals[spec.id];
    const correct = areaCorrects[spec.id];
    const unanswered = areaUnanswered[spec.id];
    const incorrect = total - correct - unanswered;
    const acc = total > 0 ? Math.round((correct / total) * 100) : 0;
    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      total,
      correct,
      incorrect,
      unanswered,
      accuracyPercent: acc,
      tier: classifyPerformanceTier(acc),
    };
  });

  return {
    totalQuestions,
    correctCount,
    incorrectCount,
    unansweredCount,
    accuracyPercent,
    areaTotals,
    areaCorrects,
    breakdown,
  };
}

export function breakdownFromSimuladoResult(simulado: SimuladoResult): SimuladoBreakdownItem[] {
  return SPECIALTIES.filter((s) => (simulado.areaTotals?.[s.id] ?? 0) > 0).map((spec) => {
    const total = simulado.areaTotals[spec.id] ?? 0;
    const correct = simulado.areaCorrects[spec.id] ?? 0;
    const incorrect = Math.max(0, total - correct);
    const acc = total > 0 ? Math.round((correct / total) * 100) : 0;
    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      total,
      correct,
      incorrect,
      unanswered: 0,
      accuracyPercent: acc,
      tier: classifyPerformanceTier(acc),
    };
  });
}

export function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getDayOfWeekFromDateString(dateStr: string): DayOfWeek {
  if (!DATE_PATTERN.test(dateStr)) return 'seg';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return UTC_DAY_TO_ID[dt.getUTCDay()] ?? 'seg';
}

export function isValidCalendarDateForYear(dateStr: string, year: number = PLANNER_YEAR): boolean {
  if (!DATE_PATTERN.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (y !== year || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function formatDateLongPtBr(dateStr: string): string {
  if (!DATE_PATTERN.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const monthName = MONTHS_PT_BR[m - 1]?.name.toLowerCase() ?? '';
  const weekday = UTC_DAY_TO_LABEL[dt.getUTCDay()] ?? '';
  return `${d} de ${monthName} de ${y} (${weekday})`;
}

export interface CalendarDayCell {
  dateStr: string;
  day: number;
  monthIndex: number;
  isCurrentMonth: boolean;
}

export function buildCalendarMonthGrid(
  year: number = PLANNER_YEAR,
  monthIndex: number = 0,
): CalendarDayCell[] {
  const safeMonth = Math.min(11, Math.max(0, Math.floor(monthIndex)));
  const firstDayOfWeek = new Date(Date.UTC(year, safeMonth, 1)).getUTCDay(); // 0=Dom .. 6=Sáb
  const daysInMonth = new Date(Date.UTC(year, safeMonth + 1, 0)).getUTCDate();
  const prevMonthDays = new Date(Date.UTC(year, safeMonth, 0)).getUTCDate();

  const cells: CalendarDayCell[] = [];

  // Leading days from previous month (only for visual grid alignment)
  for (let i = firstDayOfWeek - 1; i >= 0; i -= 1) {
    const day = prevMonthDays - i;
    const prevDate = new Date(Date.UTC(year, safeMonth - 1, day));
    const py = prevDate.getUTCFullYear();
    const pm = prevDate.getUTCMonth() + 1;
    const pd = prevDate.getUTCDate();
    cells.push({
      dateStr: `${py}-${String(pm).padStart(2, '0')}-${String(pd).padStart(2, '0')}`,
      day: pd,
      monthIndex: pm - 1,
      isCurrentMonth: false,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      dateStr: `${year}-${String(safeMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      day,
      monthIndex: safeMonth,
      isCurrentMonth: true,
    });
  }

  // Trailing days to complete full 7-day rows
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let day = 1; day <= needed; day += 1) {
      const nextDate = new Date(Date.UTC(year, safeMonth + 1, day));
      const ny = nextDate.getUTCFullYear();
      const nm = nextDate.getUTCMonth() + 1;
      const nd = nextDate.getUTCDate();
      cells.push({
        dateStr: `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`,
        day: nd,
        monthIndex: nm - 1,
        isCurrentMonth: false,
      });
    }
  }

  return cells;
}

export function resolveTaskScheduledDate(
  task: Pick<StudyTask, 'dayOfWeek'> & { scheduledDate?: string },
): string {
  if (task.scheduledDate && isValidCalendarDateForYear(task.scheduledDate, PLANNER_YEAR)) {
    return task.scheduledDate;
  }
  return LEGACY_DAY_TO_2027_DATE[task.dayOfWeek] ?? '2027-01-04';
}

export function calculateWeeklyStudyProgress(tasks: StudyTask[]) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const plannedMinutes = tasks.reduce((sum, t) => sum + t.durationMinutes, 0);
  const completedMinutes = tasks
    .filter((t) => t.completed)
    .reduce((sum, t) => sum + t.durationMinutes, 0);
  const completionPercent =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    totalTasks,
    completedTasks,
    plannedMinutes,
    completedMinutes,
    completionPercent,
  };
}

export function calculateMonthStudyProgress(tasks: StudyTask[], monthIndex: number) {
  const prefix = `${PLANNER_YEAR}-${String(monthIndex + 1).padStart(2, '0')}-`;
  const monthTasks = tasks.filter((t) => resolveTaskScheduledDate(t).startsWith(prefix));
  return calculateWeeklyStudyProgress(monthTasks);
}

export interface QuestionDraftInput {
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
}

export function validateQuestionInput(input: QuestionDraftInput): string | null {
  const institution = input.institution.trim();
  const subarea = (input.subarea ?? '').trim();
  const subtopic = input.subtopic.trim();
  const vignette = input.vignette.trim();
  const takeaway = input.keyTakeaway.trim();

  if (
    institution.length < FIELD_LIMITS.questionInstitutionMin ||
    institution.length > FIELD_LIMITS.questionInstitutionMax
  ) {
    return `Informe a instituição/banca (entre ${FIELD_LIMITS.questionInstitutionMin} e ${FIELD_LIMITS.questionInstitutionMax} caracteres).`;
  }
  if (
    !Number.isInteger(input.year) ||
    input.year < FIELD_LIMITS.questionYearMin ||
    input.year > FIELD_LIMITS.questionYearMax
  ) {
    return `Informe um ano válido entre ${FIELD_LIMITS.questionYearMin} e ${FIELD_LIMITS.questionYearMax}.`;
  }
  if (!VALID_SPECIALTY_IDS.has(input.specialty)) {
    return 'Selecione uma especialidade válida.';
  }
  if (
    subarea.length < FIELD_LIMITS.questionSubareaMin ||
    subarea.length > FIELD_LIMITS.questionSubareaMax
  ) {
    return `Informe a subárea (entre ${FIELD_LIMITS.questionSubareaMin} e ${FIELD_LIMITS.questionSubareaMax} caracteres).`;
  }
  if (
    subtopic.length < FIELD_LIMITS.questionSubtopicMin ||
    subtopic.length > FIELD_LIMITS.questionSubtopicMax
  ) {
    return `Informe o tema da aula (entre ${FIELD_LIMITS.questionSubtopicMin} e ${FIELD_LIMITS.questionSubtopicMax} caracteres).`;
  }
  if (!VALID_DIFFICULTIES.has(input.difficulty)) {
    return 'Selecione um nível de dificuldade válido.';
  }
  if (
    vignette.length < FIELD_LIMITS.questionVignetteMin ||
    vignette.length > FIELD_LIMITS.questionVignetteMax
  ) {
    return `Escreva o enunciado completo (mínimo ${FIELD_LIMITS.questionVignetteMin} caracteres).`;
  }
  if (input.options.length < 4 || input.options.length > 5) {
    return 'A questão deve conter 4 ou 5 alternativas.';
  }
  if (input.optionComments.length !== input.options.length) {
    return 'Cada alternativa deve possuir seu respectivo campo de comentário.';
  }
  if (
    !Number.isInteger(input.correctIndex) ||
    input.correctIndex < 0 ||
    input.correctIndex >= input.options.length
  ) {
    return 'Selecione qual alternativa é a resposta correta.';
  }

  const letters = ['A', 'B', 'C', 'D', 'E'];
  for (let i = 0; i < input.options.length; i += 1) {
    const opt = input.options[i].trim();
    const comment = input.optionComments[i].trim();
    if (opt.length < FIELD_LIMITS.questionOptionMin || opt.length > FIELD_LIMITS.questionOptionMax) {
      return `Preencha o texto da alternativa ${letters[i]}.`;
    }
    if (
      comment.length < FIELD_LIMITS.questionCommentMin ||
      comment.length > FIELD_LIMITS.questionCommentMax
    ) {
      return `Preencha o comentário explicativo da alternativa ${letters[i]} (mínimo ${FIELD_LIMITS.questionCommentMin} caracteres).`;
    }
  }

  if (takeaway.length > FIELD_LIMITS.questionTakeawayMax) {
    return `O ponto-chave deve ter no máximo ${FIELD_LIMITS.questionTakeawayMax} caracteres.`;
  }

  return null;
}

export function parseImportedQuestionsJson(rawJson: string): {
  questions: QuestionDraftInput[];
  error: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      questions: [],
      error: 'JSON inválido. Verifique as aspas, vírgulas e colchetes antes de importar.',
    };
  }

  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (items.length === 0) {
    return { questions: [], error: 'O JSON não contém nenhuma questão para importar.' };
  }
  if (items.length > 50) {
    return { questions: [], error: 'Importe no máximo 50 questões por lote.' };
  }

  const normalized: QuestionDraftInput[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i] as Record<string, unknown>;
    if (!raw || typeof raw !== 'object') {
      return { questions: [], error: `Item #${i + 1}: formato de objeto inválido.` };
    }

    const rawSubarea = typeof raw.subarea === 'string' ? raw.subarea.trim() : '';
    const rawSubtopic = typeof raw.subtopic === 'string' ? raw.subtopic.trim() : '';
    const inferredSubarea =
      rawSubarea ||
      (rawSubtopic.includes('·') ? rawSubtopic.split('·')[0].trim() : '') ||
      'Geral';
    const inferredSubtopic =
      !rawSubarea && rawSubtopic.includes('·')
        ? rawSubtopic.split('·').slice(1).join('·').trim() || rawSubtopic
        : rawSubtopic;

    const draft: QuestionDraftInput = {
      institution: typeof raw.institution === 'string' ? raw.institution.trim() : '',
      year: typeof raw.year === 'number' ? raw.year : Number(raw.year),
      specialty: raw.specialty as SpecialtyId,
      subarea: inferredSubarea,
      subtopic: inferredSubtopic,
      difficulty: (raw.difficulty as DifficultyLevel) || 'media',
      vignette: typeof raw.vignette === 'string' ? raw.vignette.trim() : '',
      options: Array.isArray(raw.options) ? raw.options.map((v) => String(v ?? '').trim()) : [],
      optionComments: Array.isArray(raw.optionComments)
        ? raw.optionComments.map((v) => String(v ?? '').trim())
        : [],
      correctIndex: typeof raw.correctIndex === 'number' ? raw.correctIndex : Number(raw.correctIndex),
      keyTakeaway: typeof raw.keyTakeaway === 'string' ? raw.keyTakeaway.trim() : '',
    };

    const validationErr = validateQuestionInput(draft);
    if (validationErr) {
      return { questions: [], error: `Questão #${i + 1}: ${validationErr}` };
    }
    normalized.push(draft);
  }

  return { questions: normalized, error: null };
}

export function validateFlashcardInput(input: {
  front: string;
  back: string;
  subarea?: string;
  topic: string;
}): string | null {
  const front = input.front.trim();
  const back = input.back.trim();
  const subarea = (input.subarea ?? '').trim();
  const topic = input.topic.trim();

  if (front.length < FIELD_LIMITS.flashcardFrontMin) {
    return 'Informe a pergunta clínica na frente do flashcard (mínimo 3 caracteres).';
  }
  if (front.length > FIELD_LIMITS.flashcardFrontMax) {
    return `A frente do flashcard deve ter no máximo ${FIELD_LIMITS.flashcardFrontMax} caracteres.`;
  }
  if (back.length < FIELD_LIMITS.flashcardBackMin) {
    return 'Informe a resposta objetiva no verso do flashcard (mínimo 3 caracteres).';
  }
  if (back.length > FIELD_LIMITS.flashcardBackMax) {
    return `O verso do flashcard deve ter no máximo ${FIELD_LIMITS.flashcardBackMax} caracteres.`;
  }
  if (
    input.subarea !== undefined &&
    (subarea.length < FIELD_LIMITS.flashcardSubareaMin ||
      subarea.length > FIELD_LIMITS.flashcardSubareaMax)
  ) {
    return `Informe a subárea (entre ${FIELD_LIMITS.flashcardSubareaMin} e ${FIELD_LIMITS.flashcardSubareaMax} caracteres).`;
  }
  if (topic.length < FIELD_LIMITS.flashcardTopicMin) {
    return 'Informe o tema da aula (mínimo 2 caracteres).';
  }
  if (topic.length > FIELD_LIMITS.flashcardTopicMax) {
    return `O tema da aula deve ter no máximo ${FIELD_LIMITS.flashcardTopicMax} caracteres.`;
  }
  return null;
}

export function validateNoteInput(
  input: Pick<ClinicalNote, 'title' | 'topic' | 'content' | 'highYieldPearl'>,
): string | null {
  const title = input.title.trim();
  const topic = input.topic.trim();
  const content = input.content.trim();
  const pearl = input.highYieldPearl.trim();

  if (title.length < FIELD_LIMITS.noteTitleMin) {
    return 'Informe um título para a anotação (mínimo 3 caracteres).';
  }
  if (title.length > FIELD_LIMITS.noteTitleMax) {
    return `O título deve ter no máximo ${FIELD_LIMITS.noteTitleMax} caracteres.`;
  }
  if (topic.length < FIELD_LIMITS.noteTopicMin) {
    return 'Informe o tema clínico (mínimo 2 caracteres).';
  }
  if (topic.length > FIELD_LIMITS.noteTopicMax) {
    return `O tema deve ter no máximo ${FIELD_LIMITS.noteTopicMax} caracteres.`;
  }
  if (content.length < FIELD_LIMITS.noteContentMin) {
    return 'Escreva o conteúdo da revisão clínica (mínimo 5 caracteres).';
  }
  if (content.length > FIELD_LIMITS.noteContentMax) {
    return `O conteúdo deve ter no máximo ${FIELD_LIMITS.noteContentMax} caracteres.`;
  }
  if (pearl.length > FIELD_LIMITS.notePearlMax) {
    return `O ponto de prova deve ter no máximo ${FIELD_LIMITS.notePearlMax} caracteres.`;
  }
  return null;
}

export function validateStudyTaskInput(input: {
  title: string;
  durationMinutes: number;
  scheduledDate?: string;
}): string | null {
  const title = input.title.trim();
  if (title.length < FIELD_LIMITS.taskTitleMin) {
    return 'Informe o tema ou atividade do dia (mínimo 3 caracteres).';
  }
  if (title.length > FIELD_LIMITS.taskTitleMax) {
    return `O título deve ter no máximo ${FIELD_LIMITS.taskTitleMax} caracteres.`;
  }
  if (
    input.scheduledDate !== undefined &&
    !isValidCalendarDateForYear(input.scheduledDate, PLANNER_YEAR)
  ) {
    return `Selecione uma data válida dentro do calendário de ${PLANNER_YEAR}.`;
  }
  if (
    !Number.isFinite(input.durationMinutes) ||
    input.durationMinutes < FIELD_LIMITS.taskDurationMin ||
    input.durationMinutes > FIELD_LIMITS.taskDurationMax
  ) {
    return `A duração deve ficar entre ${FIELD_LIMITS.taskDurationMin} e ${FIELD_LIMITS.taskDurationMax} minutos.`;
  }
  return null;
}

export type AuthFormMode = 'login' | 'signup' | 'reset';

export interface AuthCredentialsInput {
  mode: AuthFormMode;
  email: string;
  password?: string;
  confirmPassword?: string;
  displayName?: string;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuthCredentials(input: AuthCredentialsInput): string | null {
  const email = input.email.trim();
  if (!email) {
    return 'Informe seu e-mail.';
  }
  if (!SIMPLE_EMAIL_PATTERN.test(email)) {
    return 'Informe um endereço de e-mail válido.';
  }

  if (input.mode === 'reset') {
    return null;
  }

  const password = input.password ?? '';
  if (!password) {
    return 'Informe sua senha.';
  }
  if (password.length < 6) {
    return 'A senha precisa ter pelo menos 6 caracteres.';
  }

  if (input.mode === 'signup') {
    const displayName = input.displayName?.trim() ?? '';
    if (displayName.length > 60) {
      return 'O nome deve ter no máximo 60 caracteres.';
    }
    if (password !== (input.confirmPassword ?? '')) {
      return 'As senhas não coincidem. Confira e tente novamente.';
    }
  }

  return null;
}

// ============================================================================
// 1-CLICK ERROR -> FLASHCARD BUILDER
// ============================================================================

function clampTextWithEllipsis(value: string, maxLen: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function buildFlashcardDraftFromQuestion(question: MedicalQuestion): {
  front: string;
  back: string;
  specialty: SpecialtyId;
  subarea: string;
  topic: string;
} {
  const letters = ['A', 'B', 'C', 'D', 'E'] as const;
  const subarea = clampTextWithEllipsis(
    resolveQuestionSubarea(question),
    FIELD_LIMITS.flashcardSubareaMax,
  );
  const topic = clampTextWithEllipsis(
    resolveQuestionLessonTopic(question),
    FIELD_LIMITS.flashcardTopicMax,
  );

  const headerTag = `${question.institution} ${question.year}`.trim();
  const rawFront = headerTag
    ? `[${headerTag}] ${question.vignette}`
    : question.vignette;
  const front = clampTextWithEllipsis(rawFront, FIELD_LIMITS.flashcardFrontMax);

  const correctLetter = letters[question.correctIndex] ?? 'A';
  const correctOption = (question.options[question.correctIndex] ?? '').trim();
  const correctComment = (question.optionComments[question.correctIndex] ?? '').trim();
  const takeaway = (question.keyTakeaway ?? '').trim();

  const backParts: string[] = [];
  if (correctOption) {
    backParts.push(`Gabarito (${correctLetter}): ${correctOption}`);
  }
  if (takeaway) {
    backParts.push(`Ponto-chave: ${takeaway}`);
  }
  if (correctComment && correctComment !== takeaway) {
    backParts.push(correctComment);
  }
  const back = clampTextWithEllipsis(
    backParts.join(' — ') || `Gabarito (${correctLetter})`,
    FIELD_LIMITS.flashcardBackMax,
  );

  return {
    front: front.length >= FIELD_LIMITS.flashcardFrontMin ? front : 'Revisar questão errada',
    back: back.length >= FIELD_LIMITS.flashcardBackMin ? back : `Gabarito (${correctLetter})`,
    specialty: question.specialty,
    subarea: subarea.length >= FIELD_LIMITS.flashcardSubareaMin ? subarea : 'Geral',
    topic: topic.length >= FIELD_LIMITS.flashcardTopicMin ? topic : 'Tema Geral',
  };
}

// ============================================================================
// POMODORO / NET STUDY HOURS ANALYTICS
// ============================================================================

export const STUDY_SESSION_LIMITS = {
  minSeconds: 60,
  maxSeconds: 43200, // 12 hours
  topicMax: 100,
} as const;

export const VALID_STUDY_SESSION_MODES = new Set<StudySessionMode>([
  'pomodoro',
  'cronometro',
  'manual',
]);

export function formatStudyDurationPtBr(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const totalMinutes = Math.floor(safe / 60);
  if (totalMinutes === 0) {
    return safe > 0 ? '< 1 min' : '0 min';
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) {
    return `${mins} min`;
  }
  if (mins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${String(mins).padStart(2, '0')}min`;
}

export function validateStudySessionInput(input: {
  specialty: SpecialtyId;
  mode: StudySessionMode;
  durationSeconds: number;
  topic?: string;
  studyDate: string;
}): string | null {
  if (!VALID_SPECIALTY_IDS.has(input.specialty)) {
    return 'Selecione uma grande área médica válida.';
  }
  if (!VALID_STUDY_SESSION_MODES.has(input.mode)) {
    return 'Modo de estudo inválido.';
  }
  if (
    !Number.isFinite(input.durationSeconds) ||
    input.durationSeconds < STUDY_SESSION_LIMITS.minSeconds
  ) {
    return 'Registre pelo menos 1 minuto de estudo líquido.';
  }
  if (input.durationSeconds > STUDY_SESSION_LIMITS.maxSeconds) {
    return 'Uma sessão única pode ter no máximo 12 horas (720 minutos).';
  }
  const topic = (input.topic ?? '').trim();
  if (topic.length > STUDY_SESSION_LIMITS.topicMax) {
    return `O tema da sessão deve ter no máximo ${STUDY_SESSION_LIMITS.topicMax} caracteres.`;
  }
  if (!DATE_PATTERN.test(input.studyDate)) {
    return 'Informe uma data válida no formato AAAA-MM-DD.';
  }
  return null;
}

export interface StudyHoursSpecialtyItem {
  specialty: SpecialtyId;
  label: string;
  shortLabel: string;
  accentColor: string;
  seconds: number;
  sessionCount: number;
  sharePercent: number;
}

export interface StudyHoursAnalytics {
  totalSeconds: number;
  sessionCount: number;
  averageSessionSeconds: number;
  bySpecialty: StudyHoursSpecialtyItem[];
  bySpecialtyMap: Record<SpecialtyId, StudyHoursSpecialtyItem>;
  byMonthSeconds: Record<number, number>; // 0..11 for selected year
  byYearSeconds: Record<number, number>;
}

export function aggregateStudyHoursAnalytics(
  sessions: StudySession[] = [],
  options: { year?: number; monthIndex?: number } = {},
): StudyHoursAnalytics {
  const byMonthSeconds: Record<number, number> = {};
  for (let m = 0; m < 12; m += 1) byMonthSeconds[m] = 0;
  const byYearSeconds: Record<number, number> = {};

  const filtered: StudySession[] = [];
  for (const s of sessions) {
    if (!DATE_PATTERN.test(s.studyDate) || !VALID_SPECIALTY_IDS.has(s.specialty)) continue;
    const secs = Math.max(0, Math.round(s.durationSeconds));
    const yr = Number(s.studyDate.slice(0, 4));
    const monthIdx = Number(s.studyDate.slice(5, 7)) - 1;

    byYearSeconds[yr] = (byYearSeconds[yr] ?? 0) + secs;
    if (options.year !== undefined && yr === options.year && monthIdx >= 0 && monthIdx <= 11) {
      byMonthSeconds[monthIdx] = (byMonthSeconds[monthIdx] ?? 0) + secs;
    }

    if (options.year !== undefined && yr !== options.year) continue;
    if (options.monthIndex !== undefined && monthIdx !== options.monthIndex) continue;
    filtered.push(s);
  }

  const secondsBySpec = createEmptyAreaMap();
  const countBySpec = createEmptyAreaMap();
  let totalSeconds = 0;

  for (const s of filtered) {
    const secs = Math.max(0, Math.round(s.durationSeconds));
    totalSeconds += secs;
    secondsBySpec[s.specialty] += secs;
    countBySpec[s.specialty] += 1;
  }

  const bySpecialty: StudyHoursSpecialtyItem[] = SPECIALTIES.map((spec) => {
    const secs = secondsBySpec[spec.id];
    return {
      specialty: spec.id,
      label: spec.label,
      shortLabel: spec.shortLabel,
      accentColor: spec.accentColor,
      seconds: secs,
      sessionCount: countBySpec[spec.id],
      sharePercent: totalSeconds > 0 ? Math.round((secs / totalSeconds) * 100) : 0,
    };
  });

  const bySpecialtyMap = bySpecialty.reduce(
    (acc, item) => {
      acc[item.specialty] = item;
      return acc;
    },
    {} as Record<SpecialtyId, StudyHoursSpecialtyItem>,
  );

  return {
    totalSeconds,
    sessionCount: filtered.length,
    averageSessionSeconds:
      filtered.length > 0 ? Math.round(totalSeconds / filtered.length) : 0,
    bySpecialty,
    bySpecialtyMap,
    byMonthSeconds,
    byYearSeconds,
  };
}

// ============================================================================
// AUTOMATIC SPACED REVIEW SCHEDULER (1 / 7 / 15 / 30 DAYS IN CRONOGRAMA 2027)
// ============================================================================

export const SPACED_REVIEW_INTERVALS = [1, 7, 15, 30] as const;

export function resolveAnchorDateForPlanner(dateStr?: string): string {
  if (dateStr && isValidCalendarDateForYear(dateStr, PLANNER_YEAR)) {
    return dateStr;
  }
  const today = getLocalDateString();
  if (isValidCalendarDateForYear(today, PLANNER_YEAR)) {
    return today;
  }
  return `${PLANNER_YEAR}-01-01`;
}

export function buildSpacedReviewTasks(input: {
  topic: string;
  specialty: SpecialtyId;
  baseDate?: string;
  durationMinutes?: number;
}): Omit<StudyTask, 'id' | 'completed'>[] {
  const cleanTopic = input.topic.replace(/\s+/g, ' ').trim() || 'Tema estudado';
  const anchor = resolveAnchorDateForPlanner(input.baseDate);
  const safeDuration = Math.min(
    FIELD_LIMITS.taskDurationMax,
    Math.max(FIELD_LIMITS.taskDurationMin, Math.round(input.durationMinutes ?? 30)),
  );
  const maxDate = `${PLANNER_YEAR}-12-31`;

  return SPACED_REVIEW_INTERVALS.map((offsetDays) => {
    const rawDate = addDaysToDateString(anchor, offsetDays);
    const scheduledDate = rawDate > maxDate ? maxDate : rawDate;
    const prefix = `Revisão ${offsetDays}d: `;
    const maxTopicChars = FIELD_LIMITS.taskTitleMax - prefix.length;
    const title = `${prefix}${clampTextWithEllipsis(cleanTopic, maxTopicChars)}`;

    return {
      title,
      specialty: input.specialty,
      dayOfWeek: getDayOfWeekFromDateString(scheduledDate),
      scheduledDate,
      durationMinutes: safeDuration,
    };
  });
}

export function isSpacedReviewTaskTitle(title: string): boolean {
  return /^revis[aã]o\s+\d+\s*d\s*:/i.test(title.trim());
}

export function deduplicateSpacedReviewTasks(
  existingTasks: Pick<StudyTask, 'title' | 'dayOfWeek' | 'scheduledDate'>[],
  candidates: Omit<StudyTask, 'id' | 'completed'>[],
): Omit<StudyTask, 'id' | 'completed'>[] {
  const existingKeys = new Set<string>();
  for (const task of existingTasks) {
    const dateKey = resolveTaskScheduledDate(task);
    const titleKey = normalizeTopicKey(task.title);
    existingKeys.add(`${dateKey}::${titleKey}`);
  }

  return candidates.filter((cand) => {
    const key = `${cand.scheduledDate}::${normalizeTopicKey(cand.title)}`;
    if (existingKeys.has(key)) return false;
    existingKeys.add(key);
    return true;
  });
}

export function calculateDashboardStudyHours(
  sessions: StudySession[] = [],
  todayStr: string = getLocalDateString(),
): {
  todaySeconds: number;
  weekSeconds: number;
  monthSeconds: number;
} {
  const { start: weekStart, end: weekEnd } = getWeekBoundsForDate(todayStr);
  const monthPrefix = todayStr.slice(0, 7);

  let todaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;

  for (const s of sessions) {
    if (!DATE_PATTERN.test(s.studyDate)) continue;
    const secs = Math.max(0, Math.round(s.durationSeconds));
    if (s.studyDate === todayStr) {
      todaySeconds += secs;
    }
    if (s.studyDate >= weekStart && s.studyDate <= weekEnd) {
      weekSeconds += secs;
    }
    if (s.studyDate.startsWith(monthPrefix)) {
      monthSeconds += secs;
    }
  }

  return { todaySeconds, weekSeconds, monthSeconds };
}

/**
 * Merges globally shared Firestore questions with local unpublished drafts.
 * Shared questions are authoritative for any matching ID; local drafts not yet
 * synced to /sharedQuestions are preserved without duplication.
 */
export function mergeSharedAndLocalQuestions(
  sharedQuestions: MedicalQuestion[],
  localQuestions: MedicalQuestion[],
): MedicalQuestion[] {
  const sharedById = new Map<string, MedicalQuestion>();
  const merged: MedicalQuestion[] = [];

  for (const q of sharedQuestions) {
    const normalized: MedicalQuestion = { ...q, isShared: true };
    if (!sharedById.has(q.id)) {
      sharedById.set(q.id, normalized);
      merged.push(normalized);
    }
  }

  for (const localQ of localQuestions) {
    if (sharedById.has(localQ.id)) continue;
    // Keep only unpublished local drafts; previously-shared items absent from
    // the latest snapshot were deleted remotely by their author/admin.
    if (localQ.isShared) continue;
    merged.push(localQ);
  }

  return merged;
}

export function canUserManageQuestion(
  question: Pick<MedicalQuestion, 'ownerId' | 'isShared'>,
  currentUserId: string | null,
  isAdmin: boolean,
): boolean {
  if (!question.isShared) return true;
  if (!currentUserId) return false;
  if (isAdmin) return true;
  return Boolean(question.ownerId && question.ownerId === currentUserId);
}

export function getUnpublishedLocalQuestions(
  localQuestions: MedicalQuestion[],
  sharedIds: ReadonlySet<string>,
): MedicalQuestion[] {
  return localQuestions.filter((q) => !q.isShared && !sharedIds.has(q.id));
}

export function collectDeletableItemsForBox(input: {
  specialty: SpecialtyId;
  subareaName: string;
  lessonTopicName?: string;
  questions: MedicalQuestion[];
  customTopics: CustomTopicBox[];
  currentUserId: string | null;
  isAdmin: boolean;
}): {
  matchingQuestions: MedicalQuestion[];
  deletableQuestions: MedicalQuestion[];
  protectedQuestions: MedicalQuestion[];
  matchingBoxIds: string[];
} {
  const targetSubKey = normalizeTopicKey(input.subareaName);
  const targetLessonKey =
    input.lessonTopicName !== undefined ? normalizeTopicKey(input.lessonTopicName) : null;

  const matchingQuestions = input.questions.filter((q) => {
    if (q.specialty !== input.specialty) return false;
    if (normalizeTopicKey(resolveQuestionSubarea(q)) !== targetSubKey) return false;
    if (targetLessonKey !== null) {
      return normalizeTopicKey(resolveQuestionLessonTopic(q)) === targetLessonKey;
    }
    return true;
  });

  const deletableQuestions: MedicalQuestion[] = [];
  const protectedQuestions: MedicalQuestion[] = [];
  for (const q of matchingQuestions) {
    if (canUserManageQuestion(q, input.currentUserId, input.isAdmin)) {
      deletableQuestions.push(q);
    } else {
      protectedQuestions.push(q);
    }
  }

  const matchingBoxIds = input.customTopics
    .filter((box) => {
      if (box.specialty !== input.specialty) return false;
      if (normalizeTopicKey(box.subarea) !== targetSubKey) return false;
      if (targetLessonKey !== null) {
        return (
          box.lessonTopic.trim().length > 0 &&
          normalizeTopicKey(box.lessonTopic) === targetLessonKey
        );
      }
      return true;
    })
    .map((box) => box.id);

  return {
    matchingQuestions,
    deletableQuestions,
    protectedQuestions,
    matchingBoxIds,
  };
}

export function collectDeletableFlashcardItems(input: {
  specialty: SpecialtyId;
  subareaName?: string;
  lessonTopicName?: string;
  flashcards: Flashcard[];
  customTopics: CustomTopicBox[];
}): {
  matchingCardIds: string[];
  matchingBoxIds: string[];
} {
  const targetSubKey =
    input.subareaName !== undefined ? normalizeTopicKey(input.subareaName) : null;
  const targetLessonKey =
    input.lessonTopicName !== undefined ? normalizeTopicKey(input.lessonTopicName) : null;

  const matchingCardIds = input.flashcards
    .filter((card) => {
      if (card.specialty !== input.specialty) return false;
      if (targetSubKey !== null) {
        if (normalizeTopicKey(resolveFlashcardSubarea(card)) !== targetSubKey) return false;
      }
      if (targetLessonKey !== null) {
        if (normalizeTopicKey(resolveFlashcardLessonTopic(card)) !== targetLessonKey) return false;
      }
      return true;
    })
    .map((card) => card.id);

  const matchingBoxIds = input.customTopics
    .filter((box) => {
      if (box.specialty !== input.specialty) return false;
      if (targetSubKey !== null) {
        if (normalizeTopicKey(box.subarea) !== targetSubKey) return false;
      }
      if (targetLessonKey !== null) {
        return (
          box.lessonTopic.trim().length > 0 &&
          normalizeTopicKey(box.lessonTopic) === targetLessonKey
        );
      }
      return true;
    })
    .map((box) => box.id);

  return { matchingCardIds, matchingBoxIds };
}
