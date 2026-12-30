import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Layers,
  Maximize2,
  RotateCcw,
  Scissors,
  Search,
  Timer,
  XCircle,
} from 'lucide-react';
import { QuestionFocusSolver } from './QuestionFocusSolver';
import type {
  ActiveTab,
  DifficultyLevel,
  MedicalQuestion,
  QuestionAttempt,
  SpecialtyId,
} from '../types/study';
import {
  SPECIALTY_MAP,
  buildErrorNotebookSummary,
  resolveQuestionLessonTopic,
  resolveQuestionSubarea,
} from '../utils/studyEngine';

interface ErrorNotebookViewProps {
  questions: MedicalQuestion[];
  attempts: Record<string, QuestionAttempt>;
  initialSpecialty?: SpecialtyId | 'todas';
  onAnswerQuestion: (question: MedicalQuestion, selectedIndex: number) => void;
  onToggleFlag: (question: MedicalQuestion) => void;
  onNavigate: (tab: ActiveTab) => void;
  onCreateFlashcardFromQuestion?: (question: MedicalQuestion) => boolean;
  onExportErrorPdf?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
};

type NotebookStatusTab = 'pendentes' | 'superadas';

interface SessionRedoOutcome {
  selectedIndex: number;
  isCorrect: boolean;
}

