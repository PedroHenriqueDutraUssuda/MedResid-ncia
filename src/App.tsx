import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  FileText,
  HardDriveDownload,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Sun,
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
  StudySession,
  StudySessionMode,
  StudyTask,
  UserStudyProfile,
} from './types/study';
import {
  SPECIALTY_MAP,
  buildErrorNotebookSummary,
  buildFlashcardDraftFromQuestion,
  buildSpacedReviewTasks,
  calculateNextSM2Review,
  deduplicateSpacedReviewTasks,
  formatDurationMMSS,
  formatStudyDurationPtBr,
  getLocalDateString,
  getUnpublishedLocalQuestions,
  mergeSharedAndLocalQuestions,
  validateStudySessionInput,
  type QuestionDraftInput,
} from './utils/studyEngine';
import {
  buildClinicalNotebookPrintHtml,
  buildErrorNotebookPrintHtml,
  printHtmlAsPdf,
  type FlashcardDraftInput,
} from './utils/importExport';
import { auth, signInWithGooglePopup, signOutUser } from './lib/firebase';
import {
  deleteFlashcardFromFirestore,
  deleteNoteFromFirestore,
  deleteQuestionFromFirestore,
  deleteSharedQuestionFromFirestore,
  deleteStudySessionFromFirestore,
  deleteStudyTaskFromFirestore,
  deleteTopicBoxFromFirestore,
  fetchUserWorkspaceFromFirestore,
  loadLocalWorkspace,
  saveAttemptToFirestore,
  saveFlashcardToFirestore,
  saveLocalWorkspace,
  saveNoteToFirestore,
  saveSharedQuestionToFirestore,
  saveSimuladoToFirestore,
  saveStudySessionToFirestore,
  saveStudyTaskToFirestore,
  saveTopicBoxToFirestore,
  subscribeToSharedQuestions,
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
import { PomodoroView, type LiveTimerSnapshot } from './components/PomodoroView';
import { FlashcardsView } from './components/FlashcardsView';
import { NotesView } from './components/NotesView';
import { PlannerView } from './components/PlannerView';
import { BackupExportModal } from './components/BackupExportModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AuthModal } from './components/AuthModal';
import { AccessGateScreen } from './components/AccessGateScreen';
import {
  clearAccessGateUnlock,
  isAccessGateUnlocked,
  persistAccessGateUnlock,
} from './utils/accessGate';
import {
  applyThemeToDocument,
  persistTheme,
  readSavedTheme,
  resolveNextTheme,
  type ThemeMode,
} from './utils/theme';

const BRAND_NAME = 'PH. Residência';
const BRAND_LOGO_URL = `${import.meta.env.BASE_URL}assets/aistudio/1797900501251_84d73398.png`;

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'painel', label: 'Painel', icon: LayoutDashboard },
  { id: 'aproveitamento', label: 'Aproveitamento Geral', icon: BarChart3 },
  { id: 'questoes', label: 'Banco de Questões', icon: BookOpen },
  { id: 'erros', label: 'Caderno de Erros', icon: AlertCircle },
  { id: 'simulados', label: 'Simulados', icon: Timer },
  { id: 'pomodoro', label: 'Foco & Pomodoro', icon: Clock },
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
  pomodoro: 'Cronômetro & Pomodoro',
  flashcards: 'Revisão Espaçada',
  caderno: 'Caderno Clínico',
  cronograma: 'Cronograma 2027',
};

interface InternalTimerState {
  mode: 'pomodoro' | 'cronometro';
  specialty: SpecialtyId;
  topic: string;
  phase: 'focus' | 'break';
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  isRunning: boolean;
  accumulatedSeconds: number;
  startedAtMs: number | null;
}

