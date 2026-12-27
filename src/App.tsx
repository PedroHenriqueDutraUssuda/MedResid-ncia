import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  FilePlus2,
  FileText,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Timer,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  ClinicalNote,
  CustomTopicBox,
  Flashcard,
  MedicalQuestion,
  QuestionAttempt,
  QuestionPrefillContext,
  SM2Rating,
  SimuladoResult,
  SpecialtyId,
  StudyActivityEntry,
  StudyTask,
  UserStudyProfile,
} from './types/study';
import {
  buildErrorNotebookSummary,
  calculateNextSM2Review,
  getLocalDateString,
  type QuestionDraftInput,
} from './utils/studyEngine';
import { auth, signInWithGooglePopup, signOutUser } from './lib/firebase';
import {
  deleteFlashcardFromFirestore,
  deleteNoteFromFirestore,
  deleteQuestionFromFirestore,
  deleteStudyTaskFromFirestore,
  deleteTopicBoxFromFirestore,
  fetchUserWorkspaceFromFirestore,
  loadLocalWorkspace,
  saveAttemptToFirestore,
  saveFlashcardToFirestore,
  saveLocalWorkspace,
  saveNoteToFirestore,
  saveQuestionToFirestore,
  saveSimuladoToFirestore,
  saveStudyTaskToFirestore,
  saveTopicBoxToFirestore,
  updateUserProfileDoc,
  type LocalWorkspaceState,
} from './lib/studyStorage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardView } from './components/DashboardView';
import { PerformanceOverviewView } from './components/PerformanceOverviewView';
import { QuestionBankView } from './components/QuestionBankView';
import { ErrorNotebookView } from './components/ErrorNotebookView';
import { QuestionEditorModal } from './components/QuestionEditorModal';
import { SimuladosView } from './components/SimuladosView';
import { FlashcardsView } from './components/FlashcardsView';
import { NotesView } from './components/NotesView';
import { PlannerView } from './components/PlannerView';
import { AuthModal } from './components/AuthModal';
import { AccessGateScreen } from './components/AccessGateScreen';
import {
  clearAccessGateUnlock,
  isAccessGateUnlocked,
  persistAccessGateUnlock,
} from './utils/accessGate';

const BRAND_NAME = 'PH. Residência';
const BRAND_LOGO_URL = `${import.meta.env.BASE_URL}assets/aistudio/1797900501251_84d73398.png`;

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'painel', label: 'Painel', icon: LayoutDashboard },
  { id: 'aproveitamento', label: 'Aproveitamento Geral', icon: BarChart3 },
  { id: 'questoes', label: 'Banco de Questões', icon: BookOpen },
  { id: 'erros', label: 'Caderno de Erros', icon: AlertCircle },
  { id: 'simulados', label: 'Simulados', icon: Timer },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'caderno', label: 'Caderno Clínico', icon: FileText },
  { id: 'cronograma', label: 'Cronograma 2027', icon: Calendar },
];

const TAB_TITLES: Record<ActiveTab, string> = {
  painel: 'Painel Geral',
  aproveitamento: 'Aproveitamento Geral',
  questoes: 'Banco de Questões',
  erros: 'Caderno de Erros',
  simulados: 'Simulados Cronometrados',
  flashcards: 'Revisão Espaçada',
  caderno: 'Caderno Clínico',
  cronograma: 'Cronograma 2027',
};

