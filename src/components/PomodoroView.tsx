import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Coffee,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import type { ActiveTab, SpecialtyId, StudySession, StudySessionMode } from '../types/study';
import {
  SPECIALTIES,
  SPECIALTY_MAP,
  STUDY_SESSION_LIMITS,
  aggregateStudyHoursAnalytics,
  formatDurationMMSS,
  formatStudyDurationPtBr,
  getLocalDateString,
  validateStudySessionInput,
} from '../utils/studyEngine';

export interface LiveTimerSnapshot {
  mode: 'pomodoro' | 'cronometro';
  specialty: SpecialtyId;
  topic: string;
  phase: 'focus' | 'break';
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  isRunning: boolean;
  elapsedSeconds: number;
  remainingSeconds: number;
}

interface PomodoroViewProps {
  sessions: StudySession[];
  timer: LiveTimerSnapshot;
  lastCompletionNotice: string | null;
  onDismissNotice: () => void;
  onChangeMode: (mode: 'pomodoro' | 'cronometro') => void;
  onChangeSpecialty: (specialty: SpecialtyId) => void;
  onChangeTopic: (topic: string) => void;
  onChangePomodoroPreset: (focusMinutes: number, breakMinutes: number) => void;
  onSwitchPhase: (phase: 'focus' | 'break') => void;
  onStartPause: () => void;
  onReset: () => void;
  onFinishAndLogTimer: () => boolean;
  onLogManualSession: (input: {
    specialty: SpecialtyId;
    mode: StudySessionMode;
    topic: string;
    durationSeconds: number;
    studyDate: string;
  }) => string | null;
  onDeleteSession: (sessionId: string) => void;
  onScheduleSpacedReviews?: (input: {
    topic: string;
    specialty: SpecialtyId;
    durationMinutes?: number;
  }) => number;
  onNavigate?: (tab: ActiveTab) => void;
}

const POMODORO_PRESETS = [
  { label: '25 / 5 min', subtitle: 'Clássico', focus: 25, brk: 5 },
  { label: '50 / 10 min', subtitle: 'Intenso', focus: 50, brk: 10 },
  { label: '40 / 10 min', subtitle: 'Residência', focus: 40, brk: 10 },
] as const;

const MODE_BADGE_LABELS: Record<StudySessionMode, string> = {
  pomodoro: 'Pomodoro',
  cronometro: 'Cronômetro',
  manual: 'Manual',
};

