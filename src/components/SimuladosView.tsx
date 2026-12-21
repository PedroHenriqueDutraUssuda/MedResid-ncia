import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  Flag,
  Pause,
  Play,
  Scissors,
  Timer,
  XCircle,
} from 'lucide-react';
import type {
  MedicalQuestion,
  PerformanceTier,
  SimuladoBreakdownItem,
  SimuladoResult,
  SpecialtyId,
} from '../types/study';
import {
  SPECIALTIES,
  SPECIALTY_MAP,
  breakdownFromSimuladoResult,
  buildSimuladoQuestions,
  formatDurationMMSS,
  getAvailableInstitutions,
  getAvailableYears,
  getLocalDateString,
  gradeSimulado,
} from '../utils/studyEngine';

interface SimuladosViewProps {
  questions: MedicalQuestion[];
  simulados: SimuladoResult[];
  onCompleteSimulado: (result: SimuladoResult, answers: Record<string, number>, examQuestions: MedicalQuestion[]) => void;
  onOpenNewQuestion: () => void;
  onOpenErrorNotebook?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

const TIER_META: Record<PerformanceTier, { label: string; textClass: string }> = {
  forte: { label: 'Desempenho Forte (>= 80%)', textClass: 'text-emerald-400' },
  atencao: { label: 'Zona de Atenção (60–79%)', textClass: 'text-amber-400' },
  prioridade: { label: 'Prioridade de Revisão (< 60%)', textClass: 'text-rose-400' },
};

type ViewMode = 'setup' | 'running' | 'report';

export const SimuladosView: React.FC<SimuladosViewProps> = ({
  questions,
  simulados,
  onCompleteSimulado,
  onOpenNewQuestion,
  onOpenErrorNotebook,
}) => {
  const [mode, setMode] = useState<ViewMode>('setup');

  // Setup state
  const [title, setTitle] = useState('Simulado Geral · Padrão Residência');
  const [specialtyFilter, setSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');
  const [yearFilter, setYearFilter] = useState<number | 'todos'>('todos');
  const [institutionFilter, setInstitutionFilter] = useState<string | 'todas'>('todas');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [timePreset, setTimePreset] = useState<'padrao' | 'intensivo' | 'custom'>('padrao');
  const [customMinutes, setCustomMinutes] = useState<string>('60');
  const [setupError, setSetupError] = useState<string | null>(null);

  // Active exam state
  const [examQuestions, setExamQuestions] = useState<MedicalQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [eliminatedMap, setEliminatedMap] = useState<Record<string, number[]>>({});
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [autoSubmitted, setAutoSubmitted] = useState(false);

  // Report state (supports both just-finished session with full Q&A review AND historical reports)
  const [activeReport, setActiveReport] = useState<SimuladoResult | null>(null);
  const [reportBreakdown, setReportBreakdown] = useState<SimuladoBreakdownItem[]>([]);
  const [reportReviewQuestions, setReportReviewQuestions] = useState<MedicalQuestion[]>([]);
  const [reportAnswers, setReportAnswers] = useState<Record<string, number>>({});
  const [reviewFilter, setReviewFilter] = useState<'todas' | 'erradas'>('todas');

  const availableYears = useMemo(() => getAvailableYears(questions), [questions]);
  const availableInstitutions = useMemo(() => getAvailableInstitutions(questions), [questions]);

  const matchingPool = useMemo(
    () =>
      buildSimuladoQuestions(questions, {
        specialtyFilter,
        yearFilter,
        institutionFilter,
        count: 999,
      }),
    [questions, specialtyFilter, yearFilter, institutionFilter],
  );

  const effectiveCount = Math.min(Math.max(1, questionCount), Math.max(1, matchingPool.length));

  const computedMinutes = useMemo(() => {
    if (timePreset === 'padrao') return Math.max(3, effectiveCount * 3);
    if (timePreset === 'intensivo') return Math.max(2, effectiveCount * 2);
    const parsed = Number(customMinutes);
    return Number.isFinite(parsed) && parsed >= 1 ? Math.min(360, Math.round(parsed)) : 30;
  }, [timePreset, effectiveCount, customMinutes]);

  const finalizeExamRef = useRef<(timedOut: boolean) => void>(() => {});

  const finalizeExam = (timedOut: boolean) => {
    const graded = gradeSimulado(examQuestions, answers);
    const elapsedSeconds = Math.max(1, timeLimitSeconds - remainingSeconds);
    const result: SimuladoResult = {
      id: `sim-${Date.now()}`,
      title: title.trim() || 'Simulado de Residência',
      specialtyFilter,
      totalQuestions: graded.totalQuestions,
      correctCount: graded.correctCount,
      unansweredCount: graded.unansweredCount,
      accuracyPercent: graded.accuracyPercent,
      timeLimitSeconds,
      durationSeconds: timedOut ? timeLimitSeconds : elapsedSeconds,
      areaTotals: graded.areaTotals,
      areaCorrects: graded.areaCorrects,
      status: 'completed',
      completedDate: getLocalDateString(),
    };

    onCompleteSimulado(result, answers, examQuestions);
    setActiveReport(result);
    setReportBreakdown(graded.breakdown);
    setReportReviewQuestions(examQuestions);
    setReportAnswers(answers);
    setReviewFilter('todas');
    setAutoSubmitted(timedOut);
    setShowFinishConfirm(false);
    setMode('report');
  };

  finalizeExamRef.current = finalizeExam;

  useEffect(() => {
    if (mode !== 'running' || isPaused) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setTimeout(() => finalizeExamRef.current(true), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, isPaused]);

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    if (matchingPool.length === 0) {
      setSetupError('Não há questões cadastradas para estes filtros. Adicione questões no Banco primeiro.');
      return;
    }
    if (title.trim().length < 3) {
      setSetupError('Informe um nome para o simulado (mínimo 3 caracteres).');
      return;
    }
    if (timePreset === 'custom') {
      const mins = Number(customMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 360) {
        setSetupError('Informe um tempo personalizado entre 1 e 360 minutos.');
        return;
      }
    }

    const selectedQuestions = buildSimuladoQuestions(questions, {
      specialtyFilter,
      yearFilter,
      institutionFilter,
      count: effectiveCount,
    });
    const totalSecs = computedMinutes * 60;

    setExamQuestions(selectedQuestions);
    setCurrentIdx(0);
    setAnswers({});
    setFlaggedIds({});
    setEliminatedMap({});
    setTimeLimitSeconds(totalSecs);
    setRemainingSeconds(totalSecs);
    setIsPaused(false);
    setShowFinishConfirm(false);
    setAutoSubmitted(false);
    setMode('running');
  };

  const handleOpenHistoricalReport = (simulado: SimuladoResult) => {
    setActiveReport(simulado);
    setReportBreakdown(breakdownFromSimuladoResult(simulado));
    setReportReviewQuestions([]);
    setReportAnswers({});
    setAutoSubmitted(false);
    setMode('report');
  };

  const handleToggleEliminate = (qId: string, optIdx: number) => {
    setEliminatedMap((prev) => {
      const current = prev[qId] ?? [];
      return {
        ...prev,
        [qId]: current.includes(optIdx) ? current.filter((x) => x !== optIdx) : [...current, optIdx],
      };
    });
  };

  // =========================================================================
  // MODE 2: RUNNING EXAM
  // =========================================================================
  if (mode === 'running' && examQuestions.length > 0) {
    const activeQ = examQuestions[currentIdx];
    const answeredCount = Object.keys(answers).length;
    const unansweredCount = examQuestions.length - answeredCount;
    const isLowTime = timeLimitSeconds > 0 && remainingSeconds <= Math.ceil(timeLimitSeconds * 0.2);

    return (
      <div className="space-y-6">
        {/* Sticky Exam Telemetry Bar */}
        <section
          aria-label="Cabeçalho da prova em andamento"
          className="bg-[#121216] border border-zinc-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-zinc-50 truncate">{title}</h1>
            <div className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
              Questão {currentIdx + 1} de {examQuestions.length} · Respondidas: {answeredCount}/
              {examQuestions.length}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                isLowTime
                  ? 'border-red-500/60 bg-red-600/15 text-red-300'
                  : 'border-zinc-700 bg-[#18181D] text-zinc-100'
              }`}
              aria-live="off"
            >
              <Clock className={`w-4 h-4 shrink-0 ${isLowTime ? 'text-red-400' : 'text-red-500'}`} />
              <span>{formatDurationMMSS(remainingSeconds)}</span>
              {isLowTime && <span className="text-xs font-sans font-medium">· Tempo final</span>}
            </div>

            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700 rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{isPaused ? 'Retomar' : 'Pausar'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (unansweredCount > 0) {
                  setShowFinishConfirm(true);
                } else {
                  finalizeExam(false);
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer"
            >
              Finalizar Prova
            </button>
          </div>
        </section>

        {showFinishConfirm && (
          <div
            role="alertdialog"
            aria-labelledby="confirm-finish-title"
            className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h2 id="confirm-finish-title" className="text-sm font-semibold text-amber-200">
                  Você ainda tem {unansweredCount}{' '}
                  {unansweredCount === 1 ? 'questão em branco' : 'questões em branco'}
                </h2>
                <p className="text-xs text-amber-200/80 mt-0.5">
                  Deseja entregar a prova mesmo assim e gerar o relatório final de desempenho por área médica?
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowFinishConfirm(false)}
                className="px-3 py-1.5 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700 rounded-lg cursor-pointer"
              >
                Continuar respondendo
              </button>
              <button
                type="button"
                onClick={() => finalizeExam(false)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer"
              >
                Entregar prova agora
              </button>
            </div>
          </div>
        )}

        {isPaused ? (
          <section className="bg-[#121216] border border-zinc-800 rounded-xl p-12 text-center space-y-3">
            <h2 className="text-lg font-semibold text-zinc-50">Cronômetro pausado</h2>
            <p className="text-sm text-zinc-400">
              O enunciado fica oculto enquanto a prova está pausada para manter a fidelidade do treino.
            </p>
            <button
              type="button"
              onClick={() => setIsPaused(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Retomar Simulado</span>
            </button>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Active Exam Question Stage */}
            <article className="lg:col-span-8 bg-[#121216] border border-zinc-800 rounded-xl p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
                <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-zinc-400">
                  <span className="font-mono font-semibold text-red-400">
                    Questão {currentIdx + 1}
                  </span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="text-zinc-200">{activeQ.institution}</span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="font-mono tabular-nums">{activeQ.year}</span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span>{SPECIALTY_MAP[activeQ.specialty].label}</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setFlaggedIds((prev) => ({ ...prev, [activeQ.id]: !prev[activeQ.id] }))
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    flaggedIds[activeQ.id]
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-zinc-700 bg-[#18181D] text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{flaggedIds[activeQ.id] ? 'Marcada p/ revisão' : 'Revisar depois'}</span>
                </button>
              </div>

              <div className="text-[15px] text-zinc-200 leading-[1.7] whitespace-pre-line">
                {activeQ.vignette}
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-label={`Alternativas da questão ${currentIdx + 1}`}>
                {activeQ.options.map((optText, idx) => {
                  const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                  const isSelected = answers[activeQ.id] === idx;
                  const eliminated = (eliminatedMap[activeQ.id] ?? []).includes(idx);

                  return (
                    <div
                      key={letter}
                      className={`rounded-lg border transition-colors ${
                        isSelected
                          ? 'border-red-500 bg-red-600/12'
                          : 'border-zinc-800 bg-[#18181D] hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-start gap-2 p-3.5">
                        <button
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [activeQ.id]: idx }))
                          }
                          className="flex-1 flex items-start gap-3 text-left cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-6 h-6 rounded-md flex items-center justify-center text-xs font-mono font-semibold shrink-0 border ${
                              isSelected
                                ? 'bg-[#DC2626] text-white border-[#DC2626]'
                                : 'bg-[#121216] text-zinc-300 border-zinc-700'
                            }`}
                          >
                            {letter}
                          </span>
                          <span
                            className={`text-sm leading-relaxed ${
                              eliminated ? 'line-through text-zinc-500' : 'text-zinc-200'
                            }`}
                          >
                            {optText}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleEliminate(activeQ.id, idx)}
                          aria-label={`Riscar alternativa ${letter}`}
                          className={`p-1.5 rounded-md shrink-0 cursor-pointer ${
                            eliminated
                              ? 'text-zinc-100 bg-zinc-700'
                              : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800'
                          }`}
                        >
                          <Scissors className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700 rounded-lg hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Anterior</span>
                </button>

                {currentIdx < examQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(examQuestions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer"
                  >
                    <span>Próxima questão</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (unansweredCount > 0) {
                        setShowFinishConfirm(true);
                      } else {
                        finalizeExam(false);
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer"
                  >
                    Finalizar e Ver Relatório
                  </button>
                )}
              </div>
            </article>

            {/* Right Sidebar: Cartão-Resposta */}
            <aside className="lg:col-span-4 bg-[#121216] border border-zinc-800 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-50">Cartão-Resposta</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Clique em qualquer número para navegar rapidamente pela prova.
                </p>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {examQuestions.map((q, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = answers[q.id] !== undefined;
                  const isFlagged = Boolean(flaggedIds[q.id]);

                  let btnClass = 'bg-[#18181D] border-zinc-800 text-zinc-300 hover:border-zinc-600';
                  if (isCurrent) {
                    btnClass = 'bg-[#DC2626] border-[#DC2626] text-white font-semibold';
                  } else if (isFlagged) {
                    btnClass = 'bg-amber-500/15 border-amber-500/50 text-amber-300';
                  } else if (isAnswered) {
                    btnClass = 'bg-red-600/15 border-red-500/40 text-red-300 font-semibold';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      aria-label={`Ir para questão ${idx + 1}${isAnswered ? ', respondida' : ', em branco'}${isFlagged ? ', marcada para revisão' : ''}`}
                      className={`h-10 rounded-lg border text-xs font-mono tabular-nums transition-colors cursor-pointer ${btnClass}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-zinc-800/80 space-y-1.5 text-xs text-zinc-400">
                <div className="flex items-center justify-between">
                  <span>Respondidas</span>
                  <span className="font-mono tabular-nums font-medium text-zinc-100">
                    {answeredCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Em branco</span>
                  <span className="font-mono tabular-nums font-medium text-zinc-100">
                    {unansweredCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Marcadas p/ revisão</span>
                  <span className="font-mono tabular-nums font-medium text-zinc-100">
                    {Object.values(flaggedIds).filter(Boolean).length}
                  </span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE 3: FINAL PERFORMANCE REPORT BY MEDICAL AREA
  // =========================================================================
  if (mode === 'report' && activeReport) {
    const avgSecPerQ =
      activeReport.totalQuestions > 0
        ? Math.round(activeReport.durationSeconds / activeReport.totalQuestions)
        : 0;
    const weakestArea =
      reportBreakdown.length > 0
        ? [...reportBreakdown].sort((a, b) => a.accuracyPercent - b.accuracyPercent)[0]
        : null;
    const incorrectTotal = Math.max(
      0,
      activeReport.totalQuestions - activeReport.correctCount - activeReport.unansweredCount,
    );

    const visibleReviewQuestions =
      reviewFilter === 'erradas'
        ? reportReviewQuestions.filter((q) => reportAnswers[q.id] !== q.correctIndex)
        : reportReviewQuestions;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => setMode('setup')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar aos Simulados</span>
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
              Relatório Final de Desempenho
            </h1>
            <p className="text-sm text-zinc-400 mt-0.5">
              {activeReport.title} · Realizado em {activeReport.completedDate}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {incorrectTotal > 0 && onOpenErrorNotebook && (
              <button
                type="button"
                onClick={onOpenErrorNotebook}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
              >
                Refazer erros no Caderno de Erros ({incorrectTotal})
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('setup')}
              className="px-4 py-2 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700 rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              Configurar Novo Simulado
            </button>
          </div>
        </div>

        {autoSubmitted && (
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/35 rounded-xl text-xs font-medium text-amber-200">
            O tempo limite da prova se esgotou e o simulado foi entregue automaticamente com as respostas registradas até o momento.
          </div>
        )}

        {/* 4-Column Score Summary */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-[#121216] border border-zinc-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-zinc-800">
          <div className="p-5">
            <div className="text-xs font-medium text-zinc-400">Aproveitamento Final</div>
            <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-zinc-50">
              {activeReport.accuracyPercent}%
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              {activeReport.accuracyPercent >= 80
                ? 'Acima da nota de corte de referência'
                : activeReport.accuracyPercent >= 60
                  ? 'Em evolução — revise áreas críticas'
                  : 'Reforço prioritário recomendado'}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-zinc-400">Acertos</div>
            <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-emerald-400">
              {activeReport.correctCount}
              <span className="text-base text-zinc-500 font-normal">
                /{activeReport.totalQuestions}
              </span>
            </div>
            <div className="mt-1 text-xs text-zinc-500 tabular-nums">
              {incorrectTotal === 1 ? '1 erro' : `${incorrectTotal} erros`} ·{' '}
              {activeReport.unansweredCount} em branco
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-zinc-400">Tempo Total de Prova</div>
            <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-zinc-50">
              {formatDurationMMSS(activeReport.durationSeconds)}
            </div>
            <div className="mt-1 text-xs text-zinc-500 font-mono tabular-nums">
              Limite: {formatDurationMMSS(activeReport.timeLimitSeconds)}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-zinc-400">Ritmo Médio</div>
            <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-zinc-50">
              {formatDurationMMSS(avgSecPerQ)}
            </div>
            <div className="mt-1 text-xs text-zinc-500">por questão (referência: 03:00)</div>
          </div>
        </section>

        {/* Breakdown by Medical Area */}
        <section className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-800/80">
            <div>
              <h2 className="text-base font-semibold text-zinc-50">
                Desempenho por Área Médica
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Diagnóstico segmentado pelas grandes áreas cobradas no simulado
              </p>
            </div>
            {weakestArea && (
              <span className="text-xs font-medium text-zinc-300">
                Foco prioritário: <strong className="text-red-400">{weakestArea.label}</strong> ({weakestArea.accuracyPercent}%)
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-xs font-medium text-zinc-400">
                  <th className="py-2.5 pr-4">Área Médica</th>
                  <th className="py-2.5 px-3 text-right">Questões</th>
                  <th className="py-2.5 px-3 text-right">Acertos</th>
                  <th className="py-2.5 px-3 text-right">Erros / Branco</th>
                  <th className="py-2.5 px-3 text-right">Aproveitamento</th>
                  <th className="py-2.5 pl-4">Diagnóstico</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 text-sm">
                {reportBreakdown.map((item) => {
                  const meta = SPECIALTY_MAP[item.specialty];
                  const tierInfo = TIER_META[item.tier];
                  return (
                    <tr key={item.specialty}>
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-zinc-100">{item.label}</div>
                        <div className="mt-1.5 h-1.5 w-40 max-w-full bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${item.accuracyPercent}%`,
                              backgroundColor: meta.accentColor,
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-zinc-300">
                        {item.total}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums font-medium text-emerald-400">
                        {item.correct}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-zinc-400">
                        {item.incorrect + item.unanswered}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-zinc-50">
                        {item.accuracyPercent}%
                      </td>
                      <td className={`py-3.5 pl-4 text-xs font-medium ${tierInfo.textClass}`}>
                        {tierInfo.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Full Commented Answer Key Review (for the just-completed exam) */}
        {reportReviewQuestions.length > 0 && (
          <section className="bg-[#121216] border border-zinc-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
              <div>
                <h2 className="text-base font-semibold text-zinc-50">
                  Gabarito Comentado da Prova
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Revise sua marcação e os comentários de todas as alternativas corretas e incorretas.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-[#18181D] border border-zinc-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setReviewFilter('todas')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    reviewFilter === 'todas' ? 'bg-[#DC2626] text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Todas ({reportReviewQuestions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewFilter('erradas')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    reviewFilter === 'erradas' ? 'bg-[#DC2626] text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Somente erros / branco (
                  {reportReviewQuestions.filter((q) => reportAnswers[q.id] !== q.correctIndex).length}
                  )
                </button>
              </div>
            </div>

            {visibleReviewQuestions.length === 0 ? (
              <p className="py-6 text-center text-sm text-emerald-400 font-medium">
                Parabéns! Você acertou todas as questões deste simulado.
              </p>
            ) : (
              <div className="space-y-6">
                {visibleReviewQuestions.map((q) => {
                  const originalNum = reportReviewQuestions.findIndex((item) => item.id === q.id) + 1;
                  const chosen = reportAnswers[q.id];
                  const isCorrect = chosen === q.correctIndex;

                  return (
                    <article
                      key={q.id}
                      className="bg-[#16161B] border border-zinc-800 rounded-xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-medium text-zinc-400">
                          <span className="font-mono font-semibold text-zinc-100">
                            Questão {originalNum}
                          </span>{' '}
                          · {q.institution} · {q.year} · {SPECIALTY_MAP[q.specialty].label} ·{' '}
                          {q.subtopic}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            isCorrect ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Acerto</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              <span>
                                {chosen === undefined
                                  ? `Em branco (Gabarito: ${OPTION_LETTERS[q.correctIndex]})`
                                  : `Marcou ${OPTION_LETTERS[chosen]} (Gabarito: ${OPTION_LETTERS[q.correctIndex]})`}
                              </span>
                            </>
                          )}
                        </span>
                      </div>

                      <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-line">
                        {q.vignette}
                      </p>

                      <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-lg overflow-hidden">
                        {q.options.map((opt, idx) => {
                          const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                          const isOptCorrect = idx === q.correctIndex;
                          const isOptChosen = idx === chosen;
                          return (
                            <div
                              key={letter}
                              className={`p-3.5 ${isOptCorrect ? 'bg-emerald-500/[0.06]' : 'bg-[#121216]'}`}
                            >
                              <div className="text-xs font-semibold flex flex-wrap items-center gap-x-2">
                                <span className={isOptCorrect ? 'text-emerald-300' : 'text-zinc-200'}>
                                  Alternativa {letter}
                                </span>
                                <span className="text-zinc-600">·</span>
                                <span className={isOptCorrect ? 'text-emerald-400' : 'text-rose-400'}>
                                  {isOptCorrect ? 'Correta' : 'Incorreta'}
                                </span>
                                {isOptChosen && (
                                  <>
                                    <span className="text-zinc-600">·</span>
                                    <span className="text-zinc-400">Sua resposta</span>
                                  </>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-zinc-400">{opt}</p>
                              <p className="mt-1.5 text-xs sm:text-sm text-zinc-200 leading-relaxed">
                                {q.optionComments[idx] || 'Sem comentário cadastrado.'}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODE 1: SIMULADO CONFIGURATOR & HISTORY
  // =========================================================================
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
          Simulados Cronometrados
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Reproduza condições reais de prova de residência médica com cronômetro, cartão-resposta e relatório final por área médica.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Exam Builder */}
        <section className="lg:col-span-7 bg-[#121216] border border-zinc-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-zinc-50 pb-4 border-b border-zinc-800/80">
            Montar Novo Simulado
          </h2>

          {questions.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm font-medium text-zinc-200">
                Cadastre questões no Banco para montar simulados
              </p>
              <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                Os simulados cronometrados utilizam as questões cadastradas no seu banco, balanceando automaticamente as 5 Grandes Áreas quando você escolhe a opção geral.
              </p>
              <button
                type="button"
                onClick={onOpenNewQuestion}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Adicionar questões no Banco</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleStartExam} className="mt-5 space-y-5">
              <div>
                <label htmlFor="sim-title" className="block text-xs font-medium text-zinc-300 mb-1">
                  Nome do Simulado
                </label>
                <input
                  id="sim-title"
                  type="text"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="sim-spec" className="block text-xs font-medium text-zinc-300 mb-1">
                    Área Médica
                  </label>
                  <select
                    id="sim-spec"
                    value={specialtyFilter}
                    onChange={(e) => setSpecialtyFilter(e.target.value as SpecialtyId | 'todas')}
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="todas">Todas as 5 Áreas (Balanceado)</option>
                    {SPECIALTIES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sim-year" className="block text-xs font-medium text-zinc-300 mb-1">
                    Ano
                  </label>
                  <select
                    id="sim-year"
                    value={String(yearFilter)}
                    onChange={(e) =>
                      setYearFilter(e.target.value === 'todos' ? 'todos' : Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-sm tabular-nums bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="todos">Todos os Anos</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="sim-inst" className="block text-xs font-medium text-zinc-300 mb-1">
                    Instituição
                  </label>
                  <select
                    id="sim-inst"
                    value={institutionFilter}
                    onChange={(e) => setInstitutionFilter(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="todas">Todas as Instituições</option>
                    {availableInstitutions.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Question Count & Timer Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sim-count" className="block text-xs font-medium text-zinc-300 mb-1">
                    Número de Questões (disponíveis: {matchingPool.length})
                  </label>
                  <input
                    id="sim-count"
                    type="number"
                    min={1}
                    max={Math.max(1, matchingPool.length)}
                    value={Math.min(questionCount, Math.max(1, matchingPool.length))}
                    onChange={(e) => setQuestionCount(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="sim-timer-preset" className="block text-xs font-medium text-zinc-300 mb-1">
                    Regime de Tempo
                  </label>
                  <select
                    id="sim-timer-preset"
                    value={timePreset}
                    onChange={(e) =>
                      setTimePreset(e.target.value as 'padrao' | 'intensivo' | 'custom')
                    }
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  >
                    <option value="padrao">Padrão Residência (3 min / questão)</option>
                    <option value="intensivo">Ritmo Intensivo (2 min / questão)</option>
                    <option value="custom">Tempo Personalizado</option>
                  </select>
                </div>
              </div>

              {timePreset === 'custom' && (
                <div>
                  <label htmlFor="sim-custom-min" className="block text-xs font-medium text-zinc-300 mb-1">
                    Duração total (minutos)
                  </label>
                  <input
                    id="sim-custom-min"
                    type="number"
                    min={1}
                    max={360}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    className="w-40 px-3 py-2 text-sm font-mono tabular-nums bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  />
                </div>
              )}

              {/* Summary Preview */}
              <div className="p-4 bg-[#18181D] border border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
                <div className="space-y-0.5">
                  <div className="font-medium text-zinc-100">
                    Configuração pronta:{' '}
                    <span className="font-mono tabular-nums text-red-400">
                      {matchingPool.length > 0 ? effectiveCount : 0} questões
                    </span>
                  </div>
                  <div>
                    Cronômetro regressivo de{' '}
                    <span className="font-mono tabular-nums font-medium text-zinc-200">
                      {computedMinutes} min ({formatDurationMMSS(computedMinutes * 60)})
                    </span>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={matchingPool.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Timer className="w-4 h-4" />
                  <span>Iniciar Simulado</span>
                </button>
              </div>

              {setupError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {setupError}
                </p>
              )}
            </form>
          )}
        </section>

        {/* Right: History */}
        <section className="lg:col-span-5 bg-[#121216] border border-zinc-800 rounded-xl p-6">
          <h2 className="text-base font-semibold text-zinc-50 pb-4 border-b border-zinc-800/80">
            Histórico de Simulados ({simulados.length})
          </h2>

          {simulados.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-zinc-300">Nenhum simulado concluído</p>
              <p className="mt-1 text-xs text-zinc-500">
                Seus resultados e relatórios por área médica aparecerão aqui após o primeiro teste.
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-800/70">
              {simulados.map((sim) => (
                <li key={sim.id} className="py-3.5 first:pt-1 last:pb-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-100 truncate">{sim.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400 font-mono tabular-nums">
                        <span>{sim.completedDate}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span>
                          {sim.correctCount}/{sim.totalQuestions} ({sim.accuracyPercent}%)
                        </span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span>{formatDurationMMSS(sim.durationSeconds)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenHistoricalReport(sim)}
                      className="text-xs font-medium text-red-400 hover:text-red-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ver relatório
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
