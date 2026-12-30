import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileJson,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Layers,
  ListFilter,
  Maximize2,
  Pencil,
  RotateCcw,
  Scissors,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { QuestionFocusSolver } from './QuestionFocusSolver';
import type {
  ActiveTab,
  CustomTopicBox,
  DifficultyLevel,
  MedicalQuestion,
  QuestionAttempt,
  QuestionPrefillContext,
  SpecialtyId,
} from '../types/study';
import {
  FIELD_LIMITS,
  SPECIALTIES,
  SPECIALTY_MAP,
  buildBankHierarchy,
  canUserManageQuestion,
  collectDeletableItemsForBox,
  filterQuestions,
  getAvailableInstitutions,
  getAvailableYears,
  getSubareasForSpecialty,
  normalizeTopicKey,
  resolveQuestionLessonTopic,
  resolveQuestionSubarea,
  validateTopicBoxInput,
  type QuestionFilters,
} from '../utils/studyEngine';

interface QuestionBankViewProps {
  questions: MedicalQuestion[];
  customTopics: CustomTopicBox[];
  attempts: Record<string, QuestionAttempt>;
  initialSpecialtyFilter?: SpecialtyId | 'todas';
  currentUserId?: string | null;
  isAdmin?: boolean;
  onRequestAuth?: () => void;
  onAnswerQuestion: (question: MedicalQuestion, selectedIndex: number) => void;
  onToggleFlag: (question: MedicalQuestion) => void;
  onOpenNewQuestion: (mode?: 'single' | 'import', prefill?: QuestionPrefillContext) => void;
  onEditQuestion: (question: MedicalQuestion) => void;
  onDeleteQuestion: (questionId: string) => void;
  onCreateTopicBox: (input: {
    specialty: SpecialtyId;
    subarea: string;
    lessonTopic: string;
  }) => void;
  onDeleteTopicBox: (boxId: string) => void;
  onDeleteSubtopicOrSubarea?: (payload: { boxIds: string[]; questionIds: string[] }) => void;
  onOpenErrorNotebook?: (specialty?: SpecialtyId) => void;
  onCreateFlashcardFromQuestion?: (question: MedicalQuestion) => boolean;
  onScheduleSpacedReviews?: (input: {
    topic: string;
    specialty: SpecialtyId;
    baseDate?: string;
    durationMinutes?: number;
  }) => number;
  onNavigate?: (tab: ActiveTab) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
};