function MedResidenciaShell({ onLockSite }: { onLockSite: () => void }) {
  const [workspace, setWorkspace] = useState<LocalWorkspaceState>(() => loadLocalWorkspace());
  const [activeTab, setActiveTab] = useState<ActiveTab>('painel');
  const [bankSpecialtyFilter, setBankSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');
  const [errorSpecialtyFilter, setErrorSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Question modal state
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [questionModalMode, setQuestionModalMode] = useState<'single' | 'import'>('single');
  const [editingQuestion, setEditingQuestion] = useState<MedicalQuestion | null>(null);
  const [questionPrefill, setQuestionPrefill] = useState<QuestionPrefillContext | null>(null);

  // Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [accountDisplayName, setAccountDisplayName] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [syncError, setSyncError] = useState<Error | null>(null);

  if (syncError) {
    throw syncError;
  }

  // Persist locally whenever workspace changes
  useEffect(() => {
    saveLocalWorkspace(workspace);
  }, [workspace]);

  // Listen to Firebase Auth state & load user's cloud records
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAccountDisplayName(firebaseUser?.displayName ?? null);
      setAuthLoading(false);
      if (firebaseUser) {
        try {
          const remote = await fetchUserWorkspaceFromFirestore(
            firebaseUser.uid,
            workspace.profile,
          );
          setWorkspace((prev) => ({
            profile: remote.profile ?? prev.profile,
            questions: remote.questions && remote.questions.length > 0 ? remote.questions : prev.questions,
            customTopics:
              remote.customTopics && remote.customTopics.length > 0
                ? remote.customTopics
                : prev.customTopics,
            attempts: remote.attempts && Object.keys(remote.attempts).length > 0 ? remote.attempts : prev.attempts,
            questionActivityDates: prev.questionActivityDates,
            activityLog: prev.activityLog,
            flashcards: remote.flashcards ?? prev.flashcards,
            simulados: remote.simulados && remote.simulados.length > 0 ? remote.simulados : prev.simulados,
            notes: remote.notes ?? prev.notes,
            tasks: remote.tasks ?? prev.tasks,
          }));
        } catch (err) {
          setSyncError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenAuthModal = (mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
    setMobileMenuOpen(false);
  };

  const handleGoogleAuth = async () => {
    await signInWithGooglePopup();
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  // =========================================================================
  // MUTATION HANDLERS (Optimistic Local + Firestore Sync)
  // =========================================================================
  const handleUpdateProfile = (next: UserStudyProfile) => {
    setWorkspace((prev) => ({ ...prev, profile: next }));
    if (user) {
      void updateUserProfileDoc(user.uid, next).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleOpenNewQuestion = (
    mode: 'single' | 'import' = 'single',
    prefill?: QuestionPrefillContext,
  ) => {
    setEditingQuestion(null);
    setQuestionPrefill(prefill ?? null);
    setQuestionModalMode(mode);
    setQuestionModalOpen(true);
  };

  const handleEditQuestion = (question: MedicalQuestion) => {
    setEditingQuestion(question);
    setQuestionPrefill(null);
    setQuestionModalMode('single');
    setQuestionModalOpen(true);
  };

  const handleSaveSingleQuestion = (draft: QuestionDraftInput, existingId?: string) => {
    const isNew = !existingId;
    const id = existingId ?? `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const question: MedicalQuestion = {
      id,
      institution: draft.institution,
      year: draft.year,
      specialty: draft.specialty,
      subarea: draft.subarea,
      subtopic: draft.subtopic,
      difficulty: draft.difficulty,
      vignette: draft.vignette,
      options: draft.options,
      optionComments: draft.optionComments,
      correctIndex: draft.correctIndex,
      keyTakeaway: draft.keyTakeaway,
    };

    setWorkspace((prev) => ({
      ...prev,
      questions: isNew
        ? [question, ...prev.questions]
        : prev.questions.map((q) => (q.id === id ? question : q)),
    }));

    if (user) {
      void saveQuestionToFirestore(user.uid, question, isNew).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleImportQuestionsBatch = (drafts: QuestionDraftInput[]) => {
    const baseTs = Date.now();
    const newQuestions: MedicalQuestion[] = drafts.map((draft, idx) => ({
      id: `q-${baseTs}-${idx}`,
      institution: draft.institution,
      year: draft.year,
      specialty: draft.specialty,
      subarea: draft.subarea,
      subtopic: draft.subtopic,
      difficulty: draft.difficulty,
      vignette: draft.vignette,
      options: draft.options,
      optionComments: draft.optionComments,
      correctIndex: draft.correctIndex,
      keyTakeaway: draft.keyTakeaway,
    }));

    setWorkspace((prev) => ({
      ...prev,
      questions: [...newQuestions, ...prev.questions],
    }));

    if (user) {
      for (const q of newQuestions) {
        void saveQuestionToFirestore(user.uid, q, true).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    }
  };

  const handleDeleteQuestion = (questionId: string) => {
    setWorkspace((prev) => {
      const nextAttempts = { ...prev.attempts };
      delete nextAttempts[questionId];
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== questionId),
        attempts: nextAttempts,
      };
    });
    if (user) {
      void deleteQuestionFromFirestore(user.uid, questionId).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleCreateTopicBox = (input: {
    specialty: SpecialtyId;
    subarea: string;
    lessonTopic: string;
  }) => {
    const box: CustomTopicBox = {
      id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      specialty: input.specialty,
      subarea: input.subarea.trim(),
      lessonTopic: input.lessonTopic.trim(),
    };
    setWorkspace((prev) => ({
      ...prev,
      customTopics: [...prev.customTopics, box],
    }));
    if (user) {
      void saveTopicBoxToFirestore(user.uid, box).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleDeleteTopicBox = (boxId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      customTopics: prev.customTopics.filter((b) => b.id !== boxId),
    }));
    if (user) {
      void deleteTopicBoxFromFirestore(user.uid, boxId).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleAnswerQuestion = (question: MedicalQuestion, selectedIndex: number) => {
    const existing = workspace.attempts[question.id];
    const isNew = !existing;
    const isCorrect = selectedIndex === question.correctIndex;
    const today = getLocalDateString();
    const nextAttempt: QuestionAttempt = {
      questionId: question.id,
      specialty: question.specialty,
      selectedIndex,
      isCorrect,
      flagged: existing?.flagged ?? false,
      attemptsCount: (existing?.attemptsCount ?? 0) + 1,
      wrongCount: (existing?.wrongCount ?? 0) + (isCorrect ? 0 : 1),
      answeredDate: today,
    };

    const activityEntry: StudyActivityEntry = {
      id: `ev-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: today,
      type: 'question',
      specialty: question.specialty,
      isCorrect,
      refId: question.id,
    };

    setWorkspace((prev) => ({
      ...prev,
      attempts: { ...prev.attempts, [question.id]: nextAttempt },
      questionActivityDates: prev.questionActivityDates.includes(today)
        ? prev.questionActivityDates
        : [...prev.questionActivityDates, today],
      activityLog: [...prev.activityLog, activityEntry],
    }));

    if (user) {
      void saveAttemptToFirestore(user.uid, nextAttempt, isNew).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleToggleFlag = (question: MedicalQuestion) => {
    const existing = workspace.attempts[question.id];
    const isNew = !existing;
    const nextAttempt: QuestionAttempt = existing
      ? { ...existing, flagged: !existing.flagged }
      : {
          questionId: question.id,
          specialty: question.specialty,
          selectedIndex: -1,
          isCorrect: false,
          flagged: true,
          attemptsCount: 0,
          wrongCount: 0,
          answeredDate: getLocalDateString(),
        };

    setWorkspace((prev) => ({
      ...prev,
      attempts: { ...prev.attempts, [question.id]: nextAttempt },
    }));

    if (user && existing) {
      void saveAttemptToFirestore(user.uid, nextAttempt, isNew).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleCompleteSimulado = (
    result: SimuladoResult,
    answers: Record<string, number>,
    examQuestions: MedicalQuestion[],
  ) => {
    const today = getLocalDateString();
    const baseTs = Date.now();
    const syncedAttempts: { attempt: QuestionAttempt; isNew: boolean }[] = [];

    setWorkspace((prev) => {
      const updatedAttempts = { ...prev.attempts };
      const newEvents: StudyActivityEntry[] = [];
      let answeredAny = false;

      examQuestions.forEach((q, idx) => {
        const chosen = answers[q.id];
        if (chosen !== undefined) {
          answeredAny = true;
          const ex = updatedAttempts[q.id];
          const isCorrect = chosen === q.correctIndex;
          const nextAttempt: QuestionAttempt = {
            questionId: q.id,
            specialty: q.specialty,
            selectedIndex: chosen,
            isCorrect,
            flagged: ex?.flagged ?? false,
            attemptsCount: (ex?.attemptsCount ?? 0) + 1,
            wrongCount: (ex?.wrongCount ?? 0) + (isCorrect ? 0 : 1),
            answeredDate: today,
          };
          updatedAttempts[q.id] = nextAttempt;
          syncedAttempts.push({ attempt: nextAttempt, isNew: !ex });
          newEvents.push({
            id: `ev-simq-${baseTs}-${idx}`,
            date: today,
            type: 'question',
            specialty: q.specialty,
            isCorrect,
            refId: q.id,
          });
        }
      });

      newEvents.push({
        id: `ev-sim-${result.id}`,
        date: today,
        type: 'simulado',
        scorePercent: result.accuracyPercent,
        refId: result.id,
      });

      return {
        ...prev,
        attempts: updatedAttempts,
        simulados: [result, ...prev.simulados],
        questionActivityDates:
          answeredAny && !prev.questionActivityDates.includes(today)
            ? [...prev.questionActivityDates, today]
            : prev.questionActivityDates,
        activityLog: [...prev.activityLog, ...newEvents],
      };
    });

    if (user) {
      void saveSimuladoToFirestore(user.uid, result).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
      for (const item of syncedAttempts) {
        void saveAttemptToFirestore(user.uid, item.attempt, item.isNew).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    }
  };

  const handleRateFlashcard = (card: Flashcard, rating: SM2Rating) => {
    const today = getLocalDateString();
    const sm2 = calculateNextSM2Review(card, rating, today);
    const updated: Flashcard = {
      ...card,
      easeFactor: sm2.easeFactor,
      intervalDays: sm2.intervalDays,
      repetitions: sm2.repetitions,
      nextReviewDate: sm2.nextReviewDate,
    };

    const reviewEvent: StudyActivityEntry = {
      id: `ev-fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: today,
      type: 'flashcard',
      specialty: card.specialty,
      refId: card.id,
    };

    setWorkspace((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((c) => (c.id === card.id ? updated : c)),
      activityLog: [...prev.activityLog, reviewEvent],
    }));

    if (user) {
      void saveFlashcardToFirestore(user.uid, updated, !card.isCustom && card.repetitions === 0).catch(
        (err) => setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleCreateFlashcard = (input: {
    front: string;
    back: string;
    specialty: SpecialtyId;
    subarea: string;
    topic: string;
  }) => {
    const newCard: Flashcard = {
      id: `fc-${Date.now()}`,
      front: input.front,
      back: input.back,
      specialty: input.specialty,
      subarea: input.subarea,
      topic: input.topic,
      isCustom: true,
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: getLocalDateString(),
    };
    setWorkspace((prev) => ({ ...prev, flashcards: [newCard, ...prev.flashcards] }));
    if (user) {
      void saveFlashcardToFirestore(user.uid, newCard, true).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleDeleteFlashcard = (cardId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      flashcards: prev.flashcards.filter((c) => c.id !== cardId),
    }));
    if (user) {
      void deleteFlashcardFromFirestore(user.uid, cardId).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleCreateNote = (input: Omit<ClinicalNote, 'id' | 'updatedDate'>) => {
    const newNote: ClinicalNote = {
      ...input,
      id: `note-${Date.now()}`,
      updatedDate: getLocalDateString(),
    };
    setWorkspace((prev) => ({ ...prev, notes: [newNote, ...prev.notes] }));
    if (user) {
      void saveNoteToFirestore(user.uid, newNote, true).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleDeleteNote = (noteId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
    if (user) {
      void deleteNoteFromFirestore(user.uid, noteId).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleCreateTask = (input: Omit<StudyTask, 'id' | 'completed'>) => {
    const newTask: StudyTask = {
      ...input,
      id: `task-${Date.now()}`,
      completed: false,
    };
    setWorkspace((prev) => ({ ...prev, tasks: [...prev.tasks, newTask] }));
    if (user) {
      void saveStudyTaskToFirestore(user.uid, newTask, true).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleToggleTask = (taskId: string) => {
    let toggled: StudyTask | null = null;
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id === taskId) {
          toggled = { ...t, completed: !t.completed };
          return toggled;
        }
        return t;
      }),
    }));
    if (user && toggled) {
      void saveStudyTaskToFirestore(user.uid, toggled, false).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleDeleteTask = (taskId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
    if (user) {
      void deleteStudyTaskFromFirestore(user.uid, taskId).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const pendingErrorsCount = buildErrorNotebookSummary(
    workspace.questions,
    workspace.attempts,
  ).totalPending;

  const handleNavigate = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const handleFilterSpecialtyInBank = (specialty: SpecialtyId) => {
    setBankSpecialtyFilter(specialty);
    setActiveTab('questoes');
  };

  const handleOpenErrorNotebook = (specialty: SpecialtyId | 'todas' = 'todas') => {
    setErrorSpecialtyFilter(specialty);
    setActiveTab('erros');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0E0E11] border-r border-zinc-800/90 z-30">
        <div className="h-16 px-4 flex items-center border-b border-zinc-800/90">
          <button
            type="button"
            onClick={() => handleNavigate('painel')}
            className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer group"
          >
            <span className="w-11 h-11 flex items-center justify-center shrink-0">
              <img
                src={BRAND_LOGO_URL}
                alt={`Logotipo ${BRAND_NAME}`}
                className="w-full h-full object-contain drop-shadow-[0_0_8px_rgba(220,38,38,0.28)] group-hover:scale-105 transition-transform"
              />
            </span>
            <span>{BRAND_NAME}</span>
          </button>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showErrorCount = item.id === 'erros' && pendingErrorsCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-red-600/15 text-red-400 border border-red-500/25'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-red-500' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {showErrorCount && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-red-400 shrink-0">
                    {pendingErrorsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Cloud Sync Account Area */}
        <div className="p-4 border-t border-zinc-800/90 space-y-2.5">
          {authLoading ? (
            <div className="text-xs text-zinc-500">Verificando conta...</div>
          ) : user ? (
            <div className="space-y-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-100 truncate">
                  {accountDisplayName || user.displayName || 'Minha conta'}
                </div>
                <div className="text-xs text-zinc-400 truncate">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-300 bg-[#18181D] border border-zinc-700/80 rounded-lg hover:bg-zinc-800 hover:text-zinc-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair da conta</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Sincronize suas questões e simulados na nuvem entre dispositivos.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAuthModal('login')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Entrar</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAuthModal('signup')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-zinc-100 bg-[#18181D] border border-zinc-700 rounded-lg hover:border-red-500/50 hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>Cadastrar</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0E0E11] h-full flex flex-col border-r border-zinc-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-800">
              <span className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-zinc-50">
                <span className="w-10 h-10 flex items-center justify-center shrink-0">
                  <img
                    src={BRAND_LOGO_URL}
                    alt={`Logotipo ${BRAND_NAME}`}
                    className="w-full h-full object-contain drop-shadow-[0_0_8px_rgba(220,38,38,0.28)]"
                  />
                </span>
                <span>{BRAND_NAME}</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="p-2 text-zinc-400 hover:text-zinc-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Menu mobile" className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const showErrorCount = item.id === 'erros' && pendingErrorsCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-3 text-sm font-medium rounded-lg cursor-pointer ${
                      isActive
                        ? 'bg-red-600/15 text-red-400 border border-red-500/25'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-red-500' : ''}`} />
                      <span>{item.label}</span>
                    </span>
                    {showErrorCount && (
                      <span className="text-xs font-mono tabular-nums font-semibold text-red-400">
                        {pendingErrorsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-zinc-800">
              {user ? (
                <div className="space-y-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {accountDisplayName || user.displayName || 'Minha conta'}
                    </div>
                    <div className="text-xs text-zinc-400 truncate">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700 rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sair da conta</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAuthModal('login')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Entrar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAuthModal('signup')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-zinc-100 bg-[#18181D] border border-zinc-700 rounded-lg hover:border-red-500/50 hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span>Cadastrar</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="relative flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Subtle Full-Page Brand Logo Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 lg:left-64 z-[15] flex items-center justify-center overflow-hidden"
        >
          <div className="w-[420px] h-[420px] sm:w-[540px] sm:h-[540px] lg:w-[620px] lg:h-[620px] max-w-[85vw] max-h-[80vh] flex items-center justify-center rounded-full bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.05)_0%,transparent_68%)]">
            <img
              src={BRAND_LOGO_URL}
              alt=""
              className="w-[82%] h-[82%] object-contain opacity-[0.075] mix-blend-screen"
            />
          </div>
        </div>

        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-[#09090B]/92 backdrop-blur-md border-b border-zinc-800/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-zinc-100 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden w-8 h-8 flex items-center justify-center shrink-0">
              <img
                src={BRAND_LOGO_URL}
                alt={`Logotipo ${BRAND_NAME}`}
                className="w-full h-full object-contain drop-shadow-[0_0_6px_rgba(220,38,38,0.25)]"
              />
            </span>
            <span className="text-sm font-medium text-zinc-500 truncate">
              <span className="hidden sm:inline">{BRAND_NAME} / </span>
              <span className="text-zinc-100 font-semibold">{TAB_TITLES[activeTab]}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onLockSite}
              aria-label="Bloquear acesso ao site"
              title="Bloquear acesso ao site"
              className="p-2 text-zinc-400 hover:text-zinc-100 bg-[#121216] border border-zinc-800 hover:border-zinc-700 rounded-lg transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleOpenNewQuestion('single')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Adicionar Questão</span>
            </button>
          </div>
        </header>

        <main className="relative z-10 flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeTab === 'painel' && (
            <DashboardView
              profile={workspace.profile}
              questions={workspace.questions}
              attempts={workspace.attempts}
              questionActivityDates={workspace.questionActivityDates}
              activityLog={workspace.activityLog}
              flashcards={workspace.flashcards}
              simulados={workspace.simulados}
              tasks={workspace.tasks}
              onNavigate={handleNavigate}
              onFilterSpecialtyInBank={handleFilterSpecialtyInBank}
              onOpenNewQuestion={() => handleOpenNewQuestion('single')}
              onUpdateProfile={handleUpdateProfile}
            />
          )}

          {activeTab === 'aproveitamento' && (
            <PerformanceOverviewView
              activityLog={workspace.activityLog}
              attempts={workspace.attempts}
              simulados={workspace.simulados}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'questoes' && (
            <QuestionBankView
              questions={workspace.questions}
              customTopics={workspace.customTopics}
              attempts={workspace.attempts}
              initialSpecialtyFilter={bankSpecialtyFilter}
              onAnswerQuestion={handleAnswerQuestion}
              onToggleFlag={handleToggleFlag}
              onOpenNewQuestion={handleOpenNewQuestion}
              onEditQuestion={handleEditQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onCreateTopicBox={handleCreateTopicBox}
              onDeleteTopicBox={handleDeleteTopicBox}
              onOpenErrorNotebook={handleOpenErrorNotebook}
            />
          )}

          {activeTab === 'erros' && (
            <ErrorNotebookView
              questions={workspace.questions}
              attempts={workspace.attempts}
              initialSpecialty={errorSpecialtyFilter}
              onAnswerQuestion={handleAnswerQuestion}
              onToggleFlag={handleToggleFlag}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'simulados' && (
            <SimuladosView
              questions={workspace.questions}
              simulados={workspace.simulados}
              onCompleteSimulado={handleCompleteSimulado}
              onOpenNewQuestion={() => handleOpenNewQuestion('single')}
              onOpenErrorNotebook={() => handleOpenErrorNotebook('todas')}
            />
          )}

          {activeTab === 'flashcards' && (
            <FlashcardsView
              flashcards={workspace.flashcards}
              customTopics={workspace.customTopics}
              onRateFlashcard={handleRateFlashcard}
              onCreateFlashcard={handleCreateFlashcard}
              onDeleteFlashcard={handleDeleteFlashcard}
              onCreateTopicBox={handleCreateTopicBox}
              onDeleteTopicBox={handleDeleteTopicBox}
            />
          )}

          {activeTab === 'caderno' && (
            <NotesView
              notes={workspace.notes}
              onCreateNote={handleCreateNote}
              onDeleteNote={handleDeleteNote}
            />
          )}

          {activeTab === 'cronograma' && (
            <PlannerView
              tasks={workspace.tasks}
              examDate={workspace.profile.examDate}
              onCreateTask={handleCreateTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
            />
          )}
        </main>
      </div>

      {/* Global Question Creator / Importer Modal */}
      <QuestionEditorModal
        isOpen={questionModalOpen}
        initialMode={questionModalMode}
        editingQuestion={editingQuestion}
        prefill={questionPrefill}
        existingQuestions={workspace.questions}
        customTopics={workspace.customTopics}
        onClose={() => setQuestionModalOpen(false)}
        onSaveSingle={handleSaveSingleQuestion}
        onImportBatch={handleImportQuestionsBatch}
      />

      {/* Global Entrar / Cadastrar Auth Modal */}
      {authModalOpen && (
        <AuthModal
          key={authModalMode}
          isOpen={authModalOpen}
          initialMode={authModalMode}
          brandName={BRAND_NAME}
          brandLogoUrl={BRAND_LOGO_URL}
          onClose={() => setAuthModalOpen(false)}
          onGoogleAuth={handleGoogleAuth}
          onAuthSuccess={(name) => {
            if (name) {
              setAccountDisplayName(name);
            }
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  const [siteUnlocked, setSiteUnlocked] = useState<boolean>(() => isAccessGateUnlocked());

  const handleUnlockSite = () => {
    persistAccessGateUnlock();
    setSiteUnlocked(true);
  };

  const handleLockSite = () => {
    clearAccessGateUnlock();
    setSiteUnlocked(false);
  };

  return (
    <ErrorBoundary>
      {siteUnlocked ? (
        <MedResidenciaShell onLockSite={handleLockSite} />
      ) : (
        <AccessGateScreen
          brandName={BRAND_NAME}
          brandLogoUrl={BRAND_LOGO_URL}
          onUnlock={handleUnlockSite}
        />
      )}
    </ErrorBoundary>
  );
}
