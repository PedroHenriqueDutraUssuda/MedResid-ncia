import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Eye,
  FolderOpen,
  FolderPlus,
  Layers,
  ListFilter,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FlashcardImportModal } from './FlashcardImportModal';
import type { FlashcardDraftInput } from '../utils/importExport';
import type {
  CustomTopicBox,
  Flashcard,
  SM2Rating,
  SpecialtyId,
} from '../types/study';
import {
  FIELD_LIMITS,
  SPECIALTIES,
  SPECIALTY_MAP,
  buildFlashcardHierarchy,
  buildHiddenFlashcardAreaKey,
  buildHiddenFlashcardLessonKey,
  buildHiddenFlashcardSubareaKey,
  calculateNextSM2Review,
  collectDeletableFlashcardItems,
  formatIntervalLabel,
  getFlashcardLessonTopicsForSubarea,
  getFlashcardSubareasForSpecialty,
  getLocalDateString,
  isCardDue,
  normalizeTopicKey,
  resolveFlashcardLessonTopic,
  resolveFlashcardSubarea,
  validateFlashcardInput,
  validateTopicBoxInput,
} from '../utils/studyEngine';

const HIDDEN_FLASHCARD_AREAS_STORAGE_KEY = 'ph_residencia_fc_hidden_areas_v1';

