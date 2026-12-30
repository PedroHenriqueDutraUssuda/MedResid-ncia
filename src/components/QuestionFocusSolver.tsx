import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCcw,
  Scissors,
  XCircle,
} from 'lucide-react';
import type { ActiveTab, MedicalQuestion, QuestionAttempt, SpecialtyId } from '../types/study';
import {
  SPECIALTY_MAP,
  resolveQuestionLessonTopic,
  resolveQuestionSubarea,
} from '../utils/studyEngine';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

interface QuestionFocusSolverProps {
  questions: MedicalQuestion[];
  activeIndex: number;
  attempts: Record<string, QuestionAttempt>;
  onSelectIndex: (nextIndex: number) => void;
  onAnswerQuestion: (question: MedicalQuestion, selectedIndex: number) => void;
  onCreateFlashcardFromQuestion?: (question: MedicalQuestion) => boolean;
  onScheduleSpacedReviews?: (input: {
    topic: string;
    specialty: SpecialtyId;
    baseDate?: string;
    durationMinutes?: number;
  }) => number;
  blockTopicContext?: {
    topic: string;
    specialty: SpecialtyId;
  };
  onNavigate?: (tab: ActiveTab) => void;
  onBack: () => void;
  /** When true (e.g. Caderno de Erros), hides prior wrong answer until redone in this session */
  spoilerFreeMode?: boolean;
}