export const ErrorNotebookView: React.FC<ErrorNotebookViewProps> = ({
  questions,
  attempts,
  initialSpecialty = 'todas',
  onAnswerQuestion,
  onToggleFlag,
  onNavigate,
  onCreateFlashcardFromQuestion,
  onExportErrorPdf,
}) => {
  const [selectedArea, setSelectedArea] = useState<SpecialtyId | 'todas'>(initialSpecialty);
  const [statusTab, setStatusTab] = useState<NotebookStatusTab>('pendentes');
  const [subareaFilter, setSubareaFilter] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState('');

  // Keep the active question visible right after redoing so user can read comments without sudden removal
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [pendingOption, setPendingOption] = useState<number | null>(null);
  const [eliminatedByQuestion, setEliminatedByQuestion] = useState<Record<string, number[]>>({});
  const [sessionOutcomes, setSessionOutcomes] = useState<Record<string, SessionRedoOutcome>>({});
  const [pinnedQuestionIds, setPinnedQuestionIds] = useState<string[]>([]);
  const [createdFlashcardIds, setCreatedFlashcardIds] = useState<Record<string, boolean>>({});
  const [focusSolverOpen, setFocusSolverOpen] = useState(false);

  useEffect(() => {
    if (initialSpecialty !== 'todas') {
      setSelectedArea(initialSpecialty);
      setSubareaFilter('todas');
    }
  }, [initialSpecialty]);

  const summary = useMemo(
    () => buildErrorNotebookSummary(questions, attempts),
    [questions, attempts],
  );

  // Build visible queue for the active area + status tab (retaining just-resolved items until user moves on)
  const baseAreaQuestions = useMemo(() => {
    const areas =
      selectedArea === 'todas'
        ? summary.areas
        : summary.areas.filter((a) => a.specialty === selectedArea);

    const list = areas.flatMap((a) =>
      statusTab === 'pendentes' ? a.pendingQuestions : a.masteredQuestions,
    );

    if (statusTab === 'pendentes' && pinnedQuestionIds.length > 0) {
      const existingIds = new Set(list.map((q) => q.id));
      const extras = pinnedQuestionIds
        .map((id) => questions.find((q) => q.id === id))
        .filter((q): q is MedicalQuestion => {
          if (!q || existingIds.has(q.id)) return false;
          if (selectedArea !== 'todas' && q.specialty !== selectedArea) return false;
          return true;
        });
      return [...extras, ...list];
    }

    return list;
  }, [summary, selectedArea, statusTab, pinnedQuestionIds, questions]);

  const availableSubareas = useMemo(() => {
    const set = new Set<string>();
    for (const q of baseAreaQuestions) {
      set.add(resolveQuestionSubarea(q));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [baseAreaQuestions]);

  const filteredQuestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return baseAreaQuestions.filter((q) => {
      const sub = resolveQuestionSubarea(q);
      if (subareaFilter !== 'todas' && sub !== subareaFilter) {
        return false;
      }
      if (query.length > 0) {
        const hay = `${q.institution} ${q.year} ${sub} ${q.subtopic} ${q.vignette} ${q.keyTakeaway}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [baseAreaQuestions, subareaFilter, searchQuery]);

  useEffect(() => {
    if (filteredQuestions.length === 0) {
      setSelectedQuestionId(null);
      return;
    }
    if (!selectedQuestionId || !filteredQuestions.some((q) => q.id === selectedQuestionId)) {
      setSelectedQuestionId(filteredQuestions[0].id);
      setPendingOption(null);
    }
  }, [filteredQuestions, selectedQuestionId]);

  const activeIndex = filteredQuestions.findIndex((q) => q.id === selectedQuestionId);
  const activeQuestion = activeIndex >= 0 ? filteredQuestions[activeIndex] : null;
  const activeAttempt = activeQuestion ? attempts[activeQuestion.id] : undefined;
  const activeSessionOutcome = activeQuestion ? sessionOutcomes[activeQuestion.id] : undefined;

  // In 'pendentes' tab, questions ALWAYS start spoiler-free until answered in this session!
  // In 'superadas' tab, show last correct feedback unless user explicitly clicks "Refazer novamente".
  const [retryingMasteredId, setRetryingMasteredId] = useState<string | null>(null);
  const showFeedback = Boolean(
    activeQuestion &&
      (activeSessionOutcome ||
        (statusTab === 'superadas' && activeAttempt && retryingMasteredId !== activeQuestion.id)),
  );

  const feedbackSelectedIndex = activeSessionOutcome
    ? activeSessionOutcome.selectedIndex
    : activeAttempt?.selectedIndex ?? -1;
  const feedbackIsCorrect = activeSessionOutcome
    ? activeSessionOutcome.isCorrect
    : Boolean(activeAttempt?.isCorrect);

  const handleSelectArea = (area: SpecialtyId | 'todas') => {
    setSelectedArea(area);
    setSubareaFilter('todas');
    setPinnedQuestionIds([]);
    setPendingOption(null);
    setRetryingMasteredId(null);
  };

  const handleSwitchStatusTab = (tab: NotebookStatusTab) => {
    setStatusTab(tab);
    setSubareaFilter('todas');
    setPinnedQuestionIds([]);
    setPendingOption(null);
    setRetryingMasteredId(null);
  };

  const handleSelectQuestion = (questionId: string) => {
    // Release any previously pinned mastered question when navigating away
    if (selectedQuestionId && selectedQuestionId !== questionId) {
      setPinnedQuestionIds((prev) => prev.filter((id) => id !== selectedQuestionId));
    }
    setSelectedQuestionId(questionId);
    setPendingOption(null);
    setRetryingMasteredId(null);
  };

  const handleToggleEliminate = (questionId: string, optIdx: number) => {
    setEliminatedByQuestion((prev) => {
      const current = prev[questionId] ?? [];
      const exists = current.includes(optIdx);
      return {
        ...prev,
        [questionId]: exists ? current.filter((i) => i !== optIdx) : [...current, optIdx],
      };
    });
  };

  const handleConfirmRedo = () => {
    if (!activeQuestion || pendingOption === null) return;
    const isCorrect = pendingOption === activeQuestion.correctIndex;
    if (statusTab === 'pendentes' && isCorrect) {
      setPinnedQuestionIds((prev) =>
        prev.includes(activeQuestion.id) ? prev : [...prev, activeQuestion.id],
      );
    }
    setSessionOutcomes((prev) => ({
      ...prev,
      [activeQuestion.id]: { selectedIndex: pendingOption, isCorrect },
    }));
    setRetryingMasteredId(null);
    onAnswerQuestion(activeQuestion, pendingOption);
  };

  const handleRetryCurrent = () => {
    if (!activeQuestion) return;
    setSessionOutcomes((prev) => {
      const next = { ...prev };
      delete next[activeQuestion.id];
      return next;
    });
    setPendingOption(null);
    setRetryingMasteredId(activeQuestion.id);
  };

  const handleNextPending = () => {
    if (!activeQuestion) return;
    const currentId = activeQuestion.id;
    const remaining = filteredQuestions.filter(
      (q) => q.id !== currentId && (!pinnedQuestionIds.includes(q.id) || q.id === currentId),
    );
    setPinnedQuestionIds((prev) => prev.filter((id) => id !== currentId));
    setSessionOutcomes((prev) => {
      const next = { ...prev };
      delete next[currentId];
      return next;
    });
    setPendingOption(null);
    setRetryingMasteredId(null);
    if (remaining.length > 0) {
      setSelectedQuestionId(remaining[0].id);
    }
  };

  const activeAreaMeta = selectedArea === 'todas' ? null : SPECIALTY_MAP[selectedArea];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Caderno de Erros
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 tabular-nums">
            Todas as questões que você errar no Banco ou nos Simulados vêm automaticamente para cá, separadas por área médica.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-400">
            <span className="text-blue-600 dark:text-red-400 font-semibold">
              {summary.totalPending}{' '}
              {summary.totalPending === 1 ? 'erro pendente' : 'erros pendentes'}
            </span>
            <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
            <span className="text-emerald-700 dark:text-emerald-400">
              {summary.totalMastered}{' '}
              {summary.totalMastered === 1 ? 'questão superada' : 'questões superadas'}
            </span>
            {summary.totalEverMissed > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                <span>Recuperação: {summary.recoveryPercent}%</span>
              </>
            )}
          </div>
        </div>

        {/* Status Segmented Tabs + PDF Export */}
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
          {onExportErrorPdf && summary.totalPending > 0 && (
            <button
              type="button"
              onClick={onExportErrorPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
              <span>Exportar PDF</span>
            </button>
          )}
          <div
            role="tablist"
            aria-label="Status das questões no caderno de erros"
            className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === 'pendentes'}
              onClick={() => handleSwitchStatusTab('pendentes')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono tabular-nums ${
                statusTab === 'pendentes'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              Pendentes ({summary.totalPending})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={statusTab === 'superadas'}
              onClick={() => handleSwitchStatusTab('superadas')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono tabular-nums ${
                statusTab === 'superadas'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              Superadas ({summary.totalMastered})
            </button>
          </div>
        </div>
      </div>

      {/* Separation by Medical Area (5 Grandes Áreas Cards) */}
      <section aria-label="Erros separados por área médica" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
            Separação por Grande Área
          </h2>
          {selectedArea !== 'todas' && (
            <button
              type="button"
              onClick={() => handleSelectArea('todas')}
              className="text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline cursor-pointer"
            >
              Ver todas as áreas ({statusTab === 'pendentes' ? summary.totalPending : summary.totalMastered})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {summary.areas.map((area) => {
            const isActive = selectedArea === area.specialty;
            const primaryCount =
              statusTab === 'pendentes' ? area.pendingCount : area.masteredCount;
            const previewSub = area.affectedSubareas.slice(0, 2).join(', ');

            return (
              <button
                key={area.specialty}
                type="button"
                onClick={() => handleSelectArea(isActive ? 'todas' : area.specialty)}
                aria-pressed={isActive}
                className={`group relative text-left rounded-xl border p-4 transition-colors overflow-hidden flex flex-col justify-between gap-3 cursor-pointer ${
                  isActive
                    ? 'bg-blue-50/70 dark:bg-[#1A1114] border-blue-500 dark:border-red-500'
                    : 'bg-white dark:bg-[#121216] border-slate-200 dark:border-zinc-800 hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-blue-50/60 dark:hover:bg-[#171214]'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[2px]"
                  style={{ backgroundColor: area.accentColor }}
                />

                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-snug group-hover:text-blue-700 dark:group-hover:text-red-300 transition-colors">
                    {area.label}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span
                      className={`text-2xl font-bold font-mono tabular-nums ${
                        statusTab === 'pendentes'
                          ? primaryCount > 0
                            ? 'text-blue-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-zinc-500'
                          : primaryCount > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-zinc-500'
                      }`}
                    >
                      {primaryCount}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-zinc-400">
                      {statusTab === 'pendentes'
                        ? primaryCount === 1
                          ? 'pendente'
                          : 'pendentes'
                        : primaryCount === 1
                          ? 'superada'
                          : 'superadas'}
                    </span>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200 dark:border-zinc-800/80 text-xs text-slate-500 dark:text-zinc-500 truncate">
                  {statusTab === 'pendentes' ? (
                    previewSub ? (
                      <span className="text-slate-600 dark:text-zinc-400">{previewSub}</span>
                    ) : area.masteredCount > 0 ? (
                      <span className="text-emerald-700 dark:text-emerald-400/90 font-mono tabular-nums">
                        {area.masteredCount} superada{area.masteredCount === 1 ? '' : 's'}
                      </span>
                    ) : (
                      <span>Sem erros</span>
                    )
                  ) : (
                    <span className="font-mono tabular-nums">
                      {area.pendingCount} pendente{area.pendingCount === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Subarea & Search Filters when items exist in selected area */}
      {baseAreaQuestions.length > 0 && (
        <section
          aria-label="Filtros do caderno de erros"
          className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-end gap-3"
        >
          <div className="sm:w-64">
            <label htmlFor="error-subarea-filter" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
              Subárea
            </label>
            <select
              id="error-subarea-filter"
              value={subareaFilter}
              onChange={(e) => setSubareaFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
            >
              <option value="todas">Todas as Subáreas ({availableSubareas.length})</option>
              {availableSubareas.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1">
            <label htmlFor="error-search-input" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
              Buscar nos erros
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="error-search-input"
                type="search"
                placeholder="Buscar por banca, tema, subárea ou palavra-chave..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          {(subareaFilter !== 'todas' || searchQuery.trim().length > 0) && (
            <button
              type="button"
              onClick={() => {
                setSubareaFilter('todas');
                setSearchQuery('');
              }}
              className="px-3 py-2 text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Limpar filtros
            </button>
          )}
        </section>
      )}

      {/* Empty State or Active Redo Workspace */}
      {filteredQuestions.length === 0 ? (
        <section className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-10 text-center">
          <div className="max-w-lg mx-auto space-y-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-red-600/12 border border-blue-200 dark:border-red-500/25 flex items-center justify-center mx-auto">
              {statusTab === 'pendentes' ? (
                <CheckCircle2 className="w-5 h-5 text-blue-600 dark:text-red-400" />
              ) : (
                <AlertCircle className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
              )}
            </div>

            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
              {statusTab === 'pendentes'
                ? activeAreaMeta
                  ? `Nenhum erro pendente em ${activeAreaMeta.label}`
                  : summary.totalMastered > 0
                    ? 'Você zerou todas as pendências do Caderno de Erros'
                    : 'Seu Caderno de Erros está vazio'
                : activeAreaMeta
                  ? `Nenhuma questão superada em ${activeAreaMeta.label} ainda`
                  : 'Nenhuma questão superada ainda'}
            </h2>

            <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
              {statusTab === 'pendentes'
                ? activeAreaMeta
                  ? `As questões que você errar em ${activeAreaMeta.label} no Banco de Questões ou nos Simulados aparecerão automaticamente aqui para você refazer.`
                  : 'Sempre que você errar uma questão no Banco de Questões ou em um Simulado Cronometrado, ela será enviada diretamente para cá na respectiva área médica para revisão ativa.'
                : 'Quando você refizer uma questão pendente do Caderno de Erros e acertá-la, ela ficará registrada aqui no seu histórico de superação.'}
            </p>

            <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
              {activeAreaMeta && summary.totalPending > 0 && statusTab === 'pendentes' ? (
                <button
                  type="button"
                  onClick={() => handleSelectArea('todas')}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                >
                  Ver todas as áreas com erros ({summary.totalPending})
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('questoes')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Ir para o Banco de Questões</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('simulados')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <Timer className="w-4 h-4 text-blue-600 dark:text-red-400" />
                    <span>Fazer Simulado</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Errored Question Queue */}
          <aside
            aria-label="Fila de questões do caderno de erros"
            className="lg:col-span-4 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-zinc-400">
              <span>
                {activeAreaMeta ? activeAreaMeta.shortLabel : 'Todas as Áreas'} ·{' '}
                {statusTab === 'pendentes' ? 'Para refazer' : 'Superadas'} ({filteredQuestions.length})
              </span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200">
                {activeIndex + 1}/{filteredQuestions.length}
              </span>
            </div>

            <ul className="divide-y divide-slate-200/80 dark:divide-zinc-800/70 max-h-[680px] overflow-y-auto">
              {filteredQuestions.map((q, idx) => {
                const attempt = attempts[q.id];
                const outcome = sessionOutcomes[q.id];
                const isSelected = q.id === activeQuestion?.id;
                const specMeta = SPECIALTY_MAP[q.specialty];
                const subareaLabel = resolveQuestionSubarea(q);
                const lessonLabel = resolveQuestionLessonTopic(q);
                const wrongTimes = Math.max(1, attempt?.wrongCount ?? 1);
                const isNowMastered = outcome ? outcome.isCorrect : Boolean(attempt?.isCorrect);

                return (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectQuestion(q.id);
                        setFocusSolverOpen(true);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50 dark:bg-red-600/12' : 'hover:bg-slate-100 dark:hover:bg-zinc-900/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`truncate font-medium ${
                            isSelected ? 'text-blue-700 dark:text-red-300' : 'text-slate-800 dark:text-zinc-200'
                          }`}
                        >
                          {idx + 1}. {q.institution} · {q.year}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums font-medium">
                          {isNowMastered ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Superada</span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400">
                              {wrongTimes === 1 ? '1 erro' : `${wrongTimes} erros`}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-zinc-500 truncate">
                        {specMeta.shortLabel} · {subareaLabel} · {lessonLabel}
                      </div>
                      <p className="mt-1 text-xs text-slate-700 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                        {q.vignette}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Right Stage: Spoiler-Free Redo Stage */}
          {activeQuestion && (
            <article className="lg:col-span-8 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 sm:p-7 space-y-6">
              {/* Metadata Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-zinc-800/80">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
                    <span className="text-slate-900 dark:text-zinc-100 font-semibold">{activeQuestion.institution}</span>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                    <span className="font-mono tabular-nums text-blue-600 dark:text-red-400">{activeQuestion.year}</span>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                    <span>{SPECIALTY_MAP[activeQuestion.specialty].label}</span>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                    <span className="text-slate-700 dark:text-zinc-300">{resolveQuestionSubarea(activeQuestion)}</span>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                    <span>Dificuldade {DIFFICULTY_LABELS[activeQuestion.difficulty]}</span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                    {resolveQuestionLessonTopic(activeQuestion)}
                  </h2>
                  {activeAttempt && (
                    <div className="text-xs text-slate-500 dark:text-zinc-500 font-mono tabular-nums">
                      Modo refazer · {activeAttempt.wrongCount || 1}{' '}
                      {(activeAttempt.wrongCount || 1) === 1 ? 'erro registrado' : 'erros registrados'} · Última tentativa:{' '}
                      {activeAttempt.answeredDate}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFocusSolverOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                    <span>Tela cheia</span>
                  </button>
                  {onCreateFlashcardFromQuestion &&
                    (createdFlashcardIds[activeQuestion.id] ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('flashcards')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Flashcard criado · Ver</span>
                      </button>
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Transformar em flashcard</span>
                      </button>
                    ))}
                  <button
                    type="button"
                    onClick={() => onToggleFlag(activeQuestion)}
                    aria-label={
                      activeAttempt?.flagged
                        ? 'Remover questão dos favoritos'
                        : 'Marcar questão para revisão'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors shrink-0 cursor-pointer ${
                      activeAttempt?.flagged
                        ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#18181D] text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{activeAttempt?.flagged ? 'Marcada' : 'Marcar'}</span>
                  </button>
                </div>
              </div>

              {/* Clinical Vignette */}
              <div className="text-[15px] text-slate-800 dark:text-zinc-200 leading-[1.7] whitespace-pre-line">
                {activeQuestion.vignette}
              </div>

              {/* Answer Options (Spoiler-Free until submitted) */}
              <div className="space-y-2.5" role="radiogroup" aria-label="Alternativas para refazer a questão">
                {activeQuestion.options.map((optText, idx) => {
                  const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                  const eliminated = (eliminatedByQuestion[activeQuestion.id] ?? []).includes(idx);
                  const chosenIndex = showFeedback ? feedbackSelectedIndex : pendingOption;
                  const isChosen = chosenIndex === idx;
                  const isCorrectOption = idx === activeQuestion.correctIndex;

                  let containerClasses =
                    'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181D] hover:border-slate-400 dark:hover:border-zinc-600 text-slate-800 dark:text-zinc-200';
                  if (showFeedback) {
                    if (isCorrectOption) {
                      containerClasses = 'border-emerald-300 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/10 text-slate-900 dark:text-zinc-50';
                    } else if (isChosen && !isCorrectOption) {
                      containerClasses = 'border-rose-300 dark:border-rose-500/60 bg-rose-50 dark:bg-rose-500/10 text-slate-900 dark:text-zinc-50';
                    } else {
                      containerClasses = 'border-slate-200/80 dark:border-zinc-800/70 bg-slate-50 dark:bg-[#141418] text-slate-600 dark:text-zinc-400';
                    }
                  } else if (isChosen) {
                    containerClasses = 'border-blue-500 dark:border-red-500 bg-blue-50 dark:bg-red-600/12 text-slate-900 dark:text-zinc-50';
                  }

                  return (
                    <div
                      key={letter}
                      className={`rounded-lg border transition-colors ${containerClasses}`}
                    >
                      <div className="flex items-start gap-2 p-3.5">
                        <button
                          type="button"
                          disabled={showFeedback}
                          onClick={() => setPendingOption(idx)}
                          className="flex-1 flex items-start gap-3 text-left cursor-pointer disabled:cursor-default"
                        >
                          <span
                            className={`mt-0.5 w-6 h-6 rounded-md flex items-center justify-center text-xs font-mono font-semibold shrink-0 border ${
                              showFeedback && isCorrectOption
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : showFeedback && isChosen && !isCorrectOption
                                  ? 'bg-rose-600 text-white border-rose-500'
                                  : isChosen
                                    ? 'bg-blue-600 dark:bg-[#DC2626] text-white border-blue-600 dark:border-[#DC2626]'
                                    : 'bg-white dark:bg-[#121216] text-slate-700 dark:text-zinc-300 border-slate-300 dark:border-zinc-700'
                            }`}
                          >
                            {letter}
                          </span>
                          <span
                            className={`text-sm leading-relaxed ${
                              eliminated && !showFeedback ? 'line-through text-slate-500 dark:text-zinc-500' : ''
                            }`}
                          >
                            {optText}
                          </span>
                        </button>

                        {!showFeedback && (
                          <button
                            type="button"
                            onClick={() => handleToggleEliminate(activeQuestion.id, idx)}
                            aria-label={`Riscar alternativa ${letter}`}
                            title={eliminated ? 'Desfazer risco' : 'Riscar alternativa'}
                            className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer ${
                              eliminated
                                ? 'text-slate-900 dark:text-zinc-100 bg-slate-300 dark:bg-zinc-700'
                                : 'text-slate-500 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <Scissors className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {!showFeedback ? (
                  <button
                    type="button"
                    disabled={pendingOption === null}
                    onClick={handleConfirmRedo}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Confirmar Nova Resposta
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {statusTab === 'pendentes' && feedbackIsCorrect && filteredQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={handleNextPending}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                      >
                        <span>Próxima questão do caderno</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRetryCurrent}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Tentar novamente</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeIndex <= 0}
                    onClick={() => handleSelectQuestion(filteredQuestions[activeIndex - 1].id)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex >= filteredQuestions.length - 1}
                    onClick={() => handleSelectQuestion(filteredQuestions[activeIndex + 1].id)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Detailed Feedback & Per-Option Commentary after Redo */}
              {showFeedback && (
                <section
                  aria-label="Resultado e comentários da revisão"
                  className="pt-5 border-t border-slate-200 dark:border-zinc-800 space-y-4"
                >
                  <div
                    className={`p-4 rounded-lg border flex items-start gap-3 ${
                      feedbackIsCorrect
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-100'
                        : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/35 text-rose-900 dark:text-rose-100'
                    }`}
                  >
                    {feedbackIsCorrect ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-sm font-semibold">
                        {feedbackIsCorrect
                          ? `Questão superada! Você acertou ao refazer — Alternativa ${OPTION_LETTERS[activeQuestion.correctIndex]}`
                          : `Ainda incorreta — Permanece no Caderno de Erros (Você marcou ${OPTION_LETTERS[feedbackSelectedIndex] ?? '?'}, gabarito ${OPTION_LETTERS[activeQuestion.correctIndex]})`}
                      </div>
                      {activeQuestion.keyTakeaway && (
                        <p className="mt-1 text-xs leading-relaxed opacity-90">
                          <strong>Ponto-chave:</strong> {activeQuestion.keyTakeaway}
                        </p>
                      )}
                      {!feedbackIsCorrect && onCreateFlashcardFromQuestion && !createdFlashcardIds[activeQuestion.id] && (
                        <div className="mt-2.5">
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>Transformar erro em flashcard</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                      Comentários detalhados por alternativa
                    </h3>
                    <div className="divide-y divide-slate-200 dark:divide-zinc-800 border border-slate-200 dark:border-zinc-800 rounded-lg overflow-hidden">
                      {activeQuestion.options.map((optText, idx) => {
                        const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                        const isCorrectOpt = idx === activeQuestion.correctIndex;
                        const wasSelected = idx === feedbackSelectedIndex;
                        const comment =
                          activeQuestion.optionComments[idx] || 'Sem comentário cadastrado.';

                        return (
                          <div
                            key={letter}
                            className={`p-4 ${
                              isCorrectOpt ? 'bg-emerald-500/[0.06]' : 'bg-slate-50 dark:bg-[#151519]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold">
                              <span
                                className={isCorrectOpt ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-800 dark:text-zinc-200'}
                              >
                                Alternativa {letter}
                              </span>
                              <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                              <span
                                className={isCorrectOpt ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}
                              >
                                {isCorrectOpt ? 'Correta' : 'Incorreta'}
                              </span>
                              {wasSelected && (
                                <>
                                  <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                                  <span className="text-slate-600 dark:text-zinc-400">Sua resposta</span>
                                </>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">{optText}</p>
                            <p className="mt-2 text-sm text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                              {comment}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </article>
          )}
        </div>
      )}

      {/* Full-Screen Distraction-Free Error Redo Solver */}
      {focusSolverOpen && filteredQuestions.length > 0 && (
        <QuestionFocusSolver
          questions={filteredQuestions}
          activeIndex={activeIndex >= 0 ? activeIndex : 0}
          attempts={attempts}
          onSelectIndex={(nextIdx) => {
            const target = filteredQuestions[nextIdx];
            if (target) handleSelectQuestion(target.id);
          }}
          onAnswerQuestion={onAnswerQuestion}
          onCreateFlashcardFromQuestion={onCreateFlashcardFromQuestion}
          onNavigate={onNavigate}
          onBack={() => setFocusSolverOpen(false)}
          spoilerFreeMode={statusTab === 'pendentes'}
        />
      )}
    </div>
  );
};