type BankBrowseMode = 'caixas' | 'todas';

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  questions,
  customTopics,
  attempts,
  initialSpecialtyFilter = 'todas',
  currentUserId = null,
  isAdmin = false,
  onRequestAuth,
  onAnswerQuestion,
  onToggleFlag,
  onOpenNewQuestion,
  onEditQuestion,
  onDeleteQuestion,
  onCreateTopicBox,
  onDeleteTopicBox,
  onDeleteSubtopicOrSubarea,
  onOpenErrorNotebook,
  onCreateFlashcardFromQuestion,
  onScheduleSpacedReviews,
  onNavigate,
}) => {
  const [browseMode, setBrowseMode] = useState<BankBrowseMode>('caixas');
  const [createdFlashcardIds, setCreatedFlashcardIds] = useState<Record<string, boolean>>({});
  const [scheduledReviewNotice, setScheduledReviewNotice] = useState<string | null>(null);
  const [focusSolverOpen, setFocusSolverOpen] = useState(false);
  const [focusOpenedFromCard, setFocusOpenedFromCard] = useState(false);

  // 3-Level Drill-Down Navigation State (Grande Área -> Subárea -> Tema da Aula)
  const [selectedArea, setSelectedArea] = useState<SpecialtyId | null>(
    initialSpecialtyFilter === 'todas' ? null : initialSpecialtyFilter,
  );
  const [selectedSubareaKey, setSelectedSubareaKey] = useState<string | null>(null);
  const [selectedLessonKey, setSelectedLessonKey] = useState<string | null>(null);
  const [viewingAllInSubarea, setViewingAllInSubarea] = useState(false);

  // Custom Box Creation Inline Form State
  const [creatingType, setCreatingType] = useState<'subarea' | 'lesson' | null>(null);
  const [newBoxName, setNewBoxName] = useState('');
  const [newBoxError, setNewBoxError] = useState<string | null>(null);

  // Flat & Level-4 Question Filters
  const [filters, setFilters] = useState<QuestionFilters>({
    specialty: initialSpecialtyFilter,
    subarea: 'todas',
    subtopic: 'todos',
    year: 'todos',
    institution: 'todas',
    status: 'todas',
    difficulty: 'todas',
    searchQuery: '',
  });

  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [pendingOption, setPendingOption] = useState<number | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [eliminatedByQuestion, setEliminatedByQuestion] = useState<Record<string, number[]>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingBoxDelete, setPendingBoxDelete] = useState<{
    kind: 'subarea' | 'lesson';
    specialty: SpecialtyId;
    subareaName: string;
    lessonTopicName?: string;
    title: string;
    isCustom: boolean;
    boxIds: string[];
    deletableQuestionIds: string[];
    protectedCount: number;
  } | null>(null);

  const openDeleteSubareaDialog = (
    specialty: SpecialtyId,
    subareaName: string,
    isCustom: boolean,
  ) => {
    const target = collectDeletableItemsForBox({
      specialty,
      subareaName,
      questions,
      customTopics,
      currentUserId,
      isAdmin,
    });
    setPendingBoxDelete({
      kind: 'subarea',
      specialty,
      subareaName,
      title: subareaName,
      isCustom,
      boxIds: target.matchingBoxIds,
      deletableQuestionIds: target.deletableQuestions.map((q) => q.id),
      protectedCount: target.protectedQuestions.length,
    });
  };

  const openDeleteLessonDialog = (
    specialty: SpecialtyId,
    subareaName: string,
    lessonTopicName: string,
    isCustom: boolean,
  ) => {
    const target = collectDeletableItemsForBox({
      specialty,
      subareaName,
      lessonTopicName,
      questions,
      customTopics,
      currentUserId,
      isAdmin,
    });
    setPendingBoxDelete({
      kind: 'lesson',
      specialty,
      subareaName,
      lessonTopicName,
      title: lessonTopicName,
      isCustom,
      boxIds: target.matchingBoxIds,
      deletableQuestionIds: target.deletableQuestions.map((q) => q.id),
      protectedCount: target.protectedQuestions.length,
    });
  };

  const handleConfirmBoxDelete = () => {
    if (!pendingBoxDelete) return;
    if (onDeleteSubtopicOrSubarea) {
      onDeleteSubtopicOrSubarea({
        boxIds: pendingBoxDelete.boxIds,
        questionIds: pendingBoxDelete.deletableQuestionIds,
      });
    } else {
      for (const boxId of pendingBoxDelete.boxIds) {
        onDeleteTopicBox(boxId);
      }
      for (const qId of pendingBoxDelete.deletableQuestionIds) {
        onDeleteQuestion(qId);
      }
    }

    // If the user deleted the currently open subtopic or subarea, navigate cleanly back up
    if (
      pendingBoxDelete.kind === 'lesson' &&
      activeLessonNode &&
      normalizeTopicKey(activeLessonNode.name) === normalizeTopicKey(pendingBoxDelete.title)
    ) {
      setSelectedLessonKey(null);
      setViewingAllInSubarea(false);
    } else if (
      pendingBoxDelete.kind === 'subarea' &&
      activeSubareaNode &&
      normalizeTopicKey(activeSubareaNode.name) === normalizeTopicKey(pendingBoxDelete.title)
    ) {
      setSelectedSubareaKey(null);
      setSelectedLessonKey(null);
      setViewingAllInSubarea(false);
    }
    setPendingBoxDelete(null);
  };

  // Sync external specialty jump from Dashboard
  useEffect(() => {
    if (initialSpecialtyFilter !== 'todas') {
      setBrowseMode('caixas');
      setSelectedArea(initialSpecialtyFilter);
      setSelectedSubareaKey(null);
      setSelectedLessonKey(null);
      setViewingAllInSubarea(false);
      setFilters((prev) => ({
        ...prev,
        specialty: initialSpecialtyFilter,
        subarea: 'todas',
        subtopic: 'todos',
      }));
    }
  }, [initialSpecialtyFilter]);

  const hierarchy = useMemo(
    () => buildBankHierarchy(questions, attempts, customTopics),
    [questions, attempts, customTopics],
  );

  const activeAreaNode = useMemo(
    () => (selectedArea ? hierarchy.find((a) => a.specialty === selectedArea) ?? null : null),
    [hierarchy, selectedArea],
  );

  const activeSubareaNode = useMemo(
    () =>
      activeAreaNode && selectedSubareaKey
        ? activeAreaNode.subareas.find((s) => s.key === selectedSubareaKey) ?? null
        : null,
    [activeAreaNode, selectedSubareaKey],
  );

  const activeLessonNode = useMemo(
    () =>
      activeSubareaNode && selectedLessonKey
        ? activeSubareaNode.lessonTopics.find((t) => t.key === selectedLessonKey) ?? null
        : null,
    [activeSubareaNode, selectedLessonKey],
  );

  const isInQuestionStage =
    browseMode === 'todas' || Boolean(activeLessonNode) || (Boolean(activeSubareaNode) && viewingAllInSubarea);

  // Effective filters applied to the question list
  const effectiveFilters: QuestionFilters = useMemo(() => {
    if (browseMode === 'caixas' && activeAreaNode && activeSubareaNode) {
      return {
        ...filters,
        specialty: activeAreaNode.specialty,
        subarea: activeSubareaNode.name,
        subtopic: activeLessonNode ? activeLessonNode.name : 'todos',
      };
    }
    return filters;
  }, [browseMode, activeAreaNode, activeSubareaNode, activeLessonNode, filters]);

  const availableYears = useMemo(() => getAvailableYears(questions), [questions]);
  const availableInstitutions = useMemo(() => getAvailableInstitutions(questions), [questions]);
  const flatSubareaOptions = useMemo(() => {
    if (filters.specialty === 'todas') return [];
    return getSubareasForSpecialty(filters.specialty, questions, customTopics);
  }, [filters.specialty, questions, customTopics]);

  const filteredQuestions = useMemo(
    () => filterQuestions(questions, attempts, effectiveFilters),
    [questions, attempts, effectiveFilters],
  );

  useEffect(() => {
    if (filteredQuestions.length === 0) {
      setSelectedQuestionId(null);
      return;
    }
    if (!selectedQuestionId || !filteredQuestions.some((q) => q.id === selectedQuestionId)) {
      setSelectedQuestionId(filteredQuestions[0].id);
      setPendingOption(null);
      setIsRetrying(false);
    }
  }, [filteredQuestions, selectedQuestionId]);

  const activeIndex = filteredQuestions.findIndex((q) => q.id === selectedQuestionId);
  const activeQuestion = activeIndex >= 0 ? filteredQuestions[activeIndex] : null;
  const activeAttempt = activeQuestion ? attempts[activeQuestion.id] : undefined;
  const showFeedback = Boolean(activeAttempt) && !isRetrying;

  const hasSecondaryFilters =
    filters.year !== 'todos' ||
    filters.institution !== 'todas' ||
    filters.status !== 'todas' ||
    filters.difficulty !== 'todas' ||
    filters.searchQuery.trim().length > 0 ||
    (browseMode === 'todas' && (filters.specialty !== 'todas' || (filters.subarea && filters.subarea !== 'todas')));

  // Drill-down navigation helpers
  const goToRootAreas = () => {
    setSelectedArea(null);
    setSelectedSubareaKey(null);
    setSelectedLessonKey(null);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxName('');
    setNewBoxError(null);
  };

  const goToArea = (specialty: SpecialtyId) => {
    setSelectedArea(specialty);
    setSelectedSubareaKey(null);
    setSelectedLessonKey(null);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxName('');
    setNewBoxError(null);
  };

  const goToSubarea = (subareaKey: string) => {
    setSelectedSubareaKey(subareaKey);
    setSelectedLessonKey(null);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxName('');
    setNewBoxError(null);
  };

  const goToLessonTopic = (lessonKey: string, hasQuestions = false) => {
    setSelectedLessonKey(lessonKey);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxName('');
    setNewBoxError(null);
    if (hasQuestions) {
      setFocusOpenedFromCard(true);
      setFocusSolverOpen(true);
    }
  };

  const handleGoBackOneLevel = () => {
    if (selectedLessonKey || viewingAllInSubarea) {
      setSelectedLessonKey(null);
      setViewingAllInSubarea(false);
    } else if (selectedSubareaKey) {
      setSelectedSubareaKey(null);
    } else if (selectedArea) {
      setSelectedArea(null);
    }
    setCreatingType(null);
    setNewBoxName('');
    setNewBoxError(null);
  };

  const handleCreateBoxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAreaNode || !creatingType) return;

    const trimmed = newBoxName.trim();
    if (creatingType === 'subarea') {
      const err = validateTopicBoxInput({
        specialty: activeAreaNode.specialty,
        subarea: trimmed,
        lessonTopic: '',
        requireLessonTopic: false,
      });
      if (err) {
        setNewBoxError(err);
        return;
      }
      const duplicate = activeAreaNode.subareas.some(
        (s) => s.key === normalizeTopicKey(trimmed),
      );
      if (duplicate) {
        setNewBoxError('Esta subárea já existe nesta grande área.');
        return;
      }
      onCreateTopicBox({
        specialty: activeAreaNode.specialty,
        subarea: trimmed,
        lessonTopic: '',
      });
    } else if (creatingType === 'lesson' && activeSubareaNode) {
      const err = validateTopicBoxInput({
        specialty: activeAreaNode.specialty,
        subarea: activeSubareaNode.name,
        lessonTopic: trimmed,
        requireLessonTopic: true,
      });
      if (err) {
        setNewBoxError(err);
        return;
      }
      const duplicate = activeSubareaNode.lessonTopics.some(
        (t) => t.key === normalizeTopicKey(trimmed),
      );
      if (duplicate) {
        setNewBoxError('Este tema de aula já existe nesta subárea.');
        return;
      }
      onCreateTopicBox({
        specialty: activeAreaNode.specialty,
        subarea: activeSubareaNode.name,
        lessonTopic: trimmed,
      });
    }

    setNewBoxName('');
    setNewBoxError(null);
    setCreatingType(null);
  };

  const currentPrefill: QuestionPrefillContext | undefined = useMemo(() => {
    if (browseMode !== 'caixas' || !activeAreaNode) return undefined;
    return {
      specialty: activeAreaNode.specialty,
      subarea: activeSubareaNode?.name,
      subtopic: activeLessonNode?.name,
    };
  }, [browseMode, activeAreaNode, activeSubareaNode, activeLessonNode]);

  const handleSelectQuestion = (questionId: string) => {
    setSelectedQuestionId(questionId);
    setPendingOption(null);
    setIsRetrying(false);
    setConfirmDeleteId(null);
  };

  const handleResetFilters = () => {
    setFilters((prev) => ({
      specialty: browseMode === 'todas' ? 'todas' : prev.specialty,
      subarea: 'todas',
      subtopic: 'todos',
      year: 'todos',
      institution: 'todas',
      status: 'todas',
      difficulty: 'todas',
      searchQuery: '',
    }));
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

  const handleConfirmAnswer = () => {
    if (!activeQuestion || pendingOption === null) return;
    onAnswerQuestion(activeQuestion, pendingOption);
    setIsRetrying(false);

    if (onScheduleSpacedReviews && filteredQuestions.length > 0) {
      const allCompleted = filteredQuestions.every((q) => {
        if (q.id === activeQuestion.id) return true;
        const att = attempts[q.id];
        return Boolean(att && att.attemptsCount > 0 && att.selectedIndex >= 0);
      });
      if (allCompleted) {
        const topicName =
          activeLessonNode?.name ??
          activeSubareaNode?.name ??
          resolveQuestionLessonTopic(activeQuestion);
        const spec = activeAreaNode?.specialty ?? activeQuestion.specialty;
        const count = onScheduleSpacedReviews({
          topic: topicName,
          specialty: spec,
          durationMinutes: 30,
        });
        if (count > 0) {
          setScheduledReviewNotice(
            `Bloco concluído! Revisões automáticas (1 / 7 / 15 / 30 dias) agendadas para "${topicName}" no Cronograma 2027.`,
          );
        }
      }
    }
  };

  const handleStartRetry = () => {
    setPendingOption(null);
    setIsRetrying(true);
  };

  const handleConfirmDelete = (id: string) => {
    onDeleteQuestion(id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Banco de Questões
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 tabular-nums">
            {browseMode === 'caixas'
              ? 'Banco compartilhado: toda questão publicada fica disponível para todos os usuários. Seu desempenho e erros continuam individuais.'
              : questions.length === 0
                ? 'Adicione questões comentadas por especialidade, subárea, ano e instituição para o banco compartilhado.'
                : `Exibindo ${filteredQuestions.length} de ${questions.length} questões no banco compartilhado.`}
            {!currentUserId && onRequestAuth && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={onRequestAuth}
                  className="text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 underline font-medium cursor-pointer"
                >
                  Entre na sua conta para publicar para todos
                </button>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Segmented Mode Switcher */}
          <div
            role="tablist"
            aria-label="Modo de visualização do banco"
            className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === 'caixas'}
              onClick={() => setBrowseMode('caixas')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                browseMode === 'caixas'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Explorar por Áreas</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === 'todas'}
              onClick={() => setBrowseMode('todas')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                browseMode === 'todas'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>Todas as Questões</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenNewQuestion('import', currentPrefill)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileJson className="w-4 h-4 text-blue-600 dark:text-red-400" />
            <span>Importar em Lote</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          BREADCRUMB NAVIGATION BAR (Explorar por Áreas Mode)
      ===================================================================== */}
      {browseMode === 'caixas' && (
        <nav
          aria-label="Navegação hierárquica do banco de questões"
          className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm min-w-0">
            <li>
              <button
                type="button"
                onClick={goToRootAreas}
                className={`font-medium transition-colors cursor-pointer ${
                  !activeAreaNode
                    ? 'text-blue-600 dark:text-red-400 font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Grandes Áreas
              </button>
            </li>

            {activeAreaNode && (
              <>
                <li aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                  <ChevronRight className="w-3.5 h-3.5" />
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => goToArea(activeAreaNode.specialty)}
                    className={`font-medium transition-colors cursor-pointer ${
                      !activeSubareaNode
                        ? 'text-blue-600 dark:text-red-400 font-semibold'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {activeAreaNode.label}
                  </button>
                </li>
              </>
            )}

            {activeSubareaNode && (
              <>
                <li aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                  <ChevronRight className="w-3.5 h-3.5" />
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => goToSubarea(activeSubareaNode.key)}
                    className={`font-medium transition-colors cursor-pointer ${
                      !activeLessonNode && !viewingAllInSubarea
                        ? 'text-blue-600 dark:text-red-400 font-semibold'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {activeSubareaNode.name}
                  </button>
                </li>
              </>
            )}

            {activeLessonNode && (
              <>
                <li aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                  <ChevronRight className="w-3.5 h-3.5" />
                </li>
                <li className="text-slate-900 dark:text-zinc-50 font-semibold truncate max-w-[260px] sm:max-w-[420px]">
                  {activeLessonNode.name}
                </li>
              </>
            )}

            {!activeLessonNode && viewingAllInSubarea && activeSubareaNode && (
              <>
                <li aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                  <ChevronRight className="w-3.5 h-3.5" />
                </li>
                <li className="text-slate-900 dark:text-zinc-50 font-semibold">Todas as questões da subárea</li>
              </>
            )}
          </ol>

          {activeAreaNode && (
            <button
              type="button"
              onClick={handleGoBackOneLevel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-md hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-950 dark:hover:text-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar</span>
            </button>
          )}
        </nav>
      )}

      {/* =====================================================================
          LEVEL 1: CAIXAS DAS 5 GRANDES ÁREAS
      ===================================================================== */}
      {browseMode === 'caixas' && !activeAreaNode && (
        <section aria-label="Grandes Áreas da Residência Médica" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                1. Escolha uma Grande Área
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                Clique em uma das 5 grandes áreas para abrir suas subáreas e temas de aula.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-500">
              {questions.length} {questions.length === 1 ? 'questão no banco' : 'questões no banco'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {hierarchy.map((area) => {
              const previewSubareas = area.subareas
                .slice(0, 3)
                .map((s) => s.name)
                .join(', ');
              const extraCount = Math.max(0, area.subareas.length - 3);

              return (
                <button
                  key={area.specialty}
                  type="button"
                  onClick={() => goToArea(area.specialty)}
                  className="group relative text-left bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 hover:border-blue-500 dark:hover:border-red-500/60 hover:bg-blue-50/60 dark:hover:bg-[#171214] transition-colors flex flex-col justify-between gap-5 overflow-hidden cursor-pointer"
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[2px] opacity-80 group-hover:opacity-100 transition-opacity"
                    style={{ backgroundColor: area.accentColor }}
                  />

                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50 group-hover:text-blue-700 dark:group-hover:text-red-300 transition-colors leading-snug">
                        {area.label}
                      </h3>
                      <ChevronRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 group-hover:text-blue-600 dark:group-hover:text-red-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums">
                      <span>{area.totalSubareas} subáreas</span>
                      <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                      <span>{area.totalLessonTopics} temas de aula</span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-zinc-500 leading-relaxed line-clamp-2">
                      {previewSubareas}
                      {extraCount > 0 ? ` +${extraCount}` : ''}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200 font-medium">
                      {area.totalQuestions}{' '}
                      {area.totalQuestions === 1 ? 'questão' : 'questões'}
                    </span>
                    {area.answered > 0 ? (
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          area.accuracyPercent >= 80
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : area.accuracyPercent >= 60
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {area.accuracyPercent}% acerto
                      </span>
                    ) : (
                      <span className="text-blue-600 dark:text-red-400 font-medium group-hover:text-blue-700 dark:group-hover:text-red-300">
                        Abrir subáreas
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          LEVEL 2: CAIXAS DE SUBÁREAS (Dentro da Grande Área Selecionada)
      ===================================================================== */}
      {browseMode === 'caixas' && activeAreaNode && !activeSubareaNode && (
        <section
          aria-label={`Subáreas de ${activeAreaNode.label}`}
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-50">
                Subáreas de {activeAreaNode.label}
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                {activeAreaNode.totalSubareas} subáreas · {activeAreaNode.totalLessonTopics} temas de aula ·{' '}
                {activeAreaNode.totalQuestions}{' '}
                {activeAreaNode.totalQuestions === 1 ? 'questão cadastrada' : 'questões cadastradas'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCreatingType(creatingType === 'subarea' ? null : 'subarea');
                  setNewBoxName('');
                  setNewBoxError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                <span>Nova Subárea</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenNewQuestion('single', { specialty: activeAreaNode.specialty })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Adicionar questão</span>
              </button>
            </div>
          </div>

          {/* Inline Form: Create Custom Subárea */}
          {creatingType === 'subarea' && (
            <form
              onSubmit={handleCreateBoxSubmit}
              noValidate
              className="bg-white dark:bg-[#121216] border border-blue-200 dark:border-red-500/40 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="new-subarea-input" className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Criar nova caixa de subárea em {activeAreaNode.label}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingType(null);
                    setNewBoxError(null);
                  }}
                  aria-label="Cancelar criação de subárea"
                  className="p-1 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="new-subarea-input"
                  type="text"
                  autoFocus
                  placeholder="Ex.: Geriatria, Dermatologia, Psiquiatria..."
                  value={newBoxName}
                  onChange={(e) => {
                    setNewBoxName(e.target.value);
                    if (newBoxError) setNewBoxError(null);
                  }}
                  maxLength={FIELD_LIMITS.questionSubareaMax}
                  className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Criar Subárea
                </button>
              </div>
              {newBoxError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {newBoxError}
                </p>
              )}
            </form>
          )}

          {/* Grid of Subárea Boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeAreaNode.subareas.map((sub) => (
              <div
                key={sub.key}
                className="group relative bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl hover:border-blue-500 dark:hover:border-red-500/60 hover:bg-blue-50/60 dark:hover:bg-[#171214] transition-colors flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => goToSubarea(sub.key)}
                  className="flex-1 text-left p-5 flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1.5 pr-6">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50 group-hover:text-blue-700 dark:group-hover:text-red-300 transition-colors leading-snug">
                        {sub.name}
                      </h3>
                      <ChevronRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 group-hover:text-blue-600 dark:group-hover:text-red-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                      {sub.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                      {sub.lessonTopics.length}{' '}
                      {sub.lessonTopics.length === 1 ? 'tema' : 'temas'}
                      {' · '}
                      <span className="text-slate-800 dark:text-zinc-200 font-medium">
                        {sub.totalQuestions}{' '}
                        {sub.totalQuestions === 1 ? 'questão' : 'questões'}
                      </span>
                    </span>
                    {sub.answered > 0 ? (
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          sub.accuracyPercent >= 80
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : sub.accuracyPercent >= 60
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {sub.accuracyPercent}%
                      </span>
                    ) : (
                      <span className="text-blue-600 dark:text-red-400 font-medium">Ver aulas</span>
                    )}
                  </div>
                </button>

                {(() => {
                  const deletableInfo = collectDeletableItemsForBox({
                    specialty: activeAreaNode.specialty,
                    subareaName: sub.name,
                    questions,
                    customTopics,
                    currentUserId,
                    isAdmin,
                  });
                  const canDeleteSubarea =
                    (sub.isCustom &&
                      (deletableInfo.matchingBoxIds.length > 0 ||
                        deletableInfo.deletableQuestions.length > 0)) ||
                    deletableInfo.deletableQuestions.length > 0;
                  if (!canDeleteSubarea) return null;
                  return (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteSubareaDialog(activeAreaNode.specialty, sub.name, sub.isCustom);
                      }}
                      aria-label={`Excluir subárea ${sub.name}`}
                      title={
                        sub.isCustom
                          ? 'Excluir subárea e questões'
                          : 'Limpar suas questões desta subárea'
                      }
                      className="absolute top-3.5 right-10 p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  );
                })()}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =====================================================================
          LEVEL 3: CAIXAS DE TEMAS DA AULA (Dentro da Subárea Selecionada)
      ===================================================================== */}
      {browseMode === 'caixas' &&
        activeAreaNode &&
        activeSubareaNode &&
        !activeLessonNode &&
        !viewingAllInSubarea && (
          <section
            aria-label={`Temas de aula de ${activeSubareaNode.name}`}
            className="space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                  {activeAreaNode.label}
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-50 mt-0.5">
                  Temas de Aula — {activeSubareaNode.name}
                </h2>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {activeSubareaNode.lessonTopics.length}{' '}
                  {activeSubareaNode.lessonTopics.length === 1 ? 'tema de aula' : 'temas de aula'} ·{' '}
                  {activeSubareaNode.totalQuestions}{' '}
                  {activeSubareaNode.totalQuestions === 1
                    ? 'questão cadastrada'
                    : 'questões cadastradas'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeSubareaNode.totalQuestions > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewingAllInSubarea(true);
                      setFocusOpenedFromCard(true);
                      setFocusSolverOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                    <span>Resolver todas ({activeSubareaNode.totalQuestions})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCreatingType(creatingType === 'lesson' ? null : 'lesson');
                    setNewBoxName('');
                    setNewBoxError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                  <span>Novo Tema de Aula</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenNewQuestion('single', {
                      specialty: activeAreaNode.specialty,
                      subarea: activeSubareaNode.name,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Adicionar questão</span>
                </button>
              </div>
            </div>

            {/* Inline Form: Create Custom Tema da Aula */}
            {creatingType === 'lesson' && (
              <form
                onSubmit={handleCreateBoxSubmit}
                noValidate
                className="bg-white dark:bg-[#121216] border border-blue-200 dark:border-red-500/40 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="new-lesson-input" className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    Criar nova caixa de tema da aula em {activeSubareaNode.name}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingType(null);
                      setNewBoxError(null);
                    }}
                    aria-label="Cancelar criação de tema da aula"
                    className="p-1 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="new-lesson-input"
                    type="text"
                    autoFocus
                    placeholder="Ex.: Dissecção Aguda de Aorta, Pericardites, Síncope..."
                    value={newBoxName}
                    onChange={(e) => {
                      setNewBoxName(e.target.value);
                      if (newBoxError) setNewBoxError(null);
                    }}
                    maxLength={FIELD_LIMITS.questionSubtopicMax}
                    className="flex-1 px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Criar Tema
                  </button>
                </div>
                {newBoxError && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {newBoxError}
                  </p>
                )}
              </form>
            )}

            {/* Empty Custom Subarea State (when user created a fresh subarea with 0 lesson topics) */}
            {activeSubareaNode.lessonTopics.length === 0 ? (
              <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                  Nenhum tema de aula criado em {activeSubareaNode.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Crie caixas para cada aula que você vai estudar nesta subárea e organize suas questões por tema.
                </p>
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingType('lesson');
                      setNewBoxName('');
                      setNewBoxError(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Criar primeiro tema de aula</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeSubareaNode.lessonTopics.map((topic) => {
                  const deletableInfo = collectDeletableItemsForBox({
                    specialty: activeAreaNode.specialty,
                    subareaName: activeSubareaNode.name,
                    lessonTopicName: topic.name,
                    questions,
                    customTopics,
                    currentUserId,
                    isAdmin,
                  });
                  const canDeleteTopic =
                    (topic.isCustom &&
                      (deletableInfo.matchingBoxIds.length > 0 ||
                        deletableInfo.deletableQuestions.length > 0)) ||
                    deletableInfo.deletableQuestions.length > 0;

                  return (
                    <div
                      key={topic.key}
                      className="group relative bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl hover:border-blue-500 dark:hover:border-red-500/60 hover:bg-blue-50/60 dark:hover:bg-[#171214] transition-colors flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => goToLessonTopic(topic.key, topic.totalQuestions > 0)}
                        className="flex-1 text-left p-5 pb-3.5 flex flex-col justify-between gap-4 cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-3 pr-8">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <FolderOpen className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0 mt-0.5" />
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50 group-hover:text-blue-700 dark:group-hover:text-red-300 transition-colors leading-snug">
                              {topic.name}
                            </h3>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 group-hover:text-blue-600 dark:group-hover:text-red-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                        </div>

                        <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200 font-medium">
                            {topic.totalQuestions}{' '}
                            {topic.totalQuestions === 1 ? 'questão' : 'questões'}
                          </span>
                          {topic.answered > 0 ? (
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                topic.accuracyPercent >= 80
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : topic.accuracyPercent >= 60
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {topic.answered}/{topic.totalQuestions} · {topic.accuracyPercent}%
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-zinc-400 group-hover:text-blue-600 dark:group-hover:text-red-400 transition-colors">
                              {topic.totalQuestions > 0 ? 'Resolver tema' : 'Abrir caixa'}
                            </span>
                          )}
                        </div>
                      </button>

                      {topic.totalQuestions > 0 && (
                        <div className="px-5 pb-3.5 flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-zinc-800/50 pt-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goToLessonTopic(topic.key, false);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Gerenciar questões</span>
                          </button>
                          {canDeleteTopic && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDeleteLessonDialog(
                                  activeAreaNode.specialty,
                                  activeSubareaNode.name,
                                  topic.name,
                                  topic.isCustom,
                                );
                              }}
                              aria-label={`Excluir subtópico ${topic.name}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{topic.isCustom ? 'Excluir subtópico' : 'Limpar'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {topic.totalQuestions === 0 && canDeleteTopic && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDeleteLessonDialog(
                              activeAreaNode.specialty,
                              activeSubareaNode.name,
                              topic.name,
                              topic.isCustom,
                            );
                          }}
                          aria-label={`Excluir subtópico ${topic.name}`}
                          title="Excluir subtópico"
                          className="absolute top-3.5 right-3.5 p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

      {/* =====================================================================
          LEVEL 4 (QUESTÕES DO TEMA) OR FLAT "TODAS AS QUESTÕES" STAGE
      ===================================================================== */}
      {isInQuestionStage && (
        <div className="space-y-5">
          {/* Contextual Topic Banner when inside a Lesson Box or Subarea */}
          {browseMode === 'caixas' && activeAreaNode && activeSubareaNode && (
            <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-zinc-400">
                  <span>{activeAreaNode.label}</span>
                  <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
                  <span className="text-blue-600 dark:text-red-400 font-medium">{activeSubareaNode.name}</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-50 mt-0.5">
                  {activeLessonNode ? activeLessonNode.name : `Todas as questões de ${activeSubareaNode.name}`}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeLessonNode &&
                  (() => {
                    const deletableInfo = collectDeletableItemsForBox({
                      specialty: activeAreaNode.specialty,
                      subareaName: activeSubareaNode.name,
                      lessonTopicName: activeLessonNode.name,
                      questions,
                      customTopics,
                      currentUserId,
                      isAdmin,
                    });
                    const canDeleteActiveLesson =
                      (activeLessonNode.isCustom &&
                        (deletableInfo.matchingBoxIds.length > 0 ||
                          deletableInfo.deletableQuestions.length > 0)) ||
                      deletableInfo.deletableQuestions.length > 0;
                    if (!canDeleteActiveLesson) return null;
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          openDeleteLessonDialog(
                            activeAreaNode.specialty,
                            activeSubareaNode.name,
                            activeLessonNode.name,
                            activeLessonNode.isCustom,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {activeLessonNode.isCustom ? 'Excluir subtópico' : 'Limpar questões'}
                        </span>
                      </button>
                    );
                  })()}
                <button
                  type="button"
                  onClick={() => onOpenNewQuestion('single', currentPrefill)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>
                    {activeLessonNode ? 'Adicionar questão neste tema' : 'Adicionar questão'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Filters Bar */}
          <section
            aria-label="Filtros do banco de questões"
            className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 space-y-3"
          >
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
                browseMode === 'todas' ? 'lg:grid-cols-6' : 'lg:grid-cols-4'
              }`}
            >
              {browseMode === 'todas' && (
                <>
                  <div>
                    <label htmlFor="filter-specialty" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                      Grande Área
                    </label>
                    <select
                      id="filter-specialty"
                      value={filters.specialty}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          specialty: e.target.value as SpecialtyId | 'todas',
                          subarea: 'todas',
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                    >
                      <option value="todas">Todas as Áreas</option>
                      {SPECIALTIES.map((spec) => (
                        <option key={spec.id} value={spec.id}>
                          {spec.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="filter-subarea" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                      Subárea
                    </label>
                    <select
                      id="filter-subarea"
                      value={filters.subarea ?? 'todas'}
                      disabled={filters.specialty === 'todas'}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          subarea: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none disabled:opacity-50"
                    >
                      <option value="todas">Todas as Subáreas</option>
                      {flatSubareaOptions.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label htmlFor="filter-year" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  Ano
                </label>
                <select
                  id="filter-year"
                  value={String(filters.year)}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      year: e.target.value === 'todos' ? 'todos' : Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 text-sm tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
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
                <label htmlFor="filter-institution" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  Instituição
                </label>
                <select
                  id="filter-institution"
                  value={filters.institution}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      institution: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                >
                  <option value="todas">Todas as Instituições</option>
                  {availableInstitutions.map((inst) => (
                    <option key={inst} value={inst}>
                      {inst}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter-status" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  Situação
                </label>
                <select
                  id="filter-status"
                  value={filters.status}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      status: e.target.value as QuestionFilters['status'],
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                >
                  <option value="todas">Todas</option>
                  <option value="nao_resolvidas">Não resolvidas</option>
                  <option value="erradas">Caderno de Erros</option>
                  <option value="favoritas">Marcadas / Favoritas</option>
                </select>
              </div>

              <div>
                <label htmlFor="filter-search" className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1">
                  Buscar palavra-chave
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="filter-search"
                    type="search"
                    placeholder="Ex.: IAM, trauma, PNI..."
                    value={filters.searchQuery}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                    }
                    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {hasSecondaryFilters && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-zinc-800/80 text-xs">
                <span className="text-slate-600 dark:text-zinc-400">Filtros ativos aplicados</span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </section>

          {/* Empty State or Populated Workspace */}
          {filteredQuestions.length === 0 ? (
            <section className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-10 text-center">
              <div className="max-w-lg mx-auto space-y-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  {activeLessonNode
                    ? `Nenhuma questão cadastrada em "${activeLessonNode.name}"`
                    : questions.length === 0
                      ? 'Seu banco de questões está vazio'
                      : 'Nenhuma questão encontrada com os filtros atuais'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {activeLessonNode
                    ? 'Cadastre suas questões desta aula informando banca, ano e o comentário detalhado de cada alternativa. O formulário já abre preenchido com esta área, subárea e tema.'
                    : questions.length === 0
                      ? 'Adicione suas próprias questões de provas anteriores informando grande área, subárea, tema da aula, ano, instituição e o comentário detalhado de cada alternativa.'
                      : 'Ajuste os filtros ou adicione uma nova questão para começar a resolver.'}
                </p>
                <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenNewQuestion('single', currentPrefill)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4" />
                    <span>
                      {activeLessonNode ? 'Adicionar questão neste tema' : 'Adicionar primeira questão'}
                    </span>
                  </button>
                  {hasSecondaryFilters ? (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenNewQuestion('import', currentPrefill)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <FileJson className="w-4 h-4 text-blue-600 dark:text-red-400" />
                      <span>Importar em lote (Texto / CSV / JSON)</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Rail: Filtered Question List */}
              <aside
                aria-label="Lista de questões filtradas"
                className="lg:col-span-4 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-zinc-400">
                  <span>Questões ({filteredQuestions.length})</span>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200">
                    {activeIndex + 1}/{filteredQuestions.length}
                  </span>
                </div>
                <ul className="divide-y divide-slate-200/80 dark:divide-zinc-800/70 max-h-[680px] overflow-y-auto">
                  {filteredQuestions.map((q, idx) => {
                    const attempt = attempts[q.id];
                    const isSelected = q.id === activeQuestion?.id;
                    const specMeta = SPECIALTY_MAP[q.specialty];
                    const subareaLabel = resolveQuestionSubarea(q);
                    const lessonLabel = resolveQuestionLessonTopic(q);

                    const canManage = canUserManageQuestion(q, currentUserId, isAdmin);
                    const isConfirmingRow = confirmDeleteId === q.id;

                    return (
                      <li key={q.id} className={isSelected ? 'bg-blue-50 dark:bg-red-600/12' : 'hover:bg-slate-100 dark:hover:bg-zinc-900/70'}>
                        <div className="flex items-start gap-1 pr-2">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectQuestion(q.id);
                            }}
                            className="flex-1 min-w-0 text-left px-4 py-3.5 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
                              <span className={`truncate font-medium ${isSelected ? 'text-blue-700 dark:text-red-300' : 'text-slate-800 dark:text-zinc-200'}`}>
                                {idx + 1}. {q.institution} · {q.year}
                              </span>
                              <span className="shrink-0 font-medium">
                                {attempt ? (
                                  attempt.isCorrect ? (
                                    <span className="text-emerald-700 dark:text-emerald-400">Acerto</span>
                                  ) : (
                                    <span className="text-rose-600 dark:text-rose-400">Erro</span>
                                  )
                                ) : (
                                  <span className="text-slate-500 dark:text-zinc-500">Pendente</span>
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

                          {canManage && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectQuestion(q.id);
                                setConfirmDeleteId(isConfirmingRow ? null : q.id);
                              }}
                              aria-label={`Excluir questão ${idx + 1}`}
                              title="Excluir questão"
                              className="mt-3 p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-colors shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {isConfirmingRow && canManage && (
                          <div className="px-4 pb-3 flex items-center justify-between gap-2 text-xs bg-rose-50 dark:bg-rose-500/10 border-t border-rose-200 dark:border-rose-500/20 pt-2">
                            <span className="text-rose-800 dark:text-rose-200 font-medium">Excluir esta questão?</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                Não
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmDelete(q.id)}
                                className="px-2 py-1 font-semibold text-white bg-rose-600 rounded hover:bg-rose-500 cursor-pointer"
                              >
                                Excluir
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </aside>

              {/* Right Stage: Active Question & Detailed Per-Option Commentary */}
              {activeQuestion && (
                <article className="lg:col-span-8 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 sm:p-7 space-y-6">
                  {/* Unboxed Metadata Header + Controls */}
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
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setFocusOpenedFromCard(false);
                          setFocusSolverOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Responder em tela cheia</span>
                      </button>
                      {onScheduleSpacedReviews && (
                        <button
                          type="button"
                          onClick={() => {
                            const lessonName = resolveQuestionLessonTopic(activeQuestion);
                            const count = onScheduleSpacedReviews({
                              topic: lessonName,
                              specialty: activeQuestion.specialty,
                              durationMinutes: 30,
                            });
                            if (count > 0) {
                              setScheduledReviewNotice(
                                `Revisões 1 / 7 / 15 / 30 dias agendadas para "${lessonName}" no Cronograma 2027.`,
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#18181D] text-slate-800 dark:text-zinc-200 hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          title="Agendar revisões automáticas de 1, 7, 15 e 30 dias deste tema no Cronograma 2027"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                          <span>Revisões 1/7/15/30d</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFlag(activeQuestion)}
                        aria-label={
                          activeAttempt?.flagged
                            ? 'Remover dos favoritos'
                            : 'Marcar questão para revisão'
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          activeAttempt?.flagged
                            ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#18181D] text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>{activeAttempt?.flagged ? 'Marcada' : 'Marcar'}</span>
                      </button>
                      {canUserManageQuestion(activeQuestion, currentUserId, isAdmin) ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditQuestion(activeQuestion)}
                            aria-label="Editar questão"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(activeQuestion.id)}
                            aria-label="Excluir questão"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Excluir</span>
                          </button>
                        </>
                      ) : (
                        !currentUserId &&
                        activeQuestion.isShared &&
                        onRequestAuth && (
                          <button
                            type="button"
                            onClick={onRequestAuth}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20 rounded-lg transition-colors cursor-pointer"
                          >
                            <span>Entrar para gerenciar</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {scheduledReviewNotice && (
                    <div
                      role="status"
                      className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200"
                    >
                      <span>{scheduledReviewNotice}</span>
                      <div className="flex items-center gap-3">
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate('cronograma')}
                            className="font-semibold text-emerald-700 dark:text-emerald-300 underline hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            Abrir Cronograma 2027
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setScheduledReviewNotice(null)}
                          aria-label="Fechar aviso de revisão"
                          className="text-emerald-700 dark:text-emerald-300/80 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {confirmDeleteId === activeQuestion.id && (
                    <div className="p-3.5 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 rounded-lg flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-medium text-rose-800 dark:text-rose-200">
                        Excluir esta questão permanentemente do seu banco?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-md cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(activeQuestion.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-md hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
                        >
                          Confirmar exclusão
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Clinical Vignette */}
                  <div className="text-[15px] text-slate-800 dark:text-zinc-200 leading-[1.7] whitespace-pre-line">
                    {activeQuestion.vignette}
                  </div>

                  {/* Answer Options */}
                  <div className="space-y-2.5" role="radiogroup" aria-label="Alternativas da questão">
                    {activeQuestion.options.map((optText, idx) => {
                      const letter = OPTION_LETTERS[idx] ?? String(idx + 1);
                      const eliminated = (eliminatedByQuestion[activeQuestion.id] ?? []).includes(idx);
                      const chosenIndex = showFeedback ? activeAttempt?.selectedIndex : pendingOption;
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
                        onClick={handleConfirmAnswer}
                        className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        Responder Questão
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStartRetry}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Refazer questão</span>
                      </button>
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

                  {/* Detailed Per-Option Commentary (Correct & Incorrect) */}
                  {showFeedback && activeAttempt && (
                    <section
                      aria-label="Comentários detalhados das alternativas"
                      className="pt-5 border-t border-slate-200 dark:border-zinc-800 space-y-4"
                    >
                      <div
                        className={`p-4 rounded-lg border flex items-start gap-3 ${
                          activeAttempt.isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-100'
                            : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/35 text-rose-900 dark:text-rose-100'
                        }`}
                      >
                        {activeAttempt.isCorrect ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1.5">
                          <div className="text-sm font-semibold">
                            {activeAttempt.isCorrect
                              ? `Resposta correta — Alternativa ${OPTION_LETTERS[activeQuestion.correctIndex]}`
                              : `Resposta incorreta — Você marcou ${OPTION_LETTERS[activeAttempt.selectedIndex]}, mas o gabarito é ${OPTION_LETTERS[activeQuestion.correctIndex]}`}
                          </div>
                          {!activeAttempt.isCorrect && (
                            <div className="space-y-2.5 pt-0.5">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-rose-800 dark:text-rose-200/90">
                                <span>
                                  Adicionada automaticamente ao Caderno de Erros ({SPECIALTY_MAP[activeQuestion.specialty].shortLabel}).
                                </span>
                                {onOpenErrorNotebook && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenErrorNotebook(activeQuestion.specialty)}
                                    className="font-semibold text-blue-700 dark:text-red-300 underline hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                  >
                                    Abrir Caderno de Erros
                                  </button>
                                )}
                              </div>
                              {onCreateFlashcardFromQuestion && (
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
                                          onClick={() => onNavigate('flashcards')}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 transition-colors cursor-pointer"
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
                            </div>
                          )}
                          {activeQuestion.keyTakeaway && (
                            <p className="text-xs leading-relaxed opacity-90">
                              <strong>Ponto-chave:</strong> {activeQuestion.keyTakeaway}
                            </p>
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
                            const wasSelected = idx === activeAttempt.selectedIndex;
                            const comment = activeQuestion.optionComments[idx] || 'Sem comentário cadastrado.';

                            return (
                              <div
                                key={letter}
                                className={`p-4 ${
                                  isCorrectOpt ? 'bg-emerald-500/[0.06]' : 'bg-slate-50 dark:bg-[#151519]'
                                }`}
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold">
                                  <span
                                    className={
                                      isCorrectOpt ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-800 dark:text-zinc-200'
                                    }
                                  >
                                    Alternativa {letter}
                                  </span>
                                  <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                                    ·
                                  </span>
                                  <span
                                    className={
                                      isCorrectOpt ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                                    }
                                  >
                                    {isCorrectOpt ? 'Correta' : 'Incorreta'}
                                  </span>
                                  {wasSelected && (
                                    <>
                                      <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                                        ·
                                      </span>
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
        </div>
      )}

      {/* Full-Screen Distraction-Free Question Solver */}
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
          onScheduleSpacedReviews={onScheduleSpacedReviews}
          blockTopicContext={
            activeAreaNode && (activeLessonNode || activeSubareaNode)
              ? {
                  topic: activeLessonNode?.name ?? activeSubareaNode!.name,
                  specialty: activeAreaNode.specialty,
                }
              : undefined
          }
          onNavigate={onNavigate}
          onBack={() => {
            setFocusSolverOpen(false);
            if (focusOpenedFromCard && browseMode === 'caixas') {
              setSelectedLessonKey(null);
              setViewingAllInSubarea(false);
              setFocusOpenedFromCard(false);
            }
          }}
        />
      )}

      {/* Confirmation Dialog for Deleting Subtopic / Subarea (+ its manageable questions) */}
      {pendingBoxDelete &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-delete-box-title"
            className="fixed inset-0 z-[100] bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingBoxDelete(null);
            }}
          >
            <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="confirm-delete-box-title"
                    className="text-base font-semibold text-slate-900 dark:text-zinc-50"
                  >
                    {pendingBoxDelete.kind === 'lesson'
                      ? pendingBoxDelete.isCustom
                        ? `Excluir subtópico "${pendingBoxDelete.title}"?`
                        : `Limpar questões de "${pendingBoxDelete.title}"?`
                      : pendingBoxDelete.isCustom
                        ? `Excluir subárea "${pendingBoxDelete.title}"?`
                        : `Limpar questões de "${pendingBoxDelete.title}"?`}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                    {pendingBoxDelete.deletableQuestionIds.length > 0
                      ? `Esta ação apagará permanentemente ${pendingBoxDelete.deletableQuestionIds.length} ${
                          pendingBoxDelete.deletableQuestionIds.length === 1
                            ? 'questão cadastrada'
                            : 'questões cadastradas'
                        }${
                          pendingBoxDelete.isCustom
                            ? pendingBoxDelete.kind === 'lesson'
                              ? ' e removerá este subtópico.'
                              : ' e removerá esta subárea personalizada.'
                            : '.'
                        }`
                      : pendingBoxDelete.kind === 'lesson'
                        ? 'Este subtópico personalizado será removido da sua organização.'
                        : 'Esta subárea personalizada e seus subtópicos vazios serão removidos.'}
                  </p>
                  {pendingBoxDelete.protectedCount > 0 && (
                    <p className="text-xs text-amber-700 dark:text-amber-300 mt-2 leading-relaxed">
                      {pendingBoxDelete.protectedCount}{' '}
                      {pendingBoxDelete.protectedCount === 1
                        ? 'questão publicada por outro usuário será mantida.'
                        : 'questões publicadas por outros usuários serão mantidas.'}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPendingBoxDelete(null)}
                  aria-label="Fechar confirmação"
                  className="p-1.5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingBoxDelete(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmBoxDelete}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-500 transition-colors cursor-pointer"
                >
                  Confirmar exclusão
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