function readHiddenFlashcardAreaKeys(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_FLASHCARD_AREAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function saveHiddenFlashcardAreaKeys(keys: string[]): void {
  try {
    window.localStorage.setItem(HIDDEN_FLASHCARD_AREAS_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage errors
  }
}

interface PendingAreaDeleteState {
  kind: 'area' | 'subarea' | 'lesson';
  specialty: SpecialtyId;
  subareaName?: string;
  lessonTopicName?: string;
  title: string;
  isCustom: boolean;
  cardIds: string[];
  boxIds: string[];
}

interface FlashcardsViewProps {
  flashcards: Flashcard[];
  customTopics: CustomTopicBox[];
  onRateFlashcard: (card: Flashcard, rating: SM2Rating) => void;
  onCreateFlashcard: (input: {
    front: string;
    back: string;
    specialty: SpecialtyId;
    subarea: string;
    topic: string;
  }) => void;
  onDeleteFlashcard: (cardId: string) => void;
  onImportFlashcardsBatch?: (drafts: FlashcardDraftInput[]) => void;
  onCreateTopicBox: (input: {
    specialty: SpecialtyId;
    subarea: string;
    lessonTopic: string;
  }) => void;
  onDeleteTopicBox: (boxId: string) => void;
  onDeleteFlashcardAreaBatch?: (input: { cardIds: string[]; boxIds: string[] }) => void;
}

const RATINGS: { value: SM2Rating; label: string; toneClass: string }[] = [
  { value: 1, label: 'Errei', toneClass: 'border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/15' },
  { value: 2, label: 'Difícil', toneClass: 'border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/15' },
  { value: 3, label: 'Bom', toneClass: 'border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/15' },
  { value: 4, label: 'Fácil', toneClass: 'border-blue-300 dark:border-sky-500/40 text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-sky-500/15' },
];

type BrowseMode = 'caixas' | 'todos';

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  flashcards,
  customTopics,
  onRateFlashcard,
  onCreateFlashcard,
  onDeleteFlashcard,
  onImportFlashcardsBatch,
  onCreateTopicBox,
  onDeleteTopicBox,
  onDeleteFlashcardAreaBatch,
}) => {
  const [browseMode, setBrowseMode] = useState<BrowseMode>('caixas');
  const [activeArea, setActiveArea] = useState<SpecialtyId | null>(null);
  const [activeSubareaKey, setActiveSubareaKey] = useState<string | null>(null);
  const [activeLessonKey, setActiveLessonKey] = useState<string | null>(null);
  const [viewingAllInSubarea, setViewingAllInSubarea] = useState(false);

  // Flat-mode filter
  const [specialtyFilter, setSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');

  // Inline custom box creation state (subarea or lesson topic)
  const [creatingType, setCreatingType] = useState<'subarea' | 'lesson' | null>(null);
  const [newBoxName, setNewBoxName] = useState('');
  const [newBoxError, setNewBoxError] = useState<string | null>(null);

  // Area / Subarea / Topic deletion & hidden default areas state
  const [hiddenAreaKeys, setHiddenAreaKeys] = useState<string[]>(() =>
    readHiddenFlashcardAreaKeys(),
  );
  const [pendingDelete, setPendingDelete] = useState<PendingAreaDeleteState | null>(null);

  // Active recall & flashcard creation form state
  const [revealed, setRevealed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [specialty, setSpecialty] = useState<SpecialtyId>('clinica_medica');
  const [subarea, setSubarea] = useState('');
  const [topic, setTopic] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const today = getLocalDateString();

  const hiddenAreaKeySet = useMemo(() => new Set(hiddenAreaKeys), [hiddenAreaKeys]);

  const updateHiddenAreaKeys = (updater: (prev: string[]) => string[]) => {
    setHiddenAreaKeys((prev) => {
      const next = Array.from(new Set(updater(prev)));
      saveHiddenFlashcardAreaKeys(next);
      return next;
    });
  };

  const unhideKeysForTarget = (spec: SpecialtyId, subName?: string, lessonName?: string) => {
    const keysToRemove = new Set<string>([buildHiddenFlashcardAreaKey(spec)]);
    if (subName) keysToRemove.add(buildHiddenFlashcardSubareaKey(spec, subName));
    if (subName && lessonName) {
      keysToRemove.add(buildHiddenFlashcardLessonKey(spec, subName, lessonName));
    }
    updateHiddenAreaKeys((prev) => prev.filter((k) => !keysToRemove.has(k)));
  };

  const openDeleteAreaDialog = (spec: SpecialtyId, label: string) => {
    const { matchingCardIds, matchingBoxIds } = collectDeletableFlashcardItems({
      specialty: spec,
      flashcards,
      customTopics,
    });
    setPendingDelete({
      kind: 'area',
      specialty: spec,
      title: label,
      isCustom: false,
      cardIds: matchingCardIds,
      boxIds: matchingBoxIds,
    });
  };

  const openDeleteSubareaDialog = (spec: SpecialtyId, subName: string, isCustom: boolean) => {
    const { matchingCardIds, matchingBoxIds } = collectDeletableFlashcardItems({
      specialty: spec,
      subareaName: subName,
      flashcards,
      customTopics,
    });
    setPendingDelete({
      kind: 'subarea',
      specialty: spec,
      subareaName: subName,
      title: subName,
      isCustom,
      cardIds: matchingCardIds,
      boxIds: matchingBoxIds,
    });
  };

  const openDeleteLessonDialog = (
    spec: SpecialtyId,
    subName: string,
    lessonName: string,
    isCustom: boolean,
  ) => {
    const { matchingCardIds, matchingBoxIds } = collectDeletableFlashcardItems({
      specialty: spec,
      subareaName: subName,
      lessonTopicName: lessonName,
      flashcards,
      customTopics,
    });
    setPendingDelete({
      kind: 'lesson',
      specialty: spec,
      subareaName: subName,
      lessonTopicName: lessonName,
      title: lessonName,
      isCustom,
      cardIds: matchingCardIds,
      boxIds: matchingBoxIds,
    });
  };

  const handleConfirmDeleteArea = () => {
    if (!pendingDelete) return;

    if (onDeleteFlashcardAreaBatch) {
      onDeleteFlashcardAreaBatch({
        cardIds: pendingDelete.cardIds,
        boxIds: pendingDelete.boxIds,
      });
    } else {
      for (const cardId of pendingDelete.cardIds) onDeleteFlashcard(cardId);
      for (const boxId of pendingDelete.boxIds) onDeleteTopicBox(boxId);
    }

    // Hide default curriculum area/subarea/topic so it disappears from Flashcards too
    if (pendingDelete.kind === 'area') {
      updateHiddenAreaKeys((prev) => [...prev, buildHiddenFlashcardAreaKey(pendingDelete.specialty)]);
      if (activeArea === pendingDelete.specialty) {
        setActiveArea(null);
        setActiveSubareaKey(null);
        setActiveLessonKey(null);
        setViewingAllInSubarea(false);
        setRevealed(false);
      }
    } else if (pendingDelete.kind === 'subarea' && pendingDelete.subareaName) {
      if (!pendingDelete.isCustom) {
        updateHiddenAreaKeys((prev) => [
          ...prev,
          buildHiddenFlashcardSubareaKey(pendingDelete.specialty, pendingDelete.subareaName!),
        ]);
      }
      if (
        activeSubareaNode &&
        normalizeTopicKey(activeSubareaNode.name) === normalizeTopicKey(pendingDelete.subareaName)
      ) {
        setActiveSubareaKey(null);
        setActiveLessonKey(null);
        setViewingAllInSubarea(false);
        setRevealed(false);
      }
    } else if (
      pendingDelete.kind === 'lesson' &&
      pendingDelete.subareaName &&
      pendingDelete.lessonTopicName
    ) {
      if (!pendingDelete.isCustom) {
        updateHiddenAreaKeys((prev) => [
          ...prev,
          buildHiddenFlashcardLessonKey(
            pendingDelete.specialty,
            pendingDelete.subareaName!,
            pendingDelete.lessonTopicName!,
          ),
        ]);
      }
      if (
        activeLessonNode &&
        normalizeTopicKey(activeLessonNode.name) === normalizeTopicKey(pendingDelete.lessonTopicName)
      ) {
        setActiveLessonKey(null);
        setViewingAllInSubarea(false);
        setRevealed(false);
      }
    }

    setPendingDelete(null);
  };

  const handleRestoreHiddenAreas = () => {
    updateHiddenAreaKeys(() => []);
  };

  const hierarchy = useMemo(
    () => buildFlashcardHierarchy(flashcards, customTopics, today, hiddenAreaKeySet),
    [flashcards, customTopics, today, hiddenAreaKeySet],
  );

  const totalDueAll = useMemo(
    () => flashcards.filter((c) => isCardDue(c, today)).length,
    [flashcards, today],
  );

  const activeAreaNode = useMemo(
    () => (activeArea ? hierarchy.find((a) => a.specialty === activeArea) ?? null : null),
    [hierarchy, activeArea],
  );

  const activeSubareaNode = useMemo(
    () =>
      activeAreaNode && activeSubareaKey
        ? activeAreaNode.subareas.find((s) => s.key === activeSubareaKey) ?? null
        : null,
    [activeAreaNode, activeSubareaKey],
  );

  const activeLessonNode = useMemo(
    () =>
      activeSubareaNode && activeLessonKey
        ? activeSubareaNode.lessonTopics.find((t) => t.key === activeLessonKey) ?? null
        : null,
    [activeSubareaNode, activeLessonKey],
  );

  const isInReviewStage =
    browseMode === 'todos' ||
    Boolean(activeAreaNode && activeSubareaNode && (activeLessonNode || viewingAllInSubarea));

  // Scope cards to active drill-down box or flat specialty filter
  const scopedCards = useMemo(() => {
    if (browseMode === 'todos') {
      return specialtyFilter === 'todas'
        ? flashcards
        : flashcards.filter((c) => c.specialty === specialtyFilter);
    }

    if (!activeAreaNode || !activeSubareaNode) return [];

    return flashcards.filter((c) => {
      if (c.specialty !== activeAreaNode.specialty) return false;
      if (normalizeTopicKey(resolveFlashcardSubarea(c)) !== activeSubareaNode.key) return false;
      if (activeLessonNode) {
        return normalizeTopicKey(resolveFlashcardLessonTopic(c)) === activeLessonNode.key;
      }
      return true;
    });
  }, [
    browseMode,
    specialtyFilter,
    flashcards,
    activeAreaNode,
    activeSubareaNode,
    activeLessonNode,
  ]);

  const dueQueue = useMemo(
    () => scopedCards.filter((c) => isCardDue(c, today)),
    [scopedCards, today],
  );

  const currentCard = dueQueue[0] ?? null;

  // Autocomplete suggestions for flashcard creation form
  const formSubareaOptions = useMemo(
    () => getFlashcardSubareasForSpecialty(specialty, flashcards, customTopics),
    [specialty, flashcards, customTopics],
  );

  const formLessonOptions = useMemo(
    () => getFlashcardLessonTopicsForSubarea(specialty, subarea, flashcards, customTopics),
    [specialty, subarea, flashcards, customTopics],
  );

  // Navigation helpers
  const goToRootAreas = () => {
    setActiveArea(null);
    setActiveSubareaKey(null);
    setActiveLessonKey(null);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxError(null);
    setRevealed(false);
  };

  const goToArea = (spec: SpecialtyId) => {
    setActiveArea(spec);
    setActiveSubareaKey(null);
    setActiveLessonKey(null);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxError(null);
    setRevealed(false);
  };

  const goToSubarea = (subKey: string) => {
    setActiveSubareaKey(subKey);
    setActiveLessonKey(null);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxError(null);
    setRevealed(false);
  };

  const goToLessonTopic = (lessonKey: string) => {
    setActiveLessonKey(lessonKey);
    setViewingAllInSubarea(false);
    setCreatingType(null);
    setNewBoxError(null);
    setRevealed(false);
  };

  const handleGoBackOneLevel = () => {
    if (activeLessonKey || viewingAllInSubarea) {
      setActiveLessonKey(null);
      setViewingAllInSubarea(false);
      setRevealed(false);
    } else if (activeSubareaKey) {
      setActiveSubareaKey(null);
      setCreatingType(null);
    } else if (activeArea) {
      setActiveArea(null);
      setCreatingType(null);
    }
  };

  const openCreateForm = (prefill?: {
    specialty?: SpecialtyId;
    subarea?: string;
    topic?: string;
  }) => {
    const nextSpec =
      prefill?.specialty ??
      activeAreaNode?.specialty ??
      (specialtyFilter !== 'todas' ? specialtyFilter : 'clinica_medica');
    const nextSub = prefill?.subarea ?? activeSubareaNode?.name ?? '';
    const nextTopic = prefill?.topic ?? activeLessonNode?.name ?? '';

    setSpecialty(nextSpec);
    setSubarea(nextSub);
    setTopic(nextTopic);
    setFormError(null);
    setShowForm(true);
  };

  const handleCreateBoxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAreaNode || !creatingType) return;

    const cleanName = newBoxName.trim();
    if (creatingType === 'subarea') {
      const err = validateTopicBoxInput({
        specialty: activeAreaNode.specialty,
        subarea: cleanName,
        lessonTopic: '',
        requireLessonTopic: false,
      });
      if (err) {
        setNewBoxError(err);
        return;
      }
      const alreadyExists = activeAreaNode.subareas.some(
        (s) => s.key === normalizeTopicKey(cleanName),
      );
      if (alreadyExists) {
        setNewBoxError('Essa subárea já existe dentro desta grande área.');
        return;
      }
      unhideKeysForTarget(activeAreaNode.specialty, cleanName);
      onCreateTopicBox({
        specialty: activeAreaNode.specialty,
        subarea: cleanName,
        lessonTopic: '',
      });
    } else if (creatingType === 'lesson' && activeSubareaNode) {
      const err = validateTopicBoxInput({
        specialty: activeAreaNode.specialty,
        subarea: activeSubareaNode.name,
        lessonTopic: cleanName,
        requireLessonTopic: true,
      });
      if (err) {
        setNewBoxError(err);
        return;
      }
      const alreadyExists = activeSubareaNode.lessonTopics.some(
        (t) => t.key === normalizeTopicKey(cleanName),
      );
      if (alreadyExists) {
        setNewBoxError('Esse tema de aula já existe dentro desta subárea.');
        return;
      }
      unhideKeysForTarget(activeAreaNode.specialty, activeSubareaNode.name, cleanName);
      onCreateTopicBox({
        specialty: activeAreaNode.specialty,
        subarea: activeSubareaNode.name,
        lessonTopic: cleanName,
      });
    }

    setNewBoxName('');
    setNewBoxError(null);
    setCreatingType(null);
  };

  const handleRate = (rating: SM2Rating) => {
    if (!currentCard) return;
    onRateFlashcard(currentCard, rating);
    setRevealed(false);
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateFlashcardInput({ front, back, subarea, topic });
    if (error) {
      setFormError(error);
      return;
    }
    unhideKeysForTarget(specialty, subarea.trim(), topic.trim());
    onCreateFlashcard({
      front: front.trim(),
      back: back.trim(),
      specialty,
      subarea: subarea.trim(),
      topic: topic.trim(),
    });
    setFront('');
    setBack('');
    setFormError(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Revisão Espaçada (SM-2)
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 tabular-nums">
            {totalDueAll === 1
              ? '1 flashcard pendente hoje'
              : `${totalDueAll} flashcards pendentes hoje`}{' '}
            · {flashcards.length} no total · Organizados por grande área, subárea e tema da aula
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Modo de navegação dos flashcards"
            className="inline-flex items-center p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={browseMode === 'caixas'}
              onClick={() => {
                setBrowseMode('caixas');
                setRevealed(false);
              }}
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
              aria-selected={browseMode === 'todos'}
              onClick={() => {
                setBrowseMode('todos');
                setRevealed(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                browseMode === 'todos'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>Todos os Flashcards</span>
            </button>
          </div>

          {onImportFlashcardsBatch && (
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
              <span>Importar em Lote</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setFormError(null);
              } else {
                openCreateForm();
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Fechar formulário' : 'Novo Flashcard'}</span>
          </button>
        </div>
      </div>

      {/* Create Flashcard Form (Prefilled from active 3-level box context) */}
      {showForm && (
        <form
          onSubmit={handleSubmitNew}
          noValidate
          className="bg-white dark:bg-[#121216] border border-blue-200 dark:border-red-500/35 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                Criar Flashcard de Alta Frequência
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                Escolha a grande área, subárea e tema da aula para guardar na caixa correta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setFormError(null);
              }}
              aria-label="Fechar criação de flashcard"
              className="p-1.5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="fc-spec" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Grande Área
              </label>
              <select
                id="fc-spec"
                value={specialty}
                onChange={(e) => {
                  const nextSpec = e.target.value as SpecialtyId;
                  setSpecialty(nextSpec);
                  setSubarea('');
                  setTopic('');
                }}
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
              <label htmlFor="fc-subarea" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Subárea
              </label>
              <input
                id="fc-subarea"
                type="text"
                list="fc-subarea-suggestions"
                placeholder="Ex.: Cardiologia, Pneumologia..."
                value={subarea}
                onChange={(e) => setSubarea(e.target.value)}
                maxLength={FIELD_LIMITS.flashcardSubareaMax}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
              <datalist id="fc-subarea-suggestions">
                {formSubareaOptions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="fc-topic" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Tema da Aula
              </label>
              <input
                id="fc-topic"
                type="text"
                list="fc-lesson-suggestions"
                placeholder="Ex.: Insuficiência Cardíaca"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={FIELD_LIMITS.flashcardTopicMax}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
              <datalist id="fc-lesson-suggestions">
                {formLessonOptions.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label htmlFor="fc-front" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Frente (Pergunta ou Gatilho Clínico)
            </label>
            <textarea
              id="fc-front"
              rows={2}
              placeholder="Ex.: Quais os critérios de Light para definir exsudato pleural?"
              value={front}
              onChange={(e) => setFront(e.target.value)}
              maxLength={FIELD_LIMITS.flashcardFrontMax}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="fc-back" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Verso (Resposta Objetiva)
            </label>
            <textarea
              id="fc-back"
              rows={3}
              placeholder="Digite a resposta concisa para memorização ativa..."
              value={back}
              onChange={(e) => setBack(e.target.value)}
              maxLength={FIELD_LIMITS.flashcardBackMax}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
            >
              Salvar Flashcard
            </button>
          </div>
        </form>
      )}

      {/* =====================================================================
          BREADCRUMB NAVIGATION BAR (Explorar por Áreas Mode)
      ===================================================================== */}
      {browseMode === 'caixas' && (
        <nav
          aria-label="Navegação hierárquica dos flashcards"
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
                <li className="text-slate-900 dark:text-zinc-50 font-semibold">Todos os flashcards da subárea</li>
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
        <section aria-label="Grandes Áreas dos Flashcards" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                1. Escolha uma Grande Área
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                Clique em uma das 5 grandes áreas para abrir suas subáreas e temas de aula.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {hiddenAreaKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleRestoreHiddenAreas}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-red-300 bg-blue-50 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/30 rounded-lg hover:bg-blue-100 dark:hover:bg-red-600/20 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar áreas apagadas ({hiddenAreaKeys.length})</span>
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                {flashcards.length} {flashcards.length === 1 ? 'flashcard' : 'flashcards'}
              </span>
            </div>
          </div>

          {hierarchy.length === 0 ? (
            <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                Todas as áreas padrão foram removidas dos Flashcards
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
                Você pode restaurar as grandes áreas padrão a qualquer momento ou criar um novo flashcard.
              </p>
              <button
                type="button"
                onClick={handleRestoreHiddenAreas}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar áreas padrão</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {hierarchy.map((area) => {
                const previewSubareas = area.subareas
                  .slice(0, 3)
                  .map((s) => s.name)
                  .join(', ');
                const extraCount = Math.max(0, area.subareas.length - 3);

                return (
                  <div
                    key={area.specialty}
                    className="group relative bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl hover:border-blue-500 dark:hover:border-red-500/60 hover:bg-blue-50/60 dark:hover:bg-[#171214] transition-colors flex flex-col overflow-hidden"
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 top-0 h-[2px] opacity-80 group-hover:opacity-100 transition-opacity"
                      style={{ backgroundColor: area.accentColor }}
                    />

                    <button
                      type="button"
                      onClick={() => goToArea(area.specialty)}
                      className="flex-1 text-left p-5 flex flex-col justify-between gap-5 cursor-pointer"
                    >
                      <div className="space-y-2.5 pr-8">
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
                          {previewSubareas || 'Nenhuma subárea ativa'}
                          {extraCount > 0 ? ` +${extraCount}` : ''}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200 font-medium">
                          {area.totalCards} {area.totalCards === 1 ? 'card' : 'cards'}
                        </span>
                        {area.dueCards > 0 ? (
                          <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-red-400">
                            {area.dueCards} para hoje
                          </span>
                        ) : area.totalCards > 0 ? (
                          <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            Em dia
                          </span>
                        ) : (
                          <span className="text-blue-600 dark:text-red-400 font-medium group-hover:text-blue-700 dark:group-hover:text-red-300">
                            Abrir subáreas
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteAreaDialog(area.specialty, area.label);
                      }}
                      aria-label={`Apagar área ${area.label}`}
                      title={`Apagar área ${area.label}`}
                      className="absolute top-3.5 right-3.5 p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* =====================================================================
          LEVEL 2: CAIXAS DE SUBÁREAS (Dentro da Grande Área Selecionada)
      ===================================================================== */}
      {browseMode === 'caixas' && activeAreaNode && !activeSubareaNode && (
        <section
          aria-label={`Subáreas de flashcards em ${activeAreaNode.label}`}
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-50">
                Subáreas de {activeAreaNode.label}
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                {activeAreaNode.totalSubareas} subáreas · {activeAreaNode.totalLessonTopics} temas de aula ·{' '}
                {activeAreaNode.totalCards}{' '}
                {activeAreaNode.totalCards === 1 ? 'flashcard' : 'flashcards'}
                {activeAreaNode.dueCards > 0 ? ` · ${activeAreaNode.dueCards} para hoje` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hiddenAreaKeys.some((k) => k.startsWith(`sub::${activeAreaNode.specialty}::`)) && (
                <button
                  type="button"
                  onClick={() =>
                    updateHiddenAreaKeys((prev) =>
                      prev.filter((k) => !k.startsWith(`sub::${activeAreaNode.specialty}::`)),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 dark:text-red-300 bg-blue-50 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/30 rounded-lg hover:bg-blue-100 dark:hover:bg-red-600/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar subáreas</span>
                </button>
              )}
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
                onClick={() => openCreateForm({ specialty: activeAreaNode.specialty })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar flashcard</span>
              </button>
            </div>
          </div>

          {creatingType === 'subarea' && (
            <form
              onSubmit={handleCreateBoxSubmit}
              noValidate
              className="bg-white dark:bg-[#121216] border border-blue-200 dark:border-red-500/40 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="fc-new-subarea-input" className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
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
                  id="fc-new-subarea-input"
                  type="text"
                  autoFocus
                  placeholder="Ex.: Geriatria, Dermatologia, Psiquiatria..."
                  value={newBoxName}
                  onChange={(e) => {
                    setNewBoxName(e.target.value);
                    if (newBoxError) setNewBoxError(null);
                  }}
                  maxLength={FIELD_LIMITS.flashcardSubareaMax}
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
                        {sub.totalCards} {sub.totalCards === 1 ? 'card' : 'cards'}
                      </span>
                    </span>
                    {sub.dueCards > 0 ? (
                      <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-red-400">
                        {sub.dueCards} hoje
                      </span>
                    ) : sub.totalCards > 0 ? (
                      <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        Em dia
                      </span>
                    ) : (
                      <span className="text-blue-600 dark:text-red-400 font-medium">Ver aulas</span>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openDeleteSubareaDialog(activeAreaNode.specialty, sub.name, sub.isCustom);
                  }}
                  aria-label={`Apagar subárea ${sub.name}`}
                  title={`Apagar subárea ${sub.name}`}
                  className="absolute top-3.5 right-3.5 p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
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
            aria-label={`Temas de aula de flashcards em ${activeSubareaNode.name}`}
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
                  {activeSubareaNode.totalCards}{' '}
                  {activeSubareaNode.totalCards === 1 ? 'flashcard' : 'flashcards'}
                  {activeSubareaNode.dueCards > 0
                    ? ` · ${activeSubareaNode.dueCards} para hoje`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {hiddenAreaKeys.some((k) =>
                  k.startsWith(
                    `les::${activeAreaNode.specialty}::${normalizeTopicKey(activeSubareaNode.name)}::`,
                  ),
                ) && (
                  <button
                    type="button"
                    onClick={() =>
                      updateHiddenAreaKeys((prev) =>
                        prev.filter(
                          (k) =>
                            !k.startsWith(
                              `les::${activeAreaNode.specialty}::${normalizeTopicKey(activeSubareaNode.name)}::`,
                            ),
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 dark:text-red-300 bg-blue-50 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/30 rounded-lg hover:bg-blue-100 dark:hover:bg-red-600/20 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar temas</span>
                  </button>
                )}
                {activeSubareaNode.totalCards > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewingAllInSubarea(true);
                      setRevealed(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                    <span>Revisar todos ({activeSubareaNode.totalCards})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openDeleteSubareaDialog(
                      activeAreaNode.specialty,
                      activeSubareaNode.name,
                      activeSubareaNode.isCustom,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Apagar subárea</span>
                </button>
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
                    openCreateForm({
                      specialty: activeAreaNode.specialty,
                      subarea: activeSubareaNode.name,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar flashcard</span>
                </button>
              </div>
            </div>

            {creatingType === 'lesson' && (
              <form
                onSubmit={handleCreateBoxSubmit}
                noValidate
                className="bg-white dark:bg-[#121216] border border-blue-200 dark:border-red-500/40 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fc-new-lesson-input" className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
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
                    id="fc-new-lesson-input"
                    type="text"
                    autoFocus
                    placeholder="Ex.: Hipertensão Pulmonar, Pericardites, Síncope..."
                    value={newBoxName}
                    onChange={(e) => {
                      setNewBoxName(e.target.value);
                      if (newBoxError) setNewBoxError(null);
                    }}
                    maxLength={FIELD_LIMITS.flashcardTopicMax}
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

            {activeSubareaNode.lessonTopics.length === 0 ? (
              <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                  Nenhum tema de aula criado em {activeSubareaNode.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Crie caixas para cada aula que você vai estudar nesta subárea e organize seus flashcards por tema.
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
                {activeSubareaNode.lessonTopics.map((lesson) => (
                  <div
                    key={lesson.key}
                    className="group relative bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl hover:border-blue-500 dark:hover:border-red-500/60 hover:bg-blue-50/60 dark:hover:bg-[#171214] transition-colors flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => goToLessonTopic(lesson.key)}
                      className="flex-1 text-left p-5 flex flex-col justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3 pr-6">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FolderOpen className="w-4 h-4 text-blue-600 dark:text-red-400 shrink-0 mt-0.5" />
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50 group-hover:text-blue-700 dark:group-hover:text-red-300 transition-colors leading-snug">
                            {lesson.name}
                          </h3>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-500 dark:text-zinc-500 group-hover:text-blue-600 dark:group-hover:text-red-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
                      </div>

                      <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200 font-medium">
                          {lesson.totalCards} {lesson.totalCards === 1 ? 'card' : 'cards'}
                        </span>
                        {lesson.dueCards > 0 ? (
                          <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-red-400">
                            {lesson.dueCards} para hoje
                          </span>
                        ) : lesson.totalCards > 0 ? (
                          <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            Em dia
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-zinc-400 group-hover:text-blue-600 dark:group-hover:text-red-400 transition-colors">
                            Abrir caixa
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteLessonDialog(
                          activeAreaNode.specialty,
                          activeSubareaNode.name,
                          lesson.name,
                          lesson.isCustom,
                        );
                      }}
                      aria-label={`Apagar tema ${lesson.name}`}
                      title={`Apagar tema ${lesson.name}`}
                      className="absolute top-3.5 right-3.5 p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

      {/* =====================================================================
          LEVEL 4 (FLASHCARDS DO TEMA) OR FLAT "TODOS OS FLASHCARDS" STAGE
      ===================================================================== */}
      {isInReviewStage && (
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
                  {activeLessonNode
                    ? activeLessonNode.name
                    : `Todos os flashcards de ${activeSubareaNode.name}`}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    activeLessonNode
                      ? openDeleteLessonDialog(
                          activeAreaNode.specialty,
                          activeSubareaNode.name,
                          activeLessonNode.name,
                          activeLessonNode.isCustom,
                        )
                      : openDeleteSubareaDialog(
                          activeAreaNode.specialty,
                          activeSubareaNode.name,
                          activeSubareaNode.isCustom,
                        )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{activeLessonNode ? 'Apagar tema' : 'Apagar subárea'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openCreateForm({
                      specialty: activeAreaNode.specialty,
                      subarea: activeSubareaNode.name,
                      topic: activeLessonNode?.name ?? '',
                    })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {activeLessonNode ? 'Novo Flashcard neste tema' : 'Novo Flashcard nesta subárea'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Specialty Filter when in Flat "Todos os Flashcards" mode */}
          {browseMode === 'todos' && (
            <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                {dueQueue.length} pendentes hoje · {scopedCards.length} no baralho filtrado
              </div>
              <select
                aria-label="Filtrar flashcards por especialidade"
                value={specialtyFilter}
                onChange={(e) => {
                  setSpecialtyFilter(e.target.value as SpecialtyId | 'todas');
                  setRevealed(false);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              >
                <option value="todas">Todas as Áreas</option>
                {SPECIALTIES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Active Recall Stage */}
          <section className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8">
            {currentCard ? (
              <div className="max-w-2xl mx-auto space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
                  <span>
                    {SPECIALTY_MAP[currentCard.specialty].label} ·{' '}
                    {resolveFlashcardSubarea(currentCard)} ·{' '}
                    <span className="text-slate-800 dark:text-zinc-200">{resolveFlashcardLessonTopic(currentCard)}</span>
                  </span>
                  <span className="font-mono tabular-nums text-blue-600 dark:text-red-400">
                    Restam {dueQueue.length} hoje
                  </span>
                </div>

                <div className="py-6 border-y border-slate-200 dark:border-zinc-800/80 space-y-5">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-zinc-500 mb-1.5">Pergunta</div>
                    <p className="text-lg font-medium text-slate-900 dark:text-zinc-50 leading-relaxed whitespace-pre-line">
                      {currentCard.front}
                    </p>
                  </div>

                  {revealed && (
                    <div className="pt-5 border-t border-slate-200 dark:border-zinc-800/80">
                      <div className="text-xs font-medium text-blue-600 dark:text-red-400 mb-1.5">Resposta</div>
                      <p className="text-sm sm:text-base text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-line">
                        {currentCard.back}
                      </p>
                    </div>
                  )}
                </div>

                {!revealed ? (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setRevealed(true)}
                      className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Mostrar Resposta</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-center text-xs text-slate-600 dark:text-zinc-400">
                      Avalie sua facilidade de recordação para agendar a próxima revisão:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {RATINGS.map((r) => {
                        const preview = calculateNextSM2Review(currentCard, r.value, today);
                        return (
                          <button
                            key={r.value}
                            type="button"
                            onClick={() => handleRate(r.value)}
                            className={`p-3 rounded-lg border bg-slate-50 dark:bg-[#18181D] text-center transition-colors cursor-pointer ${r.toneClass}`}
                          >
                            <div className="text-sm font-semibold">{r.label}</div>
                            <div className="text-xs font-mono tabular-nums opacity-80 mt-0.5">
                              {formatIntervalLabel(preview.intervalDays)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : scopedCards.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <Layers className="w-8 h-8 text-slate-500 dark:text-zinc-600 mx-auto" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Nenhum flashcard cadastrado nesta caixa ainda
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                  Crie flashcards de alta frequência para este tema de aula e revise no ritmo ideal do algoritmo SM-2.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      openCreateForm({
                        specialty: activeAreaNode?.specialty,
                        subarea: activeSubareaNode?.name,
                        topic: activeLessonNode?.name,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Criar primeiro flashcard</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-700 dark:text-emerald-400 mx-auto" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Todas as revisões de hoje concluídas
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
                  Os flashcards desta caixa já estão agendados pelo algoritmo SM-2. Crie novos cartões ou explore outros temas de aula.
                </p>
              </div>
            )}
          </section>

          {/* Deck List */}
          {scopedCards.length > 0 && (
            <section className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                  {activeLessonNode
                    ? `Baralho do tema (${scopedCards.length})`
                    : viewingAllInSubarea && activeSubareaNode
                      ? `Baralho de ${activeSubareaNode.name} (${scopedCards.length})`
                      : `Baralho Completo (${scopedCards.length})`}
                </h3>
                <span className="text-xs text-slate-500 dark:text-zinc-500">Próxima revisão agendada</span>
              </div>

              <ul className="divide-y divide-slate-200/80 dark:divide-zinc-800/70">
                {scopedCards.map((card) => {
                  const due = isCardDue(card, today);
                  return (
                    <li
                      key={card.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-100 dark:hover:bg-zinc-900/60"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-zinc-500 truncate">
                          {SPECIALTY_MAP[card.specialty].shortLabel} ·{' '}
                          {resolveFlashcardSubarea(card)} · {resolveFlashcardLessonTopic(card)}
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-zinc-100 truncate mt-0.5">
                          {card.front}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            due ? 'text-blue-600 dark:text-red-400 font-medium' : 'text-slate-500 dark:text-zinc-500'
                          }`}
                        >
                          {due ? 'Para hoje' : card.nextReviewDate}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteFlashcard(card.id)}
                          aria-label={`Excluir flashcard ${resolveFlashcardLessonTopic(card)}`}
                          className="p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {onImportFlashcardsBatch && (
        <FlashcardImportModal
          isOpen={importModalOpen}
          defaultSpecialty={
            activeAreaNode?.specialty ??
            (specialtyFilter !== 'todas' ? specialtyFilter : 'clinica_medica')
          }
          defaultSubarea={activeSubareaNode?.name ?? ''}
          defaultTopic={activeLessonNode?.name ?? ''}
          existingFlashcards={flashcards}
          customTopics={customTopics}
          onClose={() => setImportModalOpen(false)}
          onImportBatch={(drafts) => {
            for (const d of drafts) {
              unhideKeysForTarget(d.specialty, d.subarea, d.topic);
            }
            onImportFlashcardsBatch(drafts);
          }}
        />
      )}

      {pendingDelete &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fc-delete-area-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingDelete(null);
            }}
          >
            <div className="w-full max-w-md bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-4 shadow-lg dark:shadow-none">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="fc-delete-area-title"
                    className="text-base font-semibold text-slate-900 dark:text-zinc-50"
                  >
                    {pendingDelete.kind === 'area'
                      ? `Apagar área "${pendingDelete.title}"?`
                      : pendingDelete.kind === 'subarea'
                        ? `Apagar subárea "${pendingDelete.title}"?`
                        : `Apagar tema "${pendingDelete.title}"?`}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                    {pendingDelete.cardIds.length > 0
                      ? `Isso apagará permanentemente ${pendingDelete.cardIds.length} ${
                          pendingDelete.cardIds.length === 1 ? 'flashcard' : 'flashcards'
                        } dentro de "${pendingDelete.title}" e removerá esta ${
                          pendingDelete.kind === 'area'
                            ? 'área'
                            : pendingDelete.kind === 'subarea'
                              ? 'subárea'
                              : 'caixa de tema'
                        } dos seus Flashcards.`
                      : `Esta ${
                          pendingDelete.kind === 'area'
                            ? 'área'
                            : pendingDelete.kind === 'subarea'
                              ? 'subárea'
                              : 'caixa de tema'
                        } será removida dos seus Flashcards.`}
                    {!pendingDelete.isCustom &&
                      ' Áreas padrão podem ser restauradas depois pelo botão Restaurar.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingDelete(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteArea}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  Apagar agora
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