function MedResidenciaShell({
  onLockSite,
  theme,
  onToggleTheme,
}: {
  onLockSite: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}) {
  const [workspace, setWorkspace] = useState<LocalWorkspaceState>(() => loadLocalWorkspace());
  const [activeTab, setActiveTab] = useState<ActiveTab>('painel');
  const [bankSpecialtyFilter, setBankSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');
  const [errorSpecialtyFilter, setErrorSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ph_residencia_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('ph_residencia_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Question modal & Backup modal state
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [questionModalMode, setQuestionModalMode] = useState<'single' | 'import'>('single');
  const [editingQuestion, setEditingQuestion] = useState<MedicalQuestion | null>(null);
  const [questionPrefill, setQuestionPrefill] = useState<QuestionPrefillContext | null>(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);

  // Persistent Live Pomodoro / Stopwatch State (survives tab switches)
  const [timerState, setTimerState] = useState<InternalTimerState>({
    mode: 'pomodoro',
    specialty: 'clinica_medica',
    topic: '',
    phase: 'focus',
    pomodoroFocusMinutes: 25,
    pomodoroBreakMinutes: 5,
    isRunning: false,
    accumulatedSeconds: 0,
    startedAtMs: null,
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerCompletionNotice, setTimerCompletionNotice] = useState<string | null>(null);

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

  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const sharedQuestionIdsRef = useRef<Set<string>>(new Set());

  const isAdmin = Boolean(user?.email === 'dur.uss.ph95@gmail.com' && user?.emailVerified);

  // Persist locally whenever workspace changes
  useEffect(() => {
    saveLocalWorkspace(workspace);
  }, [workspace]);

  // Real-time subscription to globally shared questions (visible to ALL users)
  useEffect(() => {
    const unsubscribe = subscribeToSharedQuestions(
      (sharedQuestions) => {
        sharedQuestionIdsRef.current = new Set(sharedQuestions.map((q) => q.id));
        setWorkspace((prev) => ({
          ...prev,
          questions: mergeSharedAndLocalQuestions(sharedQuestions, prev.questions),
        }));
      },
      (err) => {
        console.error('Shared questions listener error:', err);
      },
    );
    return unsubscribe;
  }, []);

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
            workspaceRef.current.profile,
          );

          // Auto-publish any legacy private questions or unpublished local drafts to /sharedQuestions
          const currentSharedIds = new Set(sharedQuestionIdsRef.current);
          const legacyPrivate = (remote.questions ?? []).filter((q) => !currentSharedIds.has(q.id));
          const localDrafts = getUnpublishedLocalQuestions(
            workspaceRef.current.questions,
            currentSharedIds,
          );
          const seenToPublish = new Set<string>();
          const toPublish: MedicalQuestion[] = [];
          for (const q of [...legacyPrivate, ...localDrafts]) {
            if (seenToPublish.has(q.id)) continue;
            seenToPublish.add(q.id);
            toPublish.push(q);
          }

          if (toPublish.length > 0) {
            await Promise.all(
              toPublish.map((q) =>
                saveSharedQuestionToFirestore(firebaseUser.uid, q, true).catch(() => {}),
              ),
            );
          }

          setWorkspace((prev) => {
            const publishedMap = new Map(
              toPublish.map((q) => [
                q.id,
                { ...q, ownerId: firebaseUser.uid, isShared: true } as MedicalQuestion,
              ]),
            );
            const updatedQuestions = prev.questions.map((q) => publishedMap.get(q.id) ?? q);
            for (const q of publishedMap.values()) {
              if (!updatedQuestions.some((item) => item.id === q.id)) {
                updatedQuestions.unshift(q);
              }
            }
            return {
              profile: remote.profile ?? prev.profile,
              questions: updatedQuestions,
              customTopics:
                remote.customTopics && remote.customTopics.length > 0
                  ? remote.customTopics
                  : prev.customTopics,
              attempts:
                remote.attempts && Object.keys(remote.attempts).length > 0
                  ? remote.attempts
                  : prev.attempts,
              questionActivityDates: prev.questionActivityDates,
              activityLog: prev.activityLog,
              flashcards: remote.flashcards ?? prev.flashcards,
              simulados:
                remote.simulados && remote.simulados.length > 0 ? remote.simulados : prev.simulados,
              notes: remote.notes ?? prev.notes,
              tasks: remote.tasks ?? prev.tasks,
              studySessions: remote.studySessions ?? prev.studySessions,
            };
          });
        } catch (err) {
          setSyncError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    });
    return unsubscribe;
  }, []);

  // =========================================================================
  // STUDY SESSIONS & LIVE POMODORO / STOPWATCH ENGINE
  // =========================================================================
  const handleLogStudySession = useCallback(
    (input: {
      specialty: SpecialtyId;
      mode: StudySessionMode;
      topic: string;
      durationSeconds: number;
      studyDate: string;
    }): string | null => {
      const err = validateStudySessionInput(input);
      if (err) return err;

      const session: StudySession = {
        id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        specialty: input.specialty,
        mode: input.mode,
        topic: input.topic.trim(),
        durationSeconds: Math.round(input.durationSeconds),
        studyDate: input.studyDate,
      };

      setWorkspace((prev) => ({
        ...prev,
        studySessions: [session, ...(prev.studySessions ?? [])],
      }));

      if (user) {
        void saveStudySessionToFirestore(user.uid, session).catch((e) =>
          setSyncError(e instanceof Error ? e : new Error(String(e))),
        );
      }

      return null;
    },
    [user],
  );

  const handleDeleteStudySession = (sessionId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      studySessions: (prev.studySessions ?? []).filter((s) => s.id !== sessionId),
    }));
    if (user) {
      void deleteStudySessionFromFirestore(user.uid, sessionId).catch((e) =>
        setSyncError(e instanceof Error ? e : new Error(String(e))),
      );
    }
  };

  // 1-second tick while timer is running
  useEffect(() => {
    if (!timerState.isRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerState.isRunning]);

  const rawElapsedSeconds =
    timerState.accumulatedSeconds +
    (timerState.isRunning && timerState.startedAtMs !== null
      ? Math.max(0, Math.floor((nowMs - timerState.startedAtMs) / 1000))
      : 0);

  const pomodoroTargetSeconds =
    (timerState.phase === 'focus'
      ? timerState.pomodoroFocusMinutes
      : timerState.pomodoroBreakMinutes) * 60;

  const timerElapsedSeconds =
    timerState.mode === 'pomodoro'
      ? Math.min(rawElapsedSeconds, pomodoroTargetSeconds)
      : rawElapsedSeconds;

  const timerRemainingSeconds =
    timerState.mode === 'pomodoro'
      ? Math.max(0, pomodoroTargetSeconds - timerElapsedSeconds)
      : 0;

  // Auto-complete Pomodoro block when countdown hits 0
  useEffect(() => {
    if (
      !timerState.isRunning ||
      timerState.mode !== 'pomodoro' ||
      rawElapsedSeconds < pomodoroTargetSeconds
    ) {
      return;
    }

    if (timerState.phase === 'focus') {
      const focusSeconds = timerState.pomodoroFocusMinutes * 60;
      handleLogStudySession({
        specialty: timerState.specialty,
        mode: 'pomodoro',
        topic: timerState.topic,
        durationSeconds: focusSeconds,
        studyDate: getLocalDateString(),
      });
      setTimerCompletionNotice(
        `Ciclo Pomodoro concluído! ${formatStudyDurationPtBr(focusSeconds)} registrados em ${SPECIALTY_MAP[timerState.specialty].label}.`,
      );
      setTimerState((prev) => ({
        ...prev,
        isRunning: false,
        phase: 'break',
        accumulatedSeconds: 0,
        startedAtMs: null,
      }));
    } else {
      setTimerCompletionNotice('Pausa finalizada! Pronto para iniciar o próximo bloco de foco.');
      setTimerState((prev) => ({
        ...prev,
        isRunning: false,
        phase: 'focus',
        accumulatedSeconds: 0,
        startedAtMs: null,
      }));
    }
  }, [
    timerState.isRunning,
    timerState.mode,
    timerState.phase,
    timerState.pomodoroFocusMinutes,
    timerState.specialty,
    timerState.topic,
    rawElapsedSeconds,
    pomodoroTargetSeconds,
    handleLogStudySession,
  ]);

  const liveTimerSnapshot: LiveTimerSnapshot = {
    mode: timerState.mode,
    specialty: timerState.specialty,
    topic: timerState.topic,
    phase: timerState.phase,
    pomodoroFocusMinutes: timerState.pomodoroFocusMinutes,
    pomodoroBreakMinutes: timerState.pomodoroBreakMinutes,
    isRunning: timerState.isRunning,
    elapsedSeconds: timerElapsedSeconds,
    remainingSeconds: timerRemainingSeconds,
  };

  const handleTimerStartPause = () => {
    const now = Date.now();
    setNowMs(now);
    setTimerState((prev) => {
      if (prev.isRunning) {
        const delta =
          prev.startedAtMs !== null ? Math.max(0, Math.floor((now - prev.startedAtMs) / 1000)) : 0;
        return {
          ...prev,
          isRunning: false,
          accumulatedSeconds: prev.accumulatedSeconds + delta,
          startedAtMs: null,
        };
      }
      return {
        ...prev,
        isRunning: true,
        startedAtMs: now,
      };
    });
  };

  const handleTimerReset = () => {
    setTimerState((prev) => ({
      ...prev,
      isRunning: false,
      accumulatedSeconds: 0,
      startedAtMs: null,
    }));
  };

  const handleTimerModeChange = (mode: 'pomodoro' | 'cronometro') => {
    setTimerState((prev) =>
      prev.mode === mode
        ? prev
        : {
            ...prev,
            mode,
            phase: 'focus',
            isRunning: false,
            accumulatedSeconds: 0,
            startedAtMs: null,
          },
    );
  };

  const handleTimerPresetChange = (focusMinutes: number, breakMinutes: number) => {
    setTimerState((prev) => ({
      ...prev,
      pomodoroFocusMinutes: focusMinutes,
      pomodoroBreakMinutes: breakMinutes,
      isRunning: false,
      accumulatedSeconds: 0,
      startedAtMs: null,
    }));
  };

  const handleTimerSwitchPhase = (phase: 'focus' | 'break') => {
    setTimerState((prev) => ({
      ...prev,
      phase,
      isRunning: false,
      accumulatedSeconds: 0,
      startedAtMs: null,
    }));
  };

  const handleFinishAndLogTimer = (): boolean => {
    if (timerElapsedSeconds < 60) return false;
    if (timerState.mode === 'pomodoro' && timerState.phase === 'break') return false;

    const loggedSeconds = timerElapsedSeconds;
    const err = handleLogStudySession({
      specialty: timerState.specialty,
      mode: timerState.mode,
      topic: timerState.topic,
      durationSeconds: loggedSeconds,
      studyDate: getLocalDateString(),
    });
    if (err) return false;

    setTimerCompletionNotice(
      `Sessão salva! ${formatStudyDurationPtBr(loggedSeconds)} registrados em ${SPECIALTY_MAP[timerState.specialty].label}.`,
    );
    setTimerState((prev) => ({
      ...prev,
      isRunning: false,
      accumulatedSeconds: 0,
      startedAtMs: null,
    }));
    return true;
  };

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
    const existingQuestion = existingId
      ? workspace.questions.find((q) => q.id === existingId)
      : undefined;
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
      ownerId: existingQuestion?.ownerId ?? user?.uid,
      isShared: Boolean(user || existingQuestion?.isShared),
    };

    setWorkspace((prev) => ({
      ...prev,
      questions: isNew
        ? [question, ...prev.questions]
        : prev.questions.map((q) => (q.id === id ? question : q)),
    }));

    if (user) {
      void saveSharedQuestionToFirestore(user.uid, question, isNew).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleImportQuestionsBatch = (drafts: QuestionDraftInput[]) => {
    const baseTs = Date.now();
    const newQuestions: MedicalQuestion[] = drafts.map((draft, idx) => ({
      id: `q-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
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
      ownerId: user?.uid,
      isShared: Boolean(user),
    }));

    setWorkspace((prev) => ({
      ...prev,
      questions: [...newQuestions, ...prev.questions],
    }));

    if (user) {
      for (const q of newQuestions) {
        void saveSharedQuestionToFirestore(user.uid, q, true).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    }
  };

  const handleDeleteQuestion = (questionId: string) => {
    const target = workspace.questions.find((q) => q.id === questionId);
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
      if (target?.isShared) {
        void deleteSharedQuestionFromFirestore(questionId).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
      void deleteQuestionFromFirestore(user.uid, questionId).catch(() => {});
    }
  };

  const handleDeleteSubtopicOrSubarea = (payload: {
    boxIds: string[];
    questionIds: string[];
  }) => {
    const boxIdSet = new Set(payload.boxIds);
    const questionIdSet = new Set(payload.questionIds);
    const sharedQuestionIdsToDelete = workspace.questions
      .filter((q) => questionIdSet.has(q.id) && q.isShared)
      .map((q) => q.id);

    setWorkspace((prev) => {
      const nextAttempts = { ...prev.attempts };
      for (const qId of questionIdSet) {
        delete nextAttempts[qId];
      }
      return {
        ...prev,
        customTopics: prev.customTopics.filter((b) => !boxIdSet.has(b.id)),
        questions: prev.questions.filter((q) => !questionIdSet.has(q.id)),
        attempts: nextAttempts,
      };
    });

    if (user) {
      for (const boxId of boxIdSet) {
        void deleteTopicBoxFromFirestore(user.uid, boxId).catch(() => {});
      }
      for (const qId of sharedQuestionIdsToDelete) {
        void deleteSharedQuestionFromFirestore(qId).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
      for (const qId of questionIdSet) {
        void deleteQuestionFromFirestore(user.uid, qId).catch(() => {});
      }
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
      id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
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

  const handleCreateFlashcardFromQuestion = (question: MedicalQuestion): boolean => {
    const draft = buildFlashcardDraftFromQuestion(question);
    handleCreateFlashcard(draft);
    return true;
  };

  const handleImportFlashcardsBatch = (drafts: FlashcardDraftInput[]) => {
    const today = getLocalDateString();
    const baseTs = Date.now();
    const newCards: Flashcard[] = drafts.map((d, idx) => ({
      id: `fc-${baseTs}-${idx}`,
      front: d.front,
      back: d.back,
      specialty: d.specialty,
      subarea: d.subarea,
      topic: d.topic,
      isCustom: true,
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: today,
    }));

    setWorkspace((prev) => ({
      ...prev,
      flashcards: [...newCards, ...prev.flashcards],
    }));

    if (user) {
      for (const card of newCards) {
        void saveFlashcardToFirestore(user.uid, card, true).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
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

  const handleDeleteFlashcardAreaBatch = (input: { cardIds: string[]; boxIds: string[] }) => {
    const cardSet = new Set(input.cardIds);
    const boxSet = new Set(input.boxIds);
    if (cardSet.size === 0 && boxSet.size === 0) return;

    setWorkspace((prev) => ({
      ...prev,
      flashcards: prev.flashcards.filter((c) => !cardSet.has(c.id)),
      customTopics: prev.customTopics.filter((b) => !boxSet.has(b.id)),
    }));

    if (user) {
      for (const cardId of cardSet) {
        void deleteFlashcardFromFirestore(user.uid, cardId).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
      for (const boxId of boxSet) {
        void deleteTopicBoxFromFirestore(user.uid, boxId).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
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
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      completed: false,
    };
    setWorkspace((prev) => ({ ...prev, tasks: [...prev.tasks, newTask] }));
    if (user) {
      void saveStudyTaskToFirestore(user.uid, newTask, true).catch((err) =>
        setSyncError(err instanceof Error ? err : new Error(String(err))),
      );
    }
  };

  const handleScheduleSpacedReviews = (input: {
    topic: string;
    specialty: SpecialtyId;
    baseDate?: string;
    durationMinutes?: number;
  }): number => {
    const rawDrafts = buildSpacedReviewTasks(input);
    const reviewDrafts = deduplicateSpacedReviewTasks(workspaceRef.current.tasks, rawDrafts);
    if (reviewDrafts.length === 0) return 0;

    const baseTs = Date.now();
    const newTasks: StudyTask[] = reviewDrafts.map((draft, idx) => ({
      ...draft,
      id: `task-rev-${baseTs}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      completed: false,
    }));

    setWorkspace((prev) => ({
      ...prev,
      tasks: [...prev.tasks, ...newTasks],
    }));

    if (user) {
      for (const task of newTasks) {
        void saveStudyTaskToFirestore(user.uid, task, true).catch((err) =>
          setSyncError(err instanceof Error ? err : new Error(String(err))),
        );
      }
    }

    return newTasks.length;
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

  const handleRestoreWorkspace = (
    nextWorkspace: LocalWorkspaceState,
    _mode: 'merge' | 'replace',
  ) => {
    setWorkspace(nextWorkspace);
    if (user) {
      void updateUserProfileDoc(user.uid, nextWorkspace.profile).catch(() => {});
      for (const q of nextWorkspace.questions) {
        void saveSharedQuestionToFirestore(user.uid, q, false).catch(() => {});
      }
      for (const b of nextWorkspace.customTopics) {
        void saveTopicBoxToFirestore(user.uid, b).catch(() => {});
      }
      for (const a of Object.values(nextWorkspace.attempts)) {
        if (a.attemptsCount > 0) {
          void saveAttemptToFirestore(user.uid, a, false).catch(() => {});
        }
      }
      for (const f of nextWorkspace.flashcards) {
        void saveFlashcardToFirestore(user.uid, f, false).catch(() => {});
      }
      for (const s of nextWorkspace.simulados) {
        void saveSimuladoToFirestore(user.uid, s).catch(() => {});
      }
      for (const n of nextWorkspace.notes) {
        void saveNoteToFirestore(user.uid, n, false).catch(() => {});
      }
      for (const t of nextWorkspace.tasks) {
        void saveStudyTaskToFirestore(user.uid, t, false).catch(() => {});
      }
      for (const sess of nextWorkspace.studySessions ?? []) {
        void saveStudySessionToFirestore(user.uid, sess).catch(() => {});
      }
    }
  };

  const handleExportClinicalNotebookPdf = () => {
    printHtmlAsPdf(buildClinicalNotebookPrintHtml(workspace.notes));
  };

  const handleExportErrorNotebookPdf = () => {
    printHtmlAsPdf(buildErrorNotebookPrintHtml(workspace.questions, workspace.attempts));
  };

  const pendingErrorsCount = buildErrorNotebookSummary(
    workspace.questions,
    workspace.attempts,
  ).totalPending;

  const showHeaderTimerPill =
    (timerState.isRunning || timerElapsedSeconds > 0) && activeTab !== 'pomodoro';
  const headerTimerClock =
    timerState.mode === 'pomodoro'
      ? formatDurationMMSS(timerRemainingSeconds)
      : formatDurationMMSS(timerElapsedSeconds);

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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#09090B] text-slate-900 dark:text-zinc-100 flex transition-colors">
      {/* Desktop Sidebar (256px expanded / 72px collapsed) */}
      <aside
        aria-label="Barra lateral"
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-[#0E0E11] border-r border-slate-200 dark:border-zinc-800/90 z-30 transition-[width,background-color,border-color] duration-200 ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        {/* Collapse / Expand Edge Arrow Button */}
        <button
          type="button"
          onClick={handleToggleSidebar}
          data-testid="sidebar-collapse-toggle"
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Encolher barra lateral'}
          title={sidebarCollapsed ? 'Expandir barra lateral' : 'Encolher barra lateral'}
          className="absolute -right-3.5 top-5 z-40 w-7 h-7 rounded-full flex items-center justify-center bg-white dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-red-400 hover:border-blue-400 dark:hover:border-red-500/60 shadow-sm transition-colors cursor-pointer"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>

        <div
          className={`h-16 flex items-center border-b border-slate-200 dark:border-zinc-800/90 shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavigate('painel')}
            title={BRAND_NAME}
            className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer group"
          >
            <span
              className={`${
                sidebarCollapsed ? 'w-10 h-10' : 'w-11 h-11'
              } flex items-center justify-center shrink-0`}
            >
              <img
                src={BRAND_LOGO_URL}
                alt={`Logotipo ${BRAND_NAME}`}
                className="w-full h-full object-contain [filter:hue-rotate(215deg)_saturate(1.25)] dark:[filter:none] drop-shadow-[0_2px_8px_rgba(37,99,235,0.22)] dark:drop-shadow-[0_0_8px_rgba(220,38,38,0.28)] group-hover:scale-105 transition-transform"
              />
            </span>
            {!sidebarCollapsed && <span>{BRAND_NAME}</span>}
          </button>
        </div>

        <nav
          aria-label="Navegação principal"
          className={`flex-1 overflow-y-auto py-4 space-y-1 ${sidebarCollapsed ? 'px-2' : 'px-3'}`}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const showErrorCount = item.id === 'erros' && pendingErrorsCount > 0;
            const showLiveDot = item.id === 'pomodoro' && timerState.isRunning;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={sidebarCollapsed ? item.label : undefined}
                title={sidebarCollapsed ? item.label : undefined}
                className={`relative w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-2 px-3 py-2.5'
                } text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 dark:bg-red-600/15 text-blue-700 dark:text-red-400 border border-blue-200 dark:border-red-500/25'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-900 border border-transparent'
                }`}
              >
                <span className={`inline-flex items-center ${sidebarCollapsed ? '' : 'gap-3 min-w-0'}`}>
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-600 dark:text-red-500' : ''}`} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && showErrorCount && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-red-600 dark:text-red-400 shrink-0">
                    {pendingErrorsCount}
                  </span>
                )}
                {!sidebarCollapsed && showLiveDot && (
                  <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-red-500 animate-pulse shrink-0" />
                )}
                {sidebarCollapsed && (showErrorCount || showLiveDot) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 dark:bg-red-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Cloud Sync Account Area */}
        <div
          className={`border-t border-slate-200 dark:border-zinc-800/90 space-y-2.5 shrink-0 ${
            sidebarCollapsed ? 'p-2.5' : 'p-4'
          }`}
        >
          {authLoading ? (
            <div className="text-xs text-slate-500 dark:text-zinc-500 text-center">
              {sidebarCollapsed ? '...' : 'Verificando conta...'}
            </div>
          ) : user ? (
            sidebarCollapsed ? (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sair da conta"
                title={`Sair (${user.email || 'Minha conta'})`}
                className="w-full flex items-center justify-center p-2.5 text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700/80 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <div className="space-y-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {accountDisplayName || user.displayName || 'Minha conta'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700/80 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair da conta</span>
                </button>
              </div>
            )
          ) : sidebarCollapsed ? (
            <button
              type="button"
              onClick={() => handleOpenAuthModal('login')}
              aria-label="Entrar na conta"
              title="Entrar na conta"
              className="w-full flex items-center justify-center p-2.5 text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
            </button>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                Sincronize suas questões e simulados na nuvem entre dispositivos.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenAuthModal('login')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Entrar</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAuthModal('signup')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-zinc-100 bg-white dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-blue-50/50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-blue-600 dark:text-red-400 shrink-0" />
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
            className="fixed inset-0 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0E0E11] h-full flex flex-col border-r border-slate-200 dark:border-zinc-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 shrink-0">
              <span className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                <span className="w-10 h-10 flex items-center justify-center shrink-0">
                  <img
                    src={BRAND_LOGO_URL}
                    alt={`Logotipo ${BRAND_NAME}`}
                    className="w-full h-full object-contain [filter:hue-rotate(215deg)_saturate(1.25)] dark:[filter:none] drop-shadow-[0_2px_8px_rgba(37,99,235,0.22)] dark:drop-shadow-[0_0_8px_rgba(220,38,38,0.28)]"
                  />
                </span>
                <span>{BRAND_NAME}</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="p-2 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Menu mobile" className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const showErrorCount = item.id === 'erros' && pendingErrorsCount > 0;
                const showLiveDot = item.id === 'pomodoro' && timerState.isRunning;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-3 text-sm font-medium rounded-lg cursor-pointer ${
                      isActive
                        ? 'bg-blue-50 dark:bg-red-600/15 text-blue-700 dark:text-red-400 border border-blue-200 dark:border-red-500/25'
                        : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-zinc-100 border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-600 dark:text-red-500' : ''}`} />
                      <span>{item.label}</span>
                    </span>
                    {showErrorCount && (
                      <span className="text-xs font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                        {pendingErrorsCount}
                      </span>
                    )}
                    {showLiveDot && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 dark:bg-red-500 animate-pulse shrink-0" />
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-zinc-800 shrink-0">
              {user ? (
                <div className="space-y-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {accountDisplayName || user.displayName || 'Minha conta'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700 rounded-lg cursor-pointer"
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
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Entrar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAuthModal('signup')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-100 bg-white dark:bg-[#18181D] border border-slate-200 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:bg-blue-50/50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-blue-600 dark:text-red-400 shrink-0" />
                    <span>Cadastrar</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace Column */}
      <div
        className={`relative flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        {/* Subtle Full-Page Brand Logo Watermark (Dark mode only for clean white light canvas) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none select-none fixed inset-0 z-[15] hidden dark:flex items-center justify-center overflow-hidden transition-[left] duration-200 ${
            sidebarCollapsed ? 'lg:left-[72px]' : 'lg:left-64'
          }`}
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
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/92 dark:bg-[#09090B]/92 backdrop-blur-md border-b border-slate-200 dark:border-zinc-800/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 transition-colors">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="lg:hidden p-2 -ml-2 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 rounded-lg cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden w-8 h-8 flex items-center justify-center shrink-0">
              <img
                src={BRAND_LOGO_URL}
                alt={`Logotipo ${BRAND_NAME}`}
                className="w-full h-full object-contain [filter:hue-rotate(215deg)_saturate(1.25)] dark:[filter:none] drop-shadow-[0_2px_6px_rgba(37,99,235,0.22)] dark:drop-shadow-[0_0_6px_rgba(220,38,38,0.25)]"
              />
            </span>
            <span className="text-sm font-medium text-slate-500 dark:text-zinc-500 truncate">
              <span className="hidden sm:inline">{BRAND_NAME} / </span>
              <span className="text-slate-900 dark:text-zinc-100 font-semibold">{TAB_TITLES[activeTab]}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showHeaderTimerPill && (
              <button
                type="button"
                onClick={() => handleNavigate('pomodoro')}
                data-testid="header-live-timer"
                title="Abrir Cronômetro / Pomodoro"
                className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-mono tabular-nums font-semibold text-blue-800 dark:text-zinc-100 bg-blue-50 dark:bg-red-600/15 border border-blue-200 dark:border-red-500/40 rounded-lg hover:bg-blue-100 dark:hover:bg-red-600/25 transition-colors cursor-pointer"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    timerState.isRunning ? 'bg-blue-600 dark:bg-red-500 animate-pulse' : 'bg-amber-500 dark:bg-amber-400'
                  }`}
                />
                <span>{headerTimerClock}</span>
                <span className="hidden sm:inline text-slate-500 dark:text-zinc-400 font-sans font-medium">
                  {SPECIALTY_MAP[timerState.specialty].shortLabel}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={theme === 'dark' ? 'Modo claro (Branco & Azul)' : 'Modo escuro'}
              className="p-2 text-slate-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-amber-300 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 hover:border-blue-400 dark:hover:border-red-500/50 rounded-lg transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <PWAInstallButton variant="icon" />
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              aria-label="Abrir Backup e exportação em PDF"
              title="Backup & PDF"
              className="p-2 text-slate-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-zinc-100 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 hover:border-blue-400 dark:hover:border-red-500/50 rounded-lg transition-colors cursor-pointer"
            >
              <HardDriveDownload className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLockSite}
              aria-label="Bloquear acesso ao site"
              title="Bloquear acesso ao site"
              className="p-2 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 rounded-lg transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleOpenNewQuestion('single')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Adicionar Questão</span>
              <span className="sm:hidden">Questão</span>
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
              studySessions={workspace.studySessions ?? []}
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
              studySessions={workspace.studySessions ?? []}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'questoes' && (
            <QuestionBankView
              questions={workspace.questions}
              customTopics={workspace.customTopics}
              attempts={workspace.attempts}
              initialSpecialtyFilter={bankSpecialtyFilter}
              currentUserId={user?.uid ?? null}
              isAdmin={isAdmin}
              onRequestAuth={() => handleOpenAuthModal('login')}
              onAnswerQuestion={handleAnswerQuestion}
              onToggleFlag={handleToggleFlag}
              onOpenNewQuestion={handleOpenNewQuestion}
              onEditQuestion={handleEditQuestion}
              onDeleteQuestion={handleDeleteQuestion}
              onCreateTopicBox={handleCreateTopicBox}
              onDeleteTopicBox={handleDeleteTopicBox}
              onDeleteSubtopicOrSubarea={handleDeleteSubtopicOrSubarea}
              onOpenErrorNotebook={handleOpenErrorNotebook}
              onCreateFlashcardFromQuestion={handleCreateFlashcardFromQuestion}
              onScheduleSpacedReviews={handleScheduleSpacedReviews}
              onNavigate={handleNavigate}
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
              onCreateFlashcardFromQuestion={handleCreateFlashcardFromQuestion}
              onExportErrorPdf={handleExportErrorNotebookPdf}
            />
          )}

          {activeTab === 'simulados' && (
            <SimuladosView
              questions={workspace.questions}
              simulados={workspace.simulados}
              onCompleteSimulado={handleCompleteSimulado}
              onOpenNewQuestion={() => handleOpenNewQuestion('single')}
              onOpenErrorNotebook={() => handleOpenErrorNotebook('todas')}
              onCreateFlashcardFromQuestion={handleCreateFlashcardFromQuestion}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'pomodoro' && (
            <PomodoroView
              sessions={workspace.studySessions ?? []}
              timer={liveTimerSnapshot}
              lastCompletionNotice={timerCompletionNotice}
              onDismissNotice={() => setTimerCompletionNotice(null)}
              onChangeMode={handleTimerModeChange}
              onChangeSpecialty={(spec) =>
                setTimerState((prev) => ({ ...prev, specialty: spec }))
              }
              onChangeTopic={(topic) =>
                setTimerState((prev) => ({ ...prev, topic }))
              }
              onChangePomodoroPreset={handleTimerPresetChange}
              onSwitchPhase={handleTimerSwitchPhase}
              onStartPause={handleTimerStartPause}
              onReset={handleTimerReset}
              onFinishAndLogTimer={handleFinishAndLogTimer}
              onLogManualSession={handleLogStudySession}
              onDeleteSession={handleDeleteStudySession}
              onScheduleSpacedReviews={handleScheduleSpacedReviews}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'flashcards' && (
            <FlashcardsView
              flashcards={workspace.flashcards}
              customTopics={workspace.customTopics}
              onRateFlashcard={handleRateFlashcard}
              onCreateFlashcard={handleCreateFlashcard}
              onDeleteFlashcard={handleDeleteFlashcard}
              onImportFlashcardsBatch={handleImportFlashcardsBatch}
              onCreateTopicBox={handleCreateTopicBox}
              onDeleteTopicBox={handleDeleteTopicBox}
              onDeleteFlashcardAreaBatch={handleDeleteFlashcardAreaBatch}
            />
          )}

          {activeTab === 'caderno' && (
            <NotesView
              notes={workspace.notes}
              onCreateNote={handleCreateNote}
              onDeleteNote={handleDeleteNote}
              onExportNotesPdf={handleExportClinicalNotebookPdf}
            />
          )}

          {activeTab === 'cronograma' && (
            <PlannerView
              tasks={workspace.tasks}
              examDate={workspace.profile.examDate}
              onCreateTask={handleCreateTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onScheduleSpacedReviews={handleScheduleSpacedReviews}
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
        isAuthenticated={Boolean(user)}
        onRequestAuth={() => {
          setQuestionModalOpen(false);
          handleOpenAuthModal('login');
        }}
        onClose={() => setQuestionModalOpen(false)}
        onSaveSingle={handleSaveSingleQuestion}
        onImportBatch={handleImportQuestionsBatch}
      />

      {/* Global Backup & PDF Export Modal */}
      <BackupExportModal
        isOpen={backupModalOpen}
        workspace={workspace}
        onClose={() => setBackupModalOpen(false)}
        onRestoreWorkspace={handleRestoreWorkspace}
        onExportClinicalPdf={handleExportClinicalNotebookPdf}
        onExportErrorPdf={handleExportErrorNotebookPdf}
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
  const [theme, setTheme] = useState<ThemeMode>(() => readSavedTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
    persistTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => resolveNextTheme(prev));
  }, []);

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
        <MedResidenciaShell
          onLockSite={handleLockSite}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        />
      ) : (
        <AccessGateScreen
          brandName={BRAND_NAME}
          brandLogoUrl={BRAND_LOGO_URL}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onUnlock={handleUnlockSite}
        />
      )}
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
