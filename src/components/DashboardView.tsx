import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FilePlus2,
  Flame,
  Layers,
  Pencil,
  Target,
  Timer,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  Flashcard,
  MedicalQuestion,
  QuestionAttempt,
  SimuladoResult,
  SpecialtyId,
  StudyActivityEntry,
  StudySession,
  StudyTask,
  UserStudyProfile,
} from '../types/study';
import {
  FIELD_LIMITS,
  SPECIALTY_MAP,
  calculateDashboardPeriodStats,
  calculateDashboardStudyHours,
  calculateOverallStats,
  calculateQuestionStreak,
  calculateSpecialtyStats,
  calculateWeeklyStudyProgress,
  daysUntilDate,
  formatDurationMMSS,
  formatStudyDurationPtBr,
  getLocalDateString,
  getWeakestSpecialty,
  isCardDue,
} from '../utils/studyEngine';

interface DashboardViewProps {
  profile: UserStudyProfile;
  questions: MedicalQuestion[];
  attempts: Record<string, QuestionAttempt>;
  questionActivityDates: string[];
  activityLog: StudyActivityEntry[];
  flashcards: Flashcard[];
  simulados: SimuladoResult[];
  tasks: StudyTask[];
  studySessions?: StudySession[];
  onNavigate: (tab: ActiveTab) => void;
  onFilterSpecialtyInBank: (specialty: SpecialtyId) => void;
  onOpenNewQuestion: () => void;
  onUpdateProfile: (next: UserStudyProfile) => void;
}