export const QuestionFocusSolver: React.FC<QuestionFocusSolverProps> = ({
  questions,
  activeIndex,
  attempts,
  onSelectIndex,
  onAnswerQuestion,
  onCreateFlashcardFromQuestion,
  onScheduleSpacedReviews,
  blockTopicContext,
  onNavigate,
  onBack,
  spoilerFreeMode = false,
}) => {
  const safeIndex = Math.min(Math.max(0, activeIndex), Math.max(0, questions.length - 1));
  const activeQuestion = questions[safeIndex] ?? null;

  const [pendingOption, setPendingOption] = useState<number | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [eliminatedByQ, setEliminatedByQ] = useState<Record<string, number[]>>({});
  const [sessionOutcomes, setSessionOutcomes] = useState<
    Record<string, { selectedIndex: number; isCorrect: boolean }>
  >({});
  const [createdFlashcardIds, setCreatedFlashcardIds] = useState<Record<string, boolean>>({});
  const [autoScheduledTopic, setAutoScheduledTopic] = useState<string | null>(null);
  const autoScheduledRef = useRef(false);

  useEffect(() => {
    setPendingOption(null);
    setRetryingId(null);
  }, [activeQuestion?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  if (!activeQuestion) return null;

  const attempt = attempts[activeQuestion.id];
  const sessionOutcome = sessionOutcomes[activeQuestion.id];

  const isAnswered = spoilerFreeMode
    ? Boolean(sessionOutcome)
    : Boolean(attempt && attempt.attemptsCount > 0 && attempt.selectedIndex >= 0);

  const showFeedback = isAnswered && retryingId !== activeQuestion.id;
  const displayedSelectedIndex = spoilerFreeMode
    ? sessionOutcome?.selectedIndex ?? -1
    : attempt?.selectedIndex ?? -1;
  const displayedIsCorrect = spoilerFreeMode
    ? Boolean(sessionOutcome?.isCorrect)
    : Boolean(attempt?.isCorrect);

  const remainingAhead = Math.max(0, questions.length - 1 - safeIndex);
  const hasPrev = safeIndex > 0;
  const hasNext = safeIndex < questions.length - 1;

  const handleToggleEliminate = (idx: number) => {
    if (showFeedback) return;
    setEliminatedByQ((prev) => {
      const current = prev[activeQuestion.id] ?? [];
      const next = current.includes(idx)
        ? current.filter((i) => i !== idx)
        : [...current, idx];
      return { ...prev, [activeQuestion.id]: next };
    });
  };

  const handleConfirmAnswer = () => {
    if (pendingOption === null) return;
    onAnswerQuestion(activeQuestion, pendingOption);
    const nextSessionOutcomes = {
      ...sessionOutcomes,
      [activeQuestion.id]: {
        selectedIndex: pendingOption,
        isCorrect: pendingOption === activeQuestion.correctIndex,
      },
    };
    setSessionOutcomes(nextSessionOutcomes);
    setRetryingId(null);
    setPendingOption(null);

    // Automatically schedule 1 / 7 / 15 / 30-day reviews when finishing the entire block of questions
    if (onScheduleSpacedReviews && !autoScheduledRef.current && questions.length > 0) {
      const allCompleted = questions.every((q) => {
        if (q.id === activeQuestion.id) return true;
        if (spoilerFreeMode) return Boolean(nextSessionOutcomes[q.id]);
        const att = attempts[q.id];
        return Boolean(att && att.attemptsCount > 0 && att.selectedIndex >= 0);
      });

      if (allCompleted) {
        autoScheduledRef.current = true;
        const topicName =
          blockTopicContext?.topic || resolveQuestionLessonTopic(activeQuestion);
        const spec = blockTopicContext?.specialty || activeQuestion.specialty;
        const createdCount = onScheduleSpacedReviews({
          topic: topicName,
          specialty: spec,
          durationMinutes: 30,
        });
        if (createdCount > 0) {
          setAutoScheduledTopic(topicName);
        }
      }
    }
  };

  const handleRetry = () => {
    setRetryingId(activeQuestion.id);
    if (spoilerFreeMode) {
      setSessionOutcomes((prev) => {
        const next = { ...prev };
        delete next[activeQuestion.id];
        return next;
      });
    }
    setPendingOption(null);
  };

  const content = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo tela cheia para responder questão"
      data-testid="question-focus-solver"
      className="fixed inset-0 z-[100] bg-[#F8FAFC] dark:bg-[#09090B] text-slate-900 dark:text-zinc-100 flex flex-col"
    >
      {/* Minimal Distraction-Free Header */}
      <header className="min-h-14 sm:min-h-16 px-4 sm:px-8 py-2 border-b border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-[#0E0E11] flex items-center justify-between gap-3 sm:gap-4 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700/80 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0" />
          <span>Voltar à página anterior</span>
        </button>

        <div
          data-testid="focus-remaining-counter"
          className="text-xs sm:text-sm font-mono tabular-nums text-slate-700 dark:text-zinc-300 text-right"
        >
          <span className="text-slate-900 dark:text-zinc-100 font-semibold">
            {safeIndex + 1}/{questions.length}
          </span>
          <span aria-hidden="true" className="mx-2 text-slate-500 dark:text-zinc-600">
            ·
          </span>
          <span className="text-blue-600 dark:text-red-400 font-semibold">
            {remainingAhead === 0
              ? 'Última questão'
              : remainingAhead === 1
                ? '1 questão a seguir'
                : `${remainingAhead} questões a seguir`}
          </span>
        </div>
      </header>

      {/* Centered Reading & Answering Stage (Zero Distractors) */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-10">
        <article className="max-w-3xl mx-auto space-y-6 pb-8">
          {/* Clinical Vignette */}
          <div className="text-[15.5px] sm:text-base text-slate-900 dark:text-zinc-100 leading-[1.8] whitespace-pre-line">
            {activeQuestion.vignette}
          </div>

          {/* Options List */}
          <div className="space-y-3" role="radiogroup" aria-label="Alternativas da questão">
            {activeQuestion.options.map((optText, idx) => {
              const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
              const eliminated = (eliminatedByQ[activeQuestion.id] ?? []).includes(idx);
              const isSelected = showFeedback
                ? displayedSelectedIndex === idx
                : pendingOption === idx;
              const isCorrectOption = idx === activeQuestion.correctIndex;

              let borderClass = 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#121216] hover:border-slate-400 dark:hover:border-zinc-600';
              let badgeClass = 'bg-slate-100 dark:bg-[#1C1C22] text-slate-800 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700';

              if (showFeedback) {
                if (isCorrectOption) {
                  borderClass = 'border-emerald-300 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/10';
                  badgeClass = 'bg-emerald-500 text-zinc-950 border border-emerald-400';
                } else if (isSelected && !isCorrectOption) {
                  borderClass = 'border-rose-300 dark:border-rose-500/60 bg-rose-50 dark:bg-rose-500/10';
                  badgeClass = 'bg-rose-500 text-white border border-rose-400';
                } else {
                  borderClass = 'border-slate-200/80 dark:border-zinc-800/70 bg-slate-50 dark:bg-[#111115] opacity-65';
                }
              } else if (isSelected) {
                borderClass = 'border-blue-600 dark:border-[#DC2626] bg-blue-50 dark:bg-red-600/12';
                badgeClass = 'bg-blue-600 dark:bg-[#DC2626] text-white border border-blue-500 dark:border-red-500';
              }

              return (
                <div
                  key={letter}
                  className={`flex items-stretch rounded-xl border transition-colors ${borderClass}`}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={showFeedback}
                    onClick={() => setPendingOption(idx)}
                    className="flex-1 text-left px-4 py-3.5 sm:py-4 flex items-start gap-3.5 cursor-pointer disabled:cursor-default"
                  >
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${badgeClass}`}
                    >
                      {letter}
                    </span>
                    <span
                      className={`text-sm sm:text-[15px] leading-relaxed ${
                        eliminated && !showFeedback
                          ? 'line-through text-slate-500 dark:text-zinc-500'
                          : 'text-slate-900 dark:text-zinc-100'
                      }`}
                    >
                      {optText}
                    </span>
                  </button>

                  {!showFeedback && (
                    <button
                      type="button"
                      onClick={() => handleToggleEliminate(idx)}
                      aria-label={
                        eliminated
                          ? `Restaurar alternativa ${letter}`
                          : `Riscar alternativa ${letter}`
                      }
                      title={eliminated ? 'Desfazer risco' : 'Riscar alternativa'}
                      className={`px-3.5 border-l border-slate-200 dark:border-zinc-800/80 transition-colors cursor-pointer ${
                        eliminated
                          ? 'text-blue-600 dark:text-red-400 bg-blue-50/80 dark:bg-red-500/10'
                          : 'text-slate-500 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Feedback & Per-Option Commentary (shown only after answering) */}
          {showFeedback && (
            <section
              aria-label="Resultado e comentários das alternativas"
              className="pt-5 border-t border-slate-200 dark:border-zinc-800 space-y-4"
            >
              {autoScheduledTopic && (
                <div
                  role="status"
                  data-testid="auto-review-scheduled-banner"
                  className="p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>
                      Bloco concluído! Revisões automáticas (1 / 7 / 15 / 30 dias) de{' '}
                      <strong className="text-emerald-900 dark:text-emerald-100">{autoScheduledTopic}</strong> agendadas no Cronograma 2027.
                    </span>
                  </span>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        onBack();
                        onNavigate('cronograma');
                      }}
                      className="font-semibold text-emerald-700 dark:text-emerald-300 underline hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Ver Cronograma 2027
                    </button>
                  )}
                </div>
              )}

              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  displayedIsCorrect
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-100'
                    : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/35 text-rose-900 dark:text-rose-100'
                }`}
              >
                {displayedIsCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="text-sm font-semibold">
                    {displayedIsCorrect
                      ? `Resposta correta — Gabarito ${OPTION_LETTERS[activeQuestion.correctIndex]}`
                      : `Resposta incorreta — Você marcou ${OPTION_LETTERS[displayedSelectedIndex] ?? '?'}, gabarito ${OPTION_LETTERS[activeQuestion.correctIndex]}`}
                  </div>
                  <div className="text-xs opacity-80">
                    {activeQuestion.institution} · {activeQuestion.year} ·{' '}
                    {SPECIALTY_MAP[activeQuestion.specialty].label} ·{' '}
                    {resolveQuestionSubarea(activeQuestion)} ·{' '}
                    {resolveQuestionLessonTopic(activeQuestion)}
                  </div>

                  {!displayedIsCorrect && onCreateFlashcardFromQuestion && (
                    <div className="flex flex-wrap items-center gap-2">
                      {createdFlashcardIds[activeQuestion.id] ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 rounded-lg">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Flashcard criado com área, subárea e tema</span>
                          </span>
                          {onNavigate && (
                            <button
                              type="button"
                              onClick={() => {
                                onBack();
                                onNavigate('flashcards');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                              <span>Ver em Flashcards</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onCreateFlashcardFromQuestion(activeQuestion);
                            if (ok) {
                              setCreatedFlashcardIds((prev) => ({
                                ...prev,
                                [activeQuestion.id]: true,
                              }));
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>Transformar erro em flashcard</span>
                        </button>
                      )}
                    </div>
                  )}

                  {activeQuestion.keyTakeaway && (
                    <p className="text-xs leading-relaxed opacity-90">
                      <strong>Ponto-chave:</strong> {activeQuestion.keyTakeaway}
                    </p>
                  )}
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                {activeQuestion.options.map((_, idx) => {
                  const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                  const isCorrectOpt = idx === activeQuestion.correctIndex;
                  const comment =
                    activeQuestion.optionComments[idx] || 'Sem comentário cadastrado.';
                  return (
                    <div
                      key={letter}
                      className={`p-4 ${isCorrectOpt ? 'bg-emerald-500/[0.06]' : 'bg-white dark:bg-[#121216]'}`}
                    >
                      <div className="text-xs font-semibold mb-1">
                        <span className={isCorrectOpt ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-800 dark:text-zinc-200'}>
                          Alternativa {letter}
                        </span>
                        <span aria-hidden="true" className="mx-1.5 text-slate-500 dark:text-zinc-600">·</span>
                        <span className={isCorrectOpt ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                          {isCorrectOpt ? 'Correta' : 'Incorreta'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">{comment}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </article>
      </main>

      {/* Minimal Bottom Action Bar: Anterior | Responder | Próxima */}
      <footer className="border-t border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-[#0E0E11] px-4 sm:px-8 py-3.5 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={() => onSelectIndex(safeIndex - 1)}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Questão anterior</span>
          </button>

          {!showFeedback ? (
            <button
              type="button"
              disabled={pendingOption === null}
              onClick={handleConfirmAnswer}
              className="px-6 sm:px-8 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Responder
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Refazer</span>
            </button>
          )}

          <button
            type="button"
            disabled={!hasNext}
            onClick={() => onSelectIndex(safeIndex + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <span>Próxima questão</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </footer>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