export const PomodoroView: React.FC<PomodoroViewProps> = ({
  sessions,
  timer,
  lastCompletionNotice,
  onDismissNotice,
  onChangeMode,
  onChangeSpecialty,
  onChangeTopic,
  onChangePomodoroPreset,
  onSwitchPhase,
  onStartPause,
  onReset,
  onFinishAndLogTimer,
  onLogManualSession,
  onDeleteSession,
  onScheduleSpacedReviews,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'timer' | 'manual'>('timer');
  const [manualSpecialty, setManualSpecialty] = useState<SpecialtyId>(timer.specialty);
  const [manualMinutes, setManualMinutes] = useState('60');
  const [manualDate, setManualDate] = useState(() => getLocalDateString());
  const [manualTopic, setManualTopic] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);
  const [reviewScheduledMsg, setReviewScheduledMsg] = useState<string | null>(null);
  const [customFocusInput, setCustomFocusInput] = useState(String(timer.pomodoroFocusMinutes));
  const [customBreakInput, setCustomBreakInput] = useState(String(timer.pomodoroBreakMinutes));

  const today = getLocalDateString();

  const todaySessions = useMemo(
    () => sessions.filter((s) => s.studyDate === today),
    [sessions, today],
  );
  const todayTotalSeconds = useMemo(
    () => todaySessions.reduce((sum, s) => sum + s.durationSeconds, 0),
    [todaySessions],
  );
  const allTimeAnalytics = useMemo(
    () => aggregateStudyHoursAnalytics(sessions),
    [sessions],
  );
  const recentSessions = useMemo(
    () => [...sessions].sort((a, b) => b.studyDate.localeCompare(a.studyDate)).slice(0, 20),
    [sessions],
  );

  const displayedClock =
    timer.mode === 'pomodoro'
      ? formatDurationMMSS(timer.remainingSeconds)
      : formatDurationMMSS(timer.elapsedSeconds);

  const pomodoroTargetSeconds =
    (timer.phase === 'focus' ? timer.pomodoroFocusMinutes : timer.pomodoroBreakMinutes) * 60;
  const pomodoroProgressPercent =
    timer.mode === 'pomodoro' && pomodoroTargetSeconds > 0
      ? Math.min(100, Math.round((timer.elapsedSeconds / pomodoroTargetSeconds) * 100))
      : 0;

  const canFinishAndLog =
    (timer.mode === 'cronometro' || timer.phase === 'focus') && timer.elapsedSeconds >= 60;

  const handleApplyCustomPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const f = Math.min(180, Math.max(5, Math.round(Number(customFocusInput) || 25)));
    const b = Math.min(60, Math.max(1, Math.round(Number(customBreakInput) || 5)));
    setCustomFocusInput(String(f));
    setCustomBreakInput(String(b));
    onChangePomodoroPreset(f, b);
  };

  const handleSubmitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const minutes = Number(manualMinutes);
    const durationSeconds = Math.round(minutes * 60);
    const validationErr = validateStudySessionInput({
      specialty: manualSpecialty,
      mode: 'manual',
      durationSeconds,
      topic: manualTopic.trim(),
      studyDate: manualDate,
    });
    if (validationErr) {
      setManualError(validationErr);
      setManualSuccess(null);
      return;
    }

    const err = onLogManualSession({
      specialty: manualSpecialty,
      mode: 'manual',
      topic: manualTopic.trim(),
      durationSeconds,
      studyDate: manualDate,
    });
    if (err) {
      setManualError(err);
      setManualSuccess(null);
      return;
    }

    setManualError(null);
    setManualSuccess(
      `${formatStudyDurationPtBr(durationSeconds)} registrados em ${SPECIALTY_MAP[manualSpecialty].label}.`,
    );
    setManualTopic('');
  };

  const activeSpecMeta = SPECIALTY_MAP[timer.specialty];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Cronômetro &amp; Pomodoro
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
            Registre suas horas líquidas por grande área médica. O cronômetro continua ativo mesmo se você navegar para Questões ou Flashcards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('aproveitamento')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
              <span>Ver no Aproveitamento Geral</span>
            </button>
          )}

          <div
            role="tablist"
            aria-label="Modo de registro de horas líquidas"
            className="inline-flex items-center p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'timer' && timer.mode === 'pomodoro'}
              onClick={() => {
                setActiveTab('timer');
                onChangeMode('pomodoro');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'timer' && timer.mode === 'pomodoro'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              Pomodoro
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'timer' && timer.mode === 'cronometro'}
              onClick={() => {
                setActiveTab('timer');
                onChangeMode('cronometro');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'timer' && timer.mode === 'cronometro'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              Cronômetro Livre
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'manual'}
              onClick={() => setActiveTab('manual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'manual'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              Registro Manual
            </button>
          </div>
        </div>
      </div>

      {/* Completion Banner */}
      {lastCompletionNotice && (
        <div
          role="status"
          className="p-4 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-xl flex flex-wrap items-center justify-between gap-3 text-sm text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>{lastCompletionNotice}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onScheduleSpacedReviews && timer.topic.trim().length >= 3 && (
              <button
                type="button"
                onClick={() => {
                  const count = onScheduleSpacedReviews({
                    topic: timer.topic.trim(),
                    specialty: timer.specialty,
                    durationMinutes: 30,
                  });
                  if (count > 0) {
                    setReviewScheduledMsg(
                      `Revisões 1 / 7 / 15 / 30 dias agendadas para "${timer.topic.trim()}" no Cronograma 2027.`,
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Agendar revisões 1/7/15/30d</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismissNotice}
              className="px-2.5 py-1.5 text-xs text-emerald-700 dark:text-emerald-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {reviewScheduledMsg && (
        <div
          role="status"
          className="p-3.5 bg-blue-50/80 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/35 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-blue-800 dark:text-red-200"
        >
          <span>{reviewScheduledMsg}</span>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('cronograma')}
              className="font-semibold text-blue-700 dark:text-red-300 underline hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Abrir Cronograma 2027
            </button>
          )}
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Timer Stage or Manual Log Form */}
        <section className="lg:col-span-7 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8 space-y-6">
          {activeTab === 'timer' ? (
            <>
              {/* Grande Área Selector */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Grande Área em estudo
                  </span>
                  <span
                    className="text-xs font-semibold"
                    style={{ color: activeSpecMeta.accentColor }}
                  >
                    {activeSpecMeta.label}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {SPECIALTIES.map((spec) => {
                    const isSelected = timer.specialty === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        onClick={() => onChangeSpecialty(spec.id)}
                        aria-pressed={isSelected}
                        className={`relative px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors text-left overflow-hidden cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-red-600/15 border-blue-300 dark:border-red-500/50 text-slate-900 dark:text-zinc-50 font-semibold'
                            : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 top-0 h-[2px]"
                          style={{ backgroundColor: spec.accentColor }}
                        />
                        <span className="truncate block">{spec.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Topic Input */}
              <div>
                <label
                  htmlFor="pomodoro-topic-input"
                  className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5"
                >
                  Tema / Aula (opcional)
                </label>
                <input
                  id="pomodoro-topic-input"
                  type="text"
                  maxLength={STUDY_SESSION_LIMITS.topicMax}
                  placeholder="Ex.: Síndrome Coronariana Aguda, Pré-eclâmpsia, ATLS..."
                  value={timer.topic}
                  onChange={(e) => onChangeTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                />
              </div>

              {/* Pomodoro Phase + Presets */}
              {timer.mode === 'pomodoro' && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="inline-flex items-center p-1 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => onSwitchPhase('focus')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        timer.phase === 'focus'
                          ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" />
                      <span>Foco ({timer.pomodoroFocusMinutes}m)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchPhase('break')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        timer.phase === 'break'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      <span>Pausa ({timer.pomodoroBreakMinutes}m)</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {POMODORO_PRESETS.map((preset) => {
                      const active =
                        timer.pomodoroFocusMinutes === preset.focus &&
                        timer.pomodoroBreakMinutes === preset.brk;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setCustomFocusInput(String(preset.focus));
                            setCustomBreakInput(String(preset.brk));
                            onChangePomodoroPreset(preset.focus, preset.brk);
                          }}
                          className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-100 dark:bg-red-600/20 border-blue-300 dark:border-red-500/50 text-blue-700 dark:text-red-300 font-semibold'
                              : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Big Tabular Clock Display */}
              <div className="bg-slate-50 dark:bg-[#0C0C0F] border border-slate-200 dark:border-zinc-800/90 rounded-xl p-6 sm:p-8 text-center space-y-5">
                <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                  {timer.mode === 'pomodoro'
                    ? timer.phase === 'focus'
                      ? `Bloco de Foco · ${activeSpecMeta.label}`
                      : 'Intervalo de Descanso (não conta nas horas líquidas)'
                    : `Cronômetro Livre (Horas Líquidas) · ${activeSpecMeta.label}`}
                </div>

                <div
                  aria-live="off"
                  data-testid="pomodoro-clock-display"
                  className="text-5xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-zinc-50"
                >
                  {displayedClock}
                </div>

                {timer.mode === 'pomodoro' && (
                  <div className="max-w-md mx-auto space-y-1.5">
                    <div className="h-2 w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          timer.phase === 'focus' ? 'bg-blue-600 dark:bg-[#DC2626]' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pomodoroProgressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                      {pomodoroProgressPercent}% concluído
                    </div>
                  </div>
                )}

                {/* Primary Controls */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onStartPause}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    {timer.isRunning ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>Pausar</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>{timer.elapsedSeconds > 0 ? 'Continuar' : 'Iniciar'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onReset}
                    disabled={timer.elapsedSeconds === 0 && !timer.isRunning}
                    className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Zerar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onFinishAndLogTimer()}
                    disabled={!canFinishAndLog}
                    className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-600/20 border border-emerald-200 dark:border-emerald-500/40 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-600/30 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <Square className="w-4 h-4" />
                    <span>Finalizar e salvar horas</span>
                  </button>
                </div>

                {!canFinishAndLog && timer.elapsedSeconds > 0 && timer.phase === 'focus' && (
                  <p className="text-xs text-slate-500 dark:text-zinc-500">
                    Complete pelo menos 1 minuto para registrar a sessão nas suas horas líquidas.
                  </p>
                )}
              </div>

              {/* Custom Pomodoro Duration Strip */}
              {timer.mode === 'pomodoro' && (
                <form
                  onSubmit={handleApplyCustomPreset}
                  className="flex flex-wrap items-end gap-3 pt-2 border-t border-slate-200 dark:border-zinc-800/80"
                >
                  <div>
                    <label htmlFor="custom-focus-min" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                      Foco (min)
                    </label>
                    <input
                      id="custom-focus-min"
                      type="number"
                      min={5}
                      max={180}
                      value={customFocusInput}
                      onChange={(e) => setCustomFocusInput(e.target.value)}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="custom-break-min" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                      Pausa (min)
                    </label>
                    <input
                      id="custom-break-min"
                      type="number"
                      min={1}
                      max={60}
                      value={customBreakInput}
                      onChange={(e) => setCustomBreakInput(e.target.value)}
                      className="w-20 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 cursor-pointer"
                  >
                    Aplicar tempo personalizado
                  </button>
                </form>
              )}
            </>
          ) : (
            /* Manual Study Hours Entry Form */
            <form onSubmit={handleSubmitManual} noValidate className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Registrar Horas Líquidas Manualmente
                </h2>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                  Estudou por livro, aula presencial ou PDF offline? Lance o tempo líquido direto na grande área correspondente.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="manual-specialty" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Grande Área
                  </label>
                  <select
                    id="manual-specialty"
                    value={manualSpecialty}
                    onChange={(e) => setManualSpecialty(e.target.value as SpecialtyId)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  >
                    {SPECIALTIES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="manual-date" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Data do estudo
                  </label>
                  <input
                    id="manual-date"
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="manual-minutes" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Tempo líquido (minutos)
                  </label>
                  <input
                    id="manual-minutes"
                    type="number"
                    min={1}
                    max={720}
                    value={manualMinutes}
                    onChange={(e) => setManualMinutes(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[25, 45, 60, 90, 120].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setManualMinutes(String(m))}
                        className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md border cursor-pointer ${
                          Number(manualMinutes) === m
                            ? 'bg-blue-100 dark:bg-red-600/20 border-blue-300 dark:border-red-500/50 text-blue-700 dark:text-red-300 font-semibold'
                            : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        {m} min
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="manual-topic" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Tema / Assunto (opcional)
                  </label>
                  <input
                    id="manual-topic"
                    type="text"
                    maxLength={STUDY_SESSION_LIMITS.topicMax}
                    placeholder="Ex.: Nefrologia — Glomerulopatias"
                    value={manualTopic}
                    onChange={(e) => setManualTopic(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              {manualError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {manualError}
                </p>
              )}

              {manualSuccess && (
                <div
                  role="status"
                  className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-lg text-xs text-emerald-700 dark:text-emerald-300"
                >
                  {manualSuccess}
                </div>
              )}

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Horas Líquidas</span>
              </button>
            </form>
          )}
        </section>

        {/* Right: Today's Summary + Specialty Breakdown + Recent Log */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Today & Total KPI Card */}
          <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl grid grid-cols-2 divide-x divide-slate-200 dark:divide-zinc-800">
            <div className="p-5">
              <div className="text-xs text-slate-600 dark:text-zinc-400">Horas Líquidas Hoje</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-red-400">
                {formatStudyDurationPtBr(todayTotalSeconds)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
                {todaySessions.length}{' '}
                {todaySessions.length === 1 ? 'sessão hoje' : 'sessões hoje'}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-600 dark:text-zinc-400">Total Acumulado</div>
              <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                {formatStudyDurationPtBr(allTimeAnalytics.totalSeconds)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
                {allTimeAnalytics.sessionCount}{' '}
                {allTimeAnalytics.sessionCount === 1 ? 'sessão total' : 'sessões totais'}
              </div>
            </div>
          </div>

          {/* Per-Specialty Distribution */}
          <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
              Horas Líquidas por Grande Área
            </h2>
            <div className="space-y-3">
              {allTimeAnalytics.bySpecialty.map((item) => (
                <div key={item.specialty} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">{item.label}</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-zinc-300 shrink-0">
                      {formatStudyDurationPtBr(item.seconds)}
                      {item.seconds > 0 && (
                        <span className="text-slate-500 dark:text-zinc-500 ml-1.5">({item.sharePercent}%)</span>
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${item.sharePercent}%`,
                        backgroundColor: item.accentColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Study Sessions */}
          <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
              Histórico Recente ({recentSessions.length})
            </h2>
            {recentSessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-500 py-3 leading-relaxed">
                Nenhuma sessão registrada ainda. Inicie o Pomodoro, o Cronômetro Livre ou lance suas horas no Registro Manual.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200/80 dark:divide-zinc-800/70 max-h-72 overflow-y-auto -mx-2 px-2">
                {recentSessions.map((sess) => {
                  const meta = SPECIALTY_MAP[sess.specialty];
                  return (
                    <li
                      key={sess.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: meta.accentColor }}
                          />
                          <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {meta.shortLabel}
                          </span>
                          <span className="text-slate-500 dark:text-zinc-500">·</span>
                          <span className="font-mono tabular-nums text-blue-600 dark:text-red-400 font-semibold">
                            {formatStudyDurationPtBr(sess.durationSeconds)}
                          </span>
                          <span className="text-slate-500 dark:text-zinc-500">·</span>
                          <span className="text-slate-600 dark:text-zinc-400">{MODE_BADGE_LABELS[sess.mode]}</span>
                        </div>
                        <div className="text-slate-500 dark:text-zinc-500 mt-0.5 truncate">
                          <span className="font-mono tabular-nums">{sess.studyDate}</span>
                          {sess.topic ? ` · ${sess.topic}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(sess.id)}
                        aria-label={`Excluir sessão de ${meta.label}`}
                        className="p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 rounded-md shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