const DAILY_GOAL_PRESETS = [15, 20, 30, 50] as const;

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  questions,
  attempts,
  questionActivityDates,
  activityLog,
  flashcards,
  simulados,
  tasks,
  studySessions = [],
  onNavigate,
  onFilterSpecialtyInBank,
  onOpenNewQuestion,
  onUpdateProfile,
}) => {
  const [editingGoal, setEditingGoal] = useState(false);
  const [draftSpecialty, setDraftSpecialty] = useState(profile.targetSpecialty);
  const [draftExam, setDraftExam] = useState(profile.targetExam);
  const [draftDailyGoal, setDraftDailyGoal] = useState(String(profile.dailyQuestionGoal));
  const [draftExamDate, setDraftExamDate] = useState(profile.examDate);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const examInputRef = useRef<HTMLInputElement | null>(null);

  const today = getLocalDateString();
  const overall = calculateOverallStats(questions, attempts, today);
  const mergedQuestionDates = [
    ...questionActivityDates,
    ...activityLog.filter((e) => e.type === 'question' || e.type === 'simulado').map((e) => e.date),
  ];
  const streak = calculateQuestionStreak(attempts, simulados, mergedQuestionDates, today);
  const periodStats = calculateDashboardPeriodStats(activityLog, attempts, simulados, today);
  const studyHours = calculateDashboardStudyHours(studySessions, today);
  const specialtyStats = calculateSpecialtyStats(questions, attempts);
  const weakest = getWeakestSpecialty(specialtyStats);
  const dueFlashcards = flashcards.filter((c) => isCardDue(c, today));
  const weeklyProgress = calculateWeeklyStudyProgress(tasks);
  const daysLeft = daysUntilDate(profile.examDate, today);
  const latestSimulado = simulados[0] ?? null;

  const dailyProgressPct =
    profile.dailyQuestionGoal > 0
      ? Math.min(100, Math.round((overall.answeredToday / profile.dailyQuestionGoal) * 100))
      : 0;

  const previewDaysLeft = /^\d{4}-\d{2}-\d{2}$/.test(draftExamDate)
    ? daysUntilDate(draftExamDate, today)
    : null;

  // Focus first field and allow Escape to close when modal opens
  useEffect(() => {
    if (!editingGoal) return;
    const focusTimer = window.setTimeout(() => {
      examInputRef.current?.focus();
    }, 20);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingGoal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [editingGoal]);

  useEffect(() => {
    if (!savedBanner) return;
    const timer = window.setTimeout(() => setSavedBanner(false), 3500);
    return () => window.clearTimeout(timer);
  }, [savedBanner]);

  const handleOpenProfileEdit = () => {
    setDraftSpecialty(profile.targetSpecialty);
    setDraftExam(profile.targetExam);
    setDraftDailyGoal(String(profile.dailyQuestionGoal));
    setDraftExamDate(profile.examDate);
    setProfileError(null);
    setEditingGoal(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const spec = draftSpecialty.trim();
    const exam = draftExam.trim();
    const goal = Number(draftDailyGoal);

    if (exam.length < 2 || exam.length > FIELD_LIMITS.profileTargetExamMax) {
      setProfileError('Informe a banca ou prova alvo (entre 2 e 60 caracteres).');
      return;
    }
    if (spec.length < 2 || spec.length > FIELD_LIMITS.profileTargetSpecialtyMax) {
      setProfileError('Informe a especialidade pretendida (entre 2 e 80 caracteres).');
      return;
    }
    if (
      !Number.isInteger(goal) ||
      goal < FIELD_LIMITS.dailyGoalMin ||
      goal > FIELD_LIMITS.dailyGoalMax
    ) {
      setProfileError(
        `A meta diária deve ser um número inteiro entre ${FIELD_LIMITS.dailyGoalMin} e ${FIELD_LIMITS.dailyGoalMax} questões.`,
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draftExamDate)) {
      setProfileError('Informe uma data válida para a prova.');
      return;
    }

    onUpdateProfile({
      targetSpecialty: spec,
      targetExam: exam,
      dailyQuestionGoal: goal,
      examDate: draftExamDate,
    });
    setProfileError(null);
    setEditingGoal(false);
    setSavedBanner(true);
  };

  return (
    <div className="space-y-7">
      {/* Focal Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-50/80 dark:from-[#191013] via-white dark:via-[#121216] to-white dark:to-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-600/70 dark:via-red-600/70 to-transparent"
        />

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
              <span className="text-slate-800 dark:text-zinc-200 font-semibold">{profile.targetExam}</span>
              <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
              <span>Alvo: {profile.targetSpecialty}</span>
              <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
              <span className="text-slate-800 dark:text-zinc-200">
                <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-red-400">{daysLeft}</span>{' '}
                {daysLeft === 1 ? 'dia até a prova' : 'dias até a prova'}
              </span>
              <button
                type="button"
                onClick={handleOpenProfileEdit}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-red-400 bg-blue-50/80 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/30 rounded-md hover:bg-blue-100 dark:hover:bg-red-600/20 hover:text-blue-700 dark:hover:text-red-300 transition-colors cursor-pointer whitespace-nowrap"
                aria-label="Editar metas de estudo"
              >
                <Pencil className="w-3 h-3" />
                <span>Editar meta</span>
              </button>
              {savedBanner && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Metas atualizadas</span>
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Painel de Preparação para Residência Médica
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
              {questions.length === 0
                ? 'Cadastre suas questões por especialidade, ano e instituição com comentários por alternativa para liberar filtros, métricas por área e simulados cronometrados.'
                : weakest
                  ? `Sua menor taxa de acerto atual está em ${weakest.label} (${weakest.accuracyPercent}%). Priorize revisões direcionadas e simulados cronometrados.`
                  : 'Seu banco já está pronto. Resolva questões comentadas ou inicie um simulado cronometrado para mapear seu desempenho por área médica.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {questions.length === 0 ? (
              <button
                type="button"
                onClick={onOpenNewQuestion}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Adicionar primeira questão</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('simulados')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Timer className="w-4 h-4" />
                <span>Iniciar Simulado</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('questoes')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-slate-600 dark:text-zinc-400" />
              <span>Banco de Questões</span>
            </button>
          </div>
        </div>
      </section>

      {/* Daily Question Streak ("Foguinhos") Card */}
      <section
        aria-label="Sequência de dias fazendo questões"
        className={`relative overflow-hidden rounded-xl border p-5 sm:p-6 transition-colors ${
          streak.answeredToday
            ? 'bg-gradient-to-r from-blue-50/80 dark:from-[#1E110E] via-white dark:via-[#141216] to-white dark:to-[#121216] border-orange-500/35'
            : streak.streakAtRisk
              ? 'bg-gradient-to-r from-blue-50/70 dark:from-[#1A130E] via-white dark:via-[#121216] to-white dark:to-[#121216] border-amber-200 dark:border-amber-500/30'
              : 'bg-white dark:bg-[#121216] border-slate-200 dark:border-zinc-800'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          {/* Left: Main Flame Counter */}
          <div className="flex items-start sm:items-center gap-4">
            <div
              className={`w-14 h-14 rounded-xl border flex items-center justify-center shrink-0 ${
                streak.answeredToday
                  ? 'bg-gradient-to-br from-orange-500/25 to-blue-600/20 dark:to-red-600/25 border-orange-500/50'
                  : streak.streakAtRisk
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40'
                    : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800'
              }`}
            >
              <Flame
                className={`w-7 h-7 ${
                  streak.answeredToday
                    ? 'text-orange-400 fill-orange-500/80'
                    : streak.streakAtRisk
                      ? 'text-amber-700 dark:text-amber-400 fill-amber-500/30'
                      : 'text-slate-500 dark:text-zinc-600'
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50 leading-none">
                  {streak.currentStreak}
                </span>
                <span className="text-sm sm:text-base font-semibold text-slate-800 dark:text-zinc-200">
                  {streak.currentStreak === 1 ? 'dia seguido fazendo questões' : 'dias seguidos fazendo questões'}
                </span>
              </div>

              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                {streak.answeredToday
                  ? `Foguinho aceso hoje! Você já resolveu ${overall.answeredToday} ${
                      overall.answeredToday === 1 ? 'questão' : 'questões'
                    } hoje.`
                  : streak.streakAtRisk
                    ? `Responda pelo menos 1 questão hoje para não perder sua sequência de ${streak.currentStreak} ${
                        streak.currentStreak === 1 ? 'dia' : 'dias'
                      }.`
                    : 'Resolva pelo menos 1 questão hoje para acender o foguinho e iniciar sua sequência diária.'}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                <span>
                  Recorde:{' '}
                  <strong className="text-slate-700 dark:text-zinc-300 font-semibold">
                    {streak.bestStreak} {streak.bestStreak === 1 ? 'dia' : 'dias'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total ativo:{' '}
                  <strong className="text-slate-700 dark:text-zinc-300 font-semibold">
                    {streak.totalActiveDays} {streak.totalActiveDays === 1 ? 'dia' : 'dias'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Right: 7-Day Flame Strip */}
          <div
            aria-label="Últimos 7 dias de questões"
            className="grid grid-cols-7 gap-2 sm:gap-2.5 shrink-0"
          >
            {streak.last7Days.map((day) => (
              <div
                key={day.dateStr}
                className="flex flex-col items-center gap-1.5"
                title={`${day.dateStr}: ${day.active ? 'Questões resolvidas' : 'Sem questões registradas'}`}
              >
                <span
                  className={`text-[11px] font-medium ${
                    day.isToday ? 'text-blue-600 dark:text-red-400 font-semibold' : 'text-slate-500 dark:text-zinc-500'
                  }`}
                >
                  {day.isToday ? 'Hoje' : day.shortWeekday}
                </span>
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                    day.active
                      ? 'bg-gradient-to-b from-orange-500/20 to-blue-600/15 dark:to-red-600/20 border-orange-500/50'
                      : day.isToday
                        ? 'bg-slate-50 dark:bg-[#18181D] border-dashed border-blue-300 dark:border-red-500/50'
                        : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800/90'
                  }`}
                >
                  <Flame
                    className={`w-4 h-4 ${
                      day.active
                        ? 'text-orange-400 fill-orange-500/80'
                        : day.isToday
                          ? 'text-slate-500 dark:text-zinc-500'
                          : 'text-slate-400 dark:text-zinc-700'
                    }`}
                  />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                  {String(day.dayNumber).padStart(2, '0')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4-Column Flat KPI Strip — Resumo Semanal & Mensal */}
      <section aria-label="Indicadores semanais e mensais" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
            Resumo da Semana · Acumulado de {periodStats.monthName} de {periodStats.year}
          </span>
          <button
            type="button"
            onClick={() => onNavigate('aproveitamento')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline cursor-pointer"
          >
            <span>Ver Aproveitamento Geral (Mês e Ano)</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-zinc-800">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">Questões Resolvidas (Semana)</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                {periodStats.week.questionsAnswered}
              </span>
              <span className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                no mês: {periodStats.month.questionsAnswered}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
              Hoje: {overall.answeredToday} / {profile.dailyQuestionGoal} meta diária
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">Aproveitamento Semanal</div>
            <div className="mt-2 flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                {periodStats.week.questionsAnswered > 0
                  ? `${periodStats.week.accuracyPercent}%`
                  : '—'}
              </span>
              <span className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                {periodStats.month.correct === 1
                  ? '1 acerto'
                  : `${periodStats.month.correct} acertos`}{' '}
                ·{' '}
                {periodStats.month.incorrect === 1
                  ? '1 erro'
                  : `${periodStats.month.incorrect} erros`}{' '}
                no mês
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
              Na semana:{' '}
              {periodStats.week.correct === 1
                ? '1 acerto'
                : `${periodStats.week.correct} acertos`}{' '}
              ·{' '}
              {periodStats.week.incorrect === 1
                ? '1 erro'
                : `${periodStats.week.incorrect} erros`}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">Simulados Realizados (Semana)</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                {periodStats.week.simuladosCount}
              </span>
              <span className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                no mês: {periodStats.month.simuladosCount}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
              {periodStats.month.avgSimuladoScore !== null
                ? `Média em ${periodStats.monthName}: ${periodStats.month.avgSimuladoScore}%`
                : `Nenhum simulado em ${periodStats.monthName}`}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">Revisão Espaçada (Semana)</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-red-400">
                {periodStats.week.flashcardReviews}
              </span>
              <span className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                no mês: {periodStats.month.flashcardReviews}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
              Hoje: {dueFlashcards.length} pendentes · {flashcards.length} no baralho
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Core Workspace Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 5 Grandes Áreas Mastery Breakdown */}
        <section className="lg:col-span-7 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/80">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Desempenho nas 5 Grandes Áreas
                </h2>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                  Distribuição clássica das provas de residência (20% por grande área)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('questoes')}
                className="text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Abrir banco
              </button>
            </div>

            {questions.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-zinc-200">
                  Nenhuma questão cadastrada ainda
                </p>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Adicione questões das provas que você deseja treinar (ENARE, USP, UNIFESP, SUS-SP) para acompanhar seu aproveitamento em cada uma das 5 áreas médicas.
                </p>
                <button
                  type="button"
                  onClick={onOpenNewQuestion}
                  className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Cadastrar questão agora</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-200/80 dark:divide-zinc-800/70">
                {specialtyStats.map((stat) => {
                  const meta = SPECIALTY_MAP[stat.specialty];
                  const barWidth = stat.answered > 0 ? stat.accuracyPercent : 0;
                  return (
                    <div key={stat.specialty} className="py-3.5 first:pt-1 last:pb-1">
                      <div className="flex items-center justify-between gap-4 text-sm">
                        <button
                          type="button"
                          onClick={() => onFilterSpecialtyInBank(stat.specialty)}
                          className="font-medium text-slate-900 dark:text-zinc-100 hover:text-blue-700 dark:hover:text-red-400 transition-colors text-left cursor-pointer"
                        >
                          {stat.label}
                        </button>
                        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums shrink-0">
                          <span>
                            {stat.answered}/{stat.totalBank} q.
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-zinc-100 w-10 text-right">
                            {stat.answered > 0 ? `${stat.accuracyPercent}%` : '—'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 h-2 w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${barWidth}%`,
                            backgroundColor: meta.accentColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Daily Goal, Latest Simulado, & Quick Study Actions */}
        <section className="lg:col-span-5 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50 pb-4 border-b border-slate-200 dark:border-zinc-800/80">
              Rotina de Hoje
            </h2>

            {/* Daily Goal Progress */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-zinc-300 inline-flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-blue-600 dark:text-red-500" />
                  <span>Meta diária de questões</span>
                </span>
                <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200">
                  {overall.answeredToday} / {profile.dailyQuestionGoal} ({dailyProgressPct}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 dark:bg-[#DC2626] rounded-full transition-all duration-200"
                  style={{ width: `${dailyProgressPct}%` }}
                />
              </div>
            </div>

            {/* Latest Simulado */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-zinc-800/80">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Último Simulado</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('simulados')}
                  className="text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline cursor-pointer"
                >
                  Ver todos
                </button>
              </div>
              {latestSimulado ? (
                <div className="mt-2 space-y-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                    {latestSimulado.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums">
                    <span>
                      {latestSimulado.correctCount}/{latestSimulado.totalQuestions} acertos (
                      {latestSimulado.accuracyPercent}%)
                    </span>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                    <span>{formatDurationMMSS(latestSimulado.durationSeconds)}</span>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                    <span>{latestSimulado.completedDate}</span>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Nenhum simulado concluído ainda. Cadastre questões e teste seu ritmo de prova com cronômetro regressivo.
                </p>
              )}
            </div>

            {/* Study Action Links */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-zinc-800/80 space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('erros')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-lg bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-red-500/40 hover:bg-blue-50/80 dark:hover:bg-[#1E1A1C] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                      Caderno de Erros
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                      {overall.totalIncorrect === 0
                        ? 'Nenhum erro pendente para refazer'
                        : overall.totalIncorrect === 1
                          ? '1 questão pendente para refazer'
                          : `${overall.totalIncorrect} questões pendentes para refazer`}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('flashcards')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-lg bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-red-500/40 hover:bg-blue-50/80 dark:hover:bg-[#1E1A1C] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Layers className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                      Revisar Flashcards (SM-2)
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                      {dueFlashcards.length} pendentes para hoje
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('pomodoro')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-lg bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-red-500/40 hover:bg-blue-50/80 dark:hover:bg-[#1E1A1C] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Clock className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                      Foco &amp; Pomodoro
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums">
                      Hoje: {formatStudyDurationPtBr(studyHours.todaySeconds)} · Semana:{' '}
                      {formatStudyDurationPtBr(studyHours.weekSeconds)}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('cronograma')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-lg bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-red-500/40 hover:bg-blue-50/80 dark:hover:bg-[#1E1A1C] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Calendar className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                      Cronograma 2027
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                      {Math.round(weeklyProgress.completedMinutes / 60)}h de{' '}
                      {Math.round(weeklyProgress.plannedMinutes / 60)}h concluídas
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 shrink-0" />
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-red-500" />
              <span>Foco nas 5 Grandes Áreas</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              <span>{today}</span>
            </span>
          </div>
        </section>
      </div>

      {/* Dedicated Goal Editor Modal */}
      {editingGoal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-goal-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingGoal(false);
          }}
        >
          <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-4">
              <div>
                <h2 id="edit-goal-modal-title" className="text-lg font-semibold text-slate-900 dark:text-zinc-50">
                  Editar Metas de Estudo
                </h2>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                  Personalize sua banca alvo, especialidade, ritmo diário e data da prova.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGoal(false)}
                aria-label="Fechar janela de metas"
                className="p-2 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} noValidate className="p-6 space-y-4">
              <div>
                <label htmlFor="goal-exam" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                  Banca / Prova Alvo
                </label>
                <input
                  ref={examInputRef}
                  id="goal-exam"
                  type="text"
                  placeholder="Ex.: ENARE, USP-SP, UNIFESP, SUS-SP"
                  value={draftExam}
                  onChange={(e) => setDraftExam(e.target.value)}
                  maxLength={FIELD_LIMITS.profileTargetExamMax}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="goal-spec" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                  Especialidade Pretendida
                </label>
                <input
                  id="goal-spec"
                  type="text"
                  placeholder="Ex.: Clínica Médica, Cirurgia Geral, Dermatologia"
                  value={draftSpecialty}
                  onChange={(e) => setDraftSpecialty(e.target.value)}
                  maxLength={FIELD_LIMITS.profileTargetSpecialtyMax}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="goal-daily" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Meta Diária (questões)
                  </label>
                  <input
                    id="goal-daily"
                    type="number"
                    min={FIELD_LIMITS.dailyGoalMin}
                    max={FIELD_LIMITS.dailyGoalMax}
                    value={draftDailyGoal}
                    onChange={(e) => setDraftDailyGoal(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  <div className="mt-2 flex items-center gap-1.5">
                    {DAILY_GOAL_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDraftDailyGoal(String(preset))}
                        className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                          Number(draftDailyGoal) === preset
                            ? 'bg-blue-100 dark:bg-red-600/20 border-blue-300 dark:border-red-500/50 text-blue-700 dark:text-red-300 font-semibold'
                            : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="goal-date" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                    Data Prevista da Prova
                  </label>
                  <input
                    id="goal-date"
                    type="date"
                    value={draftExamDate}
                    onChange={(e) => setDraftExamDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  {previewDaysLeft !== null && (
                    <div className="mt-2 text-xs text-slate-600 dark:text-zinc-400">
                      Contagem:{' '}
                      <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-red-400">
                        {previewDaysLeft}
                      </span>{' '}
                      {previewDaysLeft === 1 ? 'dia restante' : 'dias restantes'}
                    </div>
                  )}
                </div>
              </div>

              {profileError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {profileError}
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                >
                  Salvar Meta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
