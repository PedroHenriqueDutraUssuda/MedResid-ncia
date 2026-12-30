import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ClinicalNote,
  CustomTopicBox,
  Flashcard,
  MedicalQuestion,
  QuestionAttempt,
  SimuladoResult,
  StudyActivityEntry,
  StudySession,
  StudyTask,
  UserStudyProfile,
} from '../types/study';
import {
  DEFAULT_USER_PROFILE,
  INITIAL_ATTEMPTS,
  INITIAL_QUESTIONS,
  INITIAL_SIMULADOS,
  createInitialFlashcards,
  createInitialNotes,
  createInitialStudyTasks,
} from '../data/medicalBank';
import {
  DATE_PATTERN,
  VALID_SPECIALTY_IDS,
  getDayOfWeekFromDateString,
  getLocalDateString,
  resolveFlashcardSubarea,
  resolveQuestionSubarea,
  resolveTaskScheduledDate,
} from '../utils/studyEngine';

const LOCAL_STORAGE_KEY = 'medresidencia_workspace_v2';

export interface LocalWorkspaceState {
  profile: UserStudyProfile;
  questions: MedicalQuestion[];
  customTopics: CustomTopicBox[];
  attempts: Record<string, QuestionAttempt>;
  questionActivityDates: string[];
  activityLog: StudyActivityEntry[];
  flashcards: Flashcard[];
  simulados: SimuladoResult[];
  notes: ClinicalNote[];
  tasks: StudyTask[];
  studySessions: StudySession[];
  demoContentCleared?: boolean;
}

const LEGACY_DEMO_QUESTION_IDS = new Set([
  'q-seed-01',
  'q-seed-02',
  'q-seed-03',
  'q-seed-04',
  'q-seed-05',
  'q-seed-06',
  'q-seed-07',
  'q-seed-08',
  'q-seed-09',
  'q-seed-10',
]);

const LEGACY_DEMO_FLASHCARD_IDS = new Set([
  'fc-01',
  'fc-02',
  'fc-03',
  'fc-04',
  'fc-05',
  'fc-06',
]);

export function getDefaultLocalWorkspace(): LocalWorkspaceState {
  const today = getLocalDateString();
  return {
    profile: { ...DEFAULT_USER_PROFILE },
    questions: [...INITIAL_QUESTIONS],
    customTopics: [],
    attempts: { ...INITIAL_ATTEMPTS },
    questionActivityDates: [],
    activityLog: [],
    flashcards: createInitialFlashcards(today),
    simulados: [...INITIAL_SIMULADOS],
    notes: createInitialNotes(today),
    tasks: createInitialStudyTasks(),
    studySessions: [],
    demoContentCleared: true,
  };
}

export function loadLocalWorkspace(): LocalWorkspaceState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return getDefaultLocalWorkspace();
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
    const defaults = getDefaultLocalWorkspace();
    const needsDemoCleanup = !parsed.demoContentCleared;

    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : defaults.questions;
    const normalizedQuestions: MedicalQuestion[] = rawQuestions
      .filter((q) => !(needsDemoCleanup && LEGACY_DEMO_QUESTION_IDS.has(q.id)))
      .map((q) => ({
        ...q,
        subarea: resolveQuestionSubarea(q),
      }));
    const rawAttempts =
      parsed.attempts && typeof parsed.attempts === 'object' ? parsed.attempts : defaults.attempts;
    const normalizedAttempts: Record<string, QuestionAttempt> = {};
    for (const [key, item] of Object.entries(rawAttempts)) {
      if (!item) continue;
      if (needsDemoCleanup && LEGACY_DEMO_QUESTION_IDS.has(key)) continue;
      const attemptsCount = Number(item.attemptsCount ?? 0);
      const selectedIndex = Number(item.selectedIndex ?? -1);
      const isCorrect = Boolean(item.isCorrect);
      const derivedWrong =
        typeof item.wrongCount === 'number'
          ? item.wrongCount
          : attemptsCount > 0 && selectedIndex >= 0 && !isCorrect
            ? 1
            : 0;
      normalizedAttempts[key] = {
        ...item,
        selectedIndex,
        isCorrect,
        attemptsCount,
        wrongCount: derivedWrong,
      };
    }
    const rawTasks = Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks;
    const normalizedTasks: StudyTask[] = rawTasks.map((t) => ({
      ...t,
      scheduledDate: resolveTaskScheduledDate(t),
    }));
    const rawFlashcards = Array.isArray(parsed.flashcards) ? parsed.flashcards : defaults.flashcards;
    const normalizedFlashcards: Flashcard[] = rawFlashcards
      .filter((c) => !(needsDemoCleanup && LEGACY_DEMO_FLASHCARD_IDS.has(c.id)))
      .map((c) => ({
        ...c,
        subarea: resolveFlashcardSubarea(c),
      }));
    const rawActivityDates = Array.isArray(parsed.questionActivityDates)
      ? Array.from(
          new Set(
            parsed.questionActivityDates.filter(
              (d): d is string => typeof d === 'string' && DATE_PATTERN.test(d),
            ),
          ),
        ).sort()
      : [];
    const rawActivityLog: StudyActivityEntry[] = Array.isArray(parsed.activityLog)
      ? parsed.activityLog.filter(
          (entry): entry is StudyActivityEntry =>
            Boolean(entry) &&
            typeof entry.id === 'string' &&
            typeof entry.date === 'string' &&
            DATE_PATTERN.test(entry.date) &&
            (entry.type === 'question' || entry.type === 'simulado' || entry.type === 'flashcard') &&
            !(
              needsDemoCleanup &&
              entry.refId &&
              (LEGACY_DEMO_QUESTION_IDS.has(entry.refId) || LEGACY_DEMO_FLASHCARD_IDS.has(entry.refId))
            ),
        )
      : [];
    return {
      profile: parsed.profile ?? defaults.profile,
      questions: normalizedQuestions,
      customTopics: Array.isArray(parsed.customTopics) ? parsed.customTopics : defaults.customTopics,
      attempts: normalizedAttempts,
      questionActivityDates: rawActivityDates,
      activityLog: rawActivityLog,
      flashcards: normalizedFlashcards,
      simulados: Array.isArray(parsed.simulados) ? parsed.simulados : defaults.simulados,
      notes: Array.isArray(parsed.notes) ? parsed.notes : defaults.notes,
      tasks: normalizedTasks,
      studySessions: Array.isArray(parsed.studySessions)
        ? parsed.studySessions.filter(
            (s): s is StudySession =>
              Boolean(
                s &&
                  typeof s.id === 'string' &&
                  typeof s.durationSeconds === 'number' &&
                  s.durationSeconds >= 60 &&
                  typeof s.studyDate === 'string' &&
                  DATE_PATTERN.test(s.studyDate),
              ),
          )
        : [],
      demoContentCleared: true,
    };
  } catch {
    return getDefaultLocalWorkspace();
  }
}

export function saveLocalWorkspace(state: LocalWorkspaceState): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted browsing contexts
  }
}

const ensuredProfileUids = new Set<string>();
const pendingProfilePromises = new Map<string, Promise<UserStudyProfile>>();

function sanitizeUserStudyProfile(profile: UserStudyProfile): UserStudyProfile {
  const safeTargetSpecialty =
    String(profile.targetSpecialty ?? '').trim().slice(0, 80) ||
    DEFAULT_USER_PROFILE.targetSpecialty;
  const safeTargetExam =
    String(profile.targetExam ?? '').trim().slice(0, 60) || DEFAULT_USER_PROFILE.targetExam;
  const rawGoal = Math.round(Number(profile.dailyQuestionGoal));
  const safeDailyGoal = Number.isFinite(rawGoal)
    ? Math.min(200, Math.max(5, rawGoal))
    : DEFAULT_USER_PROFILE.dailyQuestionGoal;
  const rawExamDate = String(profile.examDate ?? '').trim();
  const safeExamDate = DATE_PATTERN.test(rawExamDate)
    ? rawExamDate
    : DEFAULT_USER_PROFILE.examDate;
  return {
    targetSpecialty: safeTargetSpecialty,
    targetExam: safeTargetExam,
    dailyQuestionGoal: safeDailyGoal,
    examDate: safeExamDate,
  };
}

export async function ensureUserProfileDoc(
  uid: string,
  profile: UserStudyProfile,
): Promise<UserStudyProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeProfile = sanitizeUserStudyProfile(profile);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      ensuredProfileUids.add(uid);
      const data = snap.data();
      return sanitizeUserStudyProfile({
        targetSpecialty: String(data.targetSpecialty ?? safeProfile.targetSpecialty),
        targetExam: String(data.targetExam ?? safeProfile.targetExam),
        dailyQuestionGoal: Number(data.dailyQuestionGoal ?? safeProfile.dailyQuestionGoal),
        examDate: String(data.examDate ?? safeProfile.examDate),
      });
    }
    await setDoc(ref, {
      ownerId: uid,
      targetSpecialty: safeProfile.targetSpecialty,
      targetExam: safeProfile.targetExam,
      dailyQuestionGoal: safeProfile.dailyQuestionGoal,
      examDate: safeProfile.examDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    ensuredProfileUids.add(uid);
    return safeProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function ensureParentProfileReady(uid: string): Promise<void> {
  if (ensuredProfileUids.has(uid)) return;
  let pending = pendingProfilePromises.get(uid);
  if (!pending) {
    pending = ensureUserProfileDoc(uid, { ...DEFAULT_USER_PROFILE }).finally(() => {
      pendingProfilePromises.delete(uid);
    });
    pendingProfilePromises.set(uid, pending);
  }
  await pending;
}

export async function updateUserProfileDoc(
  uid: string,
  profile: UserStudyProfile,
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const safeProfile = sanitizeUserStudyProfile(profile);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        targetSpecialty: safeProfile.targetSpecialty,
        targetExam: safeProfile.targetExam,
        dailyQuestionGoal: safeProfile.dailyQuestionGoal,
        examDate: safeProfile.examDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      ensuredProfileUids.add(uid);
    } else {
      await updateDoc(ref, {
        targetSpecialty: safeProfile.targetSpecialty,
        targetExam: safeProfile.targetExam,
        dailyQuestionGoal: safeProfile.dailyQuestionGoal,
        examDate: safeProfile.examDate,
        updatedAt: serverTimestamp(),
      });
      ensuredProfileUids.add(uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserWorkspaceFromFirestore(
  uid: string,
  fallbackProfile: UserStudyProfile,
): Promise<Partial<LocalWorkspaceState>> {
  const profile = await ensureUserProfileDoc(uid, fallbackProfile);

  const questionsPath = `users/${uid}/questions`;
  const topicBoxesPath = `users/${uid}/topicBoxes`;
  const attemptsPath = `users/${uid}/questionAttempts`;
  const flashcardsPath = `users/${uid}/flashcards`;
  const simuladosPath = `users/${uid}/simulados`;
  const notesPath = `users/${uid}/notes`;
  const tasksPath = `users/${uid}/studyTasks`;
  const sessionsPath = `users/${uid}/studySessions`;

  const [qSnap, bSnap, aSnap, fSnap, sSnap, nSnap, tSnap, sessSnap] = await Promise.all([
    getDocs(query(collection(db, questionsPath), where('ownerId', '==', uid), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, questionsPath),
    ),
    getDocs(query(collection(db, topicBoxesPath), where('ownerId', '==', uid), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, topicBoxesPath),
    ),
    getDocs(query(collection(db, attemptsPath), where('ownerId', '==', uid), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, attemptsPath),
    ),
    getDocs(query(collection(db, flashcardsPath), where('ownerId', '==', uid), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, flashcardsPath),
    ),
    getDocs(query(collection(db, simuladosPath), where('ownerId', '==', uid), limit(100))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, simuladosPath),
    ),
    getDocs(query(collection(db, notesPath), where('ownerId', '==', uid), limit(150))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, notesPath),
    ),
    getDocs(query(collection(db, tasksPath), where('ownerId', '==', uid), limit(500))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, tasksPath),
    ),
    getDocs(query(collection(db, sessionsPath), where('ownerId', '==', uid), limit(200))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, sessionsPath),
    ),
  ]);

  const questions: MedicalQuestion[] = qSnap.docs.map((d) => {
    const data = d.data();
    const rawSubtopic = String(data.subtopic ?? '');
    const rawSubarea = String(data.subarea ?? '');
    return {
      id: d.id,
      institution: String(data.institution ?? ''),
      year: Number(data.year ?? 2025),
      specialty: data.specialty,
      subarea: resolveQuestionSubarea({ subarea: rawSubarea, subtopic: rawSubtopic }),
      subtopic: rawSubtopic,
      difficulty: data.difficulty ?? 'media',
      vignette: String(data.vignette ?? ''),
      options: Array.isArray(data.options) ? data.options.map(String) : [],
      optionComments: Array.isArray(data.optionComments) ? data.optionComments.map(String) : [],
      correctIndex: Number(data.correctIndex ?? 0),
      keyTakeaway: String(data.keyTakeaway ?? ''),
    };
  });

  const customTopics: CustomTopicBox[] = bSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      specialty: data.specialty,
      subarea: String(data.subarea ?? ''),
      lessonTopic: String(data.lessonTopic ?? ''),
    };
  });

  const attempts: Record<string, QuestionAttempt> = {};
  for (const d of aSnap.docs) {
    const data = d.data();
    const attemptsCount = Number(data.attemptsCount ?? 1);
    const selectedIndex = Number(data.selectedIndex ?? 0);
    const isCorrect = Boolean(data.isCorrect);
    const derivedWrong =
      data.wrongCount !== undefined
        ? Number(data.wrongCount)
        : attemptsCount > 0 && selectedIndex >= 0 && !isCorrect
          ? 1
          : 0;
    attempts[d.id] = {
      questionId: String(data.questionId ?? d.id),
      specialty: data.specialty,
      selectedIndex,
      isCorrect,
      flagged: Boolean(data.flagged),
      attemptsCount,
      wrongCount: derivedWrong,
      answeredDate: String(data.answeredDate ?? getLocalDateString()),
    };
  }

  const remoteCards: Flashcard[] = fSnap.docs.map((d) => {
    const data = d.data();
    const rawTopic = String(data.topic ?? '');
    const rawSubarea = typeof data.subarea === 'string' ? data.subarea : '';
    return {
      id: d.id,
      front: String(data.front ?? ''),
      back: String(data.back ?? ''),
      specialty: data.specialty,
      subarea: resolveFlashcardSubarea({
        specialty: data.specialty,
        subarea: rawSubarea,
        topic: rawTopic,
      }),
      topic: rawTopic,
      isCustom: Boolean(data.isCustom),
      easeFactor: Number(data.easeFactor ?? 2.5),
      intervalDays: Number(data.intervalDays ?? 0),
      repetitions: Number(data.repetitions ?? 0),
      nextReviewDate: String(data.nextReviewDate ?? getLocalDateString()),
    };
  });

  const simulados: SimuladoResult[] = sSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        specialtyFilter: data.specialtyFilter ?? 'todas',
        totalQuestions: Number(data.totalQuestions ?? 0),
        correctCount: Number(data.correctCount ?? 0),
        unansweredCount: Number(data.unansweredCount ?? 0),
        accuracyPercent: Number(data.accuracyPercent ?? 0),
        timeLimitSeconds: Number(data.timeLimitSeconds ?? 0),
        durationSeconds: Number(data.durationSeconds ?? 0),
        areaTotals: data.areaTotals ?? {},
        areaCorrects: data.areaCorrects ?? {},
        status: 'completed' as const,
        completedDate: String(data.completedDate ?? getLocalDateString()),
      };
    })
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate));

  const notes: ClinicalNote[] = nSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      title: String(data.title ?? ''),
      specialty: data.specialty,
      topic: String(data.topic ?? ''),
      content: String(data.content ?? ''),
      highYieldPearl: String(data.highYieldPearl ?? ''),
      updatedDate: getLocalDateString(),
    };
  });

  const tasks: StudyTask[] = tSnap.docs.map((d) => {
    const data = d.data();
    const dayOfWeek = data.dayOfWeek ?? 'seg';
    const scheduledDate = resolveTaskScheduledDate({
      dayOfWeek,
      scheduledDate: typeof data.scheduledDate === 'string' ? data.scheduledDate : undefined,
    });
    return {
      id: d.id,
      title: String(data.title ?? ''),
      specialty: data.specialty,
      dayOfWeek,
      scheduledDate,
      durationMinutes: Number(data.durationMinutes ?? 60),
      completed: Boolean(data.completed),
    };
  });

  const studySessions: StudySession[] = sessSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        specialty: data.specialty,
        mode: data.mode ?? 'pomodoro',
        topic: String(data.topic ?? ''),
        durationSeconds: Number(data.durationSeconds ?? 0),
        studyDate: String(data.studyDate ?? getLocalDateString()),
      };
    })
    .filter((s) => s.durationSeconds >= 60)
    .sort((a, b) => b.studyDate.localeCompare(a.studyDate));

  return {
    profile,
    questions,
    customTopics,
    attempts,
    flashcards: remoteCards.length > 0 ? remoteCards : undefined,
    simulados,
    notes: notes.length > 0 ? notes : undefined,
    tasks: tasks.length > 0 ? tasks : undefined,
    studySessions: studySessions.length > 0 ? studySessions : undefined,
  };
}

export async function saveQuestionToFirestore(
  uid: string,
  question: MedicalQuestion,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/questions/${question.id}`;
  const ref = doc(db, 'users', uid, 'questions', question.id);
  const safeSubarea = resolveQuestionSubarea(question);
  try {
    const existsInCloud = !isNew && (await getDoc(ref)).exists();
    if (!existsInCloud) {
      await setDoc(ref, {
        ownerId: uid,
        institution: question.institution,
        year: question.year,
        specialty: question.specialty,
        subarea: safeSubarea,
        subtopic: question.subtopic,
        difficulty: question.difficulty,
        vignette: question.vignette,
        options: question.options,
        optionComments: question.optionComments,
        correctIndex: question.correctIndex,
        keyTakeaway: question.keyTakeaway,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        institution: question.institution,
        year: question.year,
        specialty: question.specialty,
        subarea: safeSubarea,
        subtopic: question.subtopic,
        difficulty: question.difficulty,
        vignette: question.vignette,
        options: question.options,
        optionComments: question.optionComments,
        correctIndex: question.correctIndex,
        keyTakeaway: question.keyTakeaway,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteQuestionFromFirestore(uid: string, questionId: string): Promise<void> {
  const path = `users/${uid}/questions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'questions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeSharedQuestionFields(question: MedicalQuestion) {
  const safeSubarea = resolveQuestionSubarea(question).trim() || 'Geral';
  const rawOptions = Array.isArray(question.options) ? question.options : [];
  const boundedOptions = rawOptions
    .slice(0, 5)
    .map((opt, idx) => {
      const cleaned = String(opt ?? '').trim();
      return (cleaned.length >= 1 ? cleaned : `Alternativa ${idx + 1}`).slice(0, 600);
    });
  while (boundedOptions.length < 4) {
    boundedOptions.push(`Alternativa ${boundedOptions.length + 1}`);
  }

  const rawComments = Array.isArray(question.optionComments) ? question.optionComments : [];
  const boundedComments = boundedOptions.map((_, idx) => {
    const cleaned = String(rawComments[idx] ?? '').trim();
    return (cleaned.length >= 3 ? cleaned : 'Sem comentário cadastrado.').slice(0, 1200);
  });

  const safeInstitution = (question.institution.trim().length >= 2
    ? question.institution.trim()
    : 'Banco Próprio'
  ).slice(0, 80);
  const safeSubtopic = (question.subtopic.trim().length >= 2
    ? question.subtopic.trim()
    : 'Revisão Geral'
  ).slice(0, 100);
  const safeVignette = (question.vignette.trim().length >= 10
    ? question.vignette.trim()
    : `${question.vignette.trim()} (enunciado clínico)`.trim()
  ).slice(0, 4000);
  const safeYear = Math.min(2035, Math.max(1990, Math.round(Number(question.year) || 2025)));
  const safeCorrectIndex = Math.min(
    boundedOptions.length - 1,
    Math.max(0, Math.round(Number(question.correctIndex) || 0)),
  );

  return {
    institution: safeInstitution,
    year: safeYear,
    specialty: question.specialty,
    subarea: (safeSubarea.length >= 2 ? safeSubarea : 'Geral').slice(0, 80),
    subtopic: safeSubtopic,
    difficulty: question.difficulty,
    vignette: safeVignette,
    options: boundedOptions,
    optionComments: boundedComments,
    correctIndex: safeCorrectIndex,
    keyTakeaway: String(question.keyTakeaway ?? '').trim().slice(0, 500),
  };
}

export function subscribeToSharedQuestions(
  onUpdate: (questions: MedicalQuestion[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const path = 'sharedQuestions';
  const liveQuery = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    limit(500),
  );

  return onSnapshot(
    liveQuery,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const data = d.data();
        const rawSubtopic = String(data.subtopic ?? '');
        const rawSubarea = String(data.subarea ?? '');
        const createdMs =
          data.createdAt && typeof data.createdAt.toMillis === 'function'
            ? Number(data.createdAt.toMillis())
            : 0;
        const question: MedicalQuestion = {
          id: d.id,
          institution: String(data.institution ?? ''),
          year: Number(data.year ?? 2025),
          specialty: data.specialty,
          subarea: resolveQuestionSubarea({ subarea: rawSubarea, subtopic: rawSubtopic }),
          subtopic: rawSubtopic,
          difficulty: data.difficulty ?? 'media',
          vignette: String(data.vignette ?? ''),
          options: Array.isArray(data.options) ? data.options.map(String) : [],
          optionComments: Array.isArray(data.optionComments) ? data.optionComments.map(String) : [],
          correctIndex: Number(data.correctIndex ?? 0),
          keyTakeaway: String(data.keyTakeaway ?? ''),
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
          isShared: true,
        };
        return { question, createdMs };
      });

      items.sort((a, b) => b.createdMs - a.createdMs || b.question.id.localeCompare(a.question.id));
      onUpdate(items.map((item) => item.question));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
  );
}

export async function saveSharedQuestionToFirestore(
  uid: string,
  question: MedicalQuestion,
  isNew: boolean,
): Promise<void> {
  const path = `sharedQuestions/${question.id}`;
  const ref = doc(db, 'sharedQuestions', question.id);
  const sanitized = sanitizeSharedQuestionFields(question);
  try {
    const existsInCloud = !isNew && (await getDoc(ref)).exists();
    if (!existsInCloud) {
      await setDoc(ref, {
        ownerId: uid,
        visibility: 'public',
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteSharedQuestionFromFirestore(questionId: string): Promise<void> {
  const path = `sharedQuestions/${questionId}`;
  try {
    await deleteDoc(doc(db, 'sharedQuestions', questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTopicBoxToFirestore(uid: string, box: CustomTopicBox): Promise<void> {
  const path = `users/${uid}/topicBoxes/${box.id}`;
  const ref = doc(db, 'users', uid, 'topicBoxes', box.id);
  try {
    await ensureParentProfileReady(uid);
    await setDoc(ref, {
      ownerId: uid,
      specialty: box.specialty,
      subarea: box.subarea,
      lessonTopic: box.lessonTopic,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTopicBoxFromFirestore(uid: string, boxId: string): Promise<void> {
  const path = `users/${uid}/topicBoxes/${boxId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'topicBoxes', boxId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeStudyTaskFields(task: StudyTask) {
  const trimmedTitle = String(task.title ?? '').replace(/\s+/g, ' ').trim();
  const safeTitle = (
    trimmedTitle.length >= 3
      ? trimmedTitle
      : `${trimmedTitle || 'Estudo'} (meta)`.trim()
  ).slice(0, 120);
  const safeDuration = Math.min(480, Math.max(15, Math.round(Number(task.durationMinutes) || 60)));
  const safeScheduledDate = resolveTaskScheduledDate(task);
  const safeSpecialty = VALID_SPECIALTY_IDS.has(task.specialty)
    ? task.specialty
    : 'clinica_medica';
  const safeDayOfWeek = getDayOfWeekFromDateString(safeScheduledDate);
  return {
    title: safeTitle,
    specialty: safeSpecialty,
    dayOfWeek: safeDayOfWeek,
    scheduledDate: safeScheduledDate,
    durationMinutes: safeDuration,
    completed: Boolean(task.completed),
  };
}

export async function saveAttemptToFirestore(
  uid: string,
  attempt: QuestionAttempt,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/questionAttempts/${attempt.questionId}`;
  const ref = doc(db, 'users', uid, 'questionAttempts', attempt.questionId);
  const wrongCount = attempt.wrongCount ?? (attempt.attemptsCount > 0 && !attempt.isCorrect ? 1 : 0);
  const createPayload = {
    ownerId: uid,
    questionId: attempt.questionId,
    specialty: attempt.specialty,
    selectedIndex: attempt.selectedIndex,
    isCorrect: attempt.isCorrect,
    flagged: attempt.flagged,
    attemptsCount: attempt.attemptsCount,
    wrongCount,
    answeredDate: attempt.answeredDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const updatePayload = {
    selectedIndex: attempt.selectedIndex,
    isCorrect: attempt.isCorrect,
    flagged: attempt.flagged,
    attemptsCount: attempt.attemptsCount,
    wrongCount,
    answeredDate: attempt.answeredDate,
    updatedAt: serverTimestamp(),
  };
  try {
    await ensureParentProfileReady(uid);
    const existsInCloud = !isNew && (await getDoc(ref)).exists();
    if (!existsInCloud) {
      await setDoc(ref, createPayload);
    } else {
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFlashcardToFirestore(
  uid: string,
  card: Flashcard,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/flashcards/${card.id}`;
  const ref = doc(db, 'users', uid, 'flashcards', card.id);
  const safeSubarea = resolveFlashcardSubarea(card);
  const createPayload = {
    ownerId: uid,
    cardId: card.id,
    front: card.front,
    back: card.back,
    specialty: card.specialty,
    subarea: safeSubarea,
    topic: card.topic,
    isCustom: card.isCustom,
    easeFactor: card.easeFactor,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
    nextReviewDate: card.nextReviewDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const updatePayload = {
    easeFactor: card.easeFactor,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
    nextReviewDate: card.nextReviewDate,
    subarea: safeSubarea,
    updatedAt: serverTimestamp(),
  };
  try {
    await ensureParentProfileReady(uid);
    const existsInCloud = !isNew && (await getDoc(ref)).exists();
    if (!existsInCloud) {
      await setDoc(ref, createPayload);
    } else {
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFlashcardFromFirestore(uid: string, cardId: string): Promise<void> {
  const path = `users/${uid}/flashcards/${cardId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'flashcards', cardId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSimuladoToFirestore(
  uid: string,
  simulado: SimuladoResult,
): Promise<void> {
  const path = `users/${uid}/simulados/${simulado.id}`;
  const ref = doc(db, 'users', uid, 'simulados', simulado.id);
  try {
    await ensureParentProfileReady(uid);
    await setDoc(ref, {
      ownerId: uid,
      title: simulado.title,
      specialtyFilter: simulado.specialtyFilter,
      totalQuestions: simulado.totalQuestions,
      correctCount: simulado.correctCount,
      unansweredCount: simulado.unansweredCount,
      accuracyPercent: simulado.accuracyPercent,
      timeLimitSeconds: simulado.timeLimitSeconds,
      durationSeconds: simulado.durationSeconds,
      areaTotals: simulado.areaTotals,
      areaCorrects: simulado.areaCorrects,
      status: 'completed',
      completedDate: simulado.completedDate,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveNoteToFirestore(
  uid: string,
  note: ClinicalNote,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/notes/${note.id}`;
  const ref = doc(db, 'users', uid, 'notes', note.id);
  const createPayload = {
    ownerId: uid,
    title: note.title,
    specialty: note.specialty,
    topic: note.topic,
    content: note.content,
    highYieldPearl: note.highYieldPearl,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const updatePayload = {
    title: note.title,
    specialty: note.specialty,
    topic: note.topic,
    content: note.content,
    highYieldPearl: note.highYieldPearl,
    updatedAt: serverTimestamp(),
  };
  try {
    await ensureParentProfileReady(uid);
    const existsInCloud = !isNew && (await getDoc(ref)).exists();
    if (!existsInCloud) {
      await setDoc(ref, createPayload);
    } else {
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteNoteFromFirestore(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStudyTaskToFirestore(
  uid: string,
  task: StudyTask,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/studyTasks/${task.id}`;
  const ref = doc(db, 'users', uid, 'studyTasks', task.id);
  const safe = sanitizeStudyTaskFields(task);
  const createPayload = {
    ownerId: uid,
    ...safe,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await ensureParentProfileReady(uid);
    const existsInCloud = !isNew && (await getDoc(ref)).exists();
    if (!existsInCloud) {
      await setDoc(ref, createPayload);
    } else {
      await updateDoc(ref, {
        completed: safe.completed,
        scheduledDate: safe.scheduledDate,
        dayOfWeek: safe.dayOfWeek,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudyTaskFromFirestore(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studyTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStudySessionToFirestore(
  uid: string,
  session: StudySession,
): Promise<void> {
  const path = `users/${uid}/studySessions/${session.id}`;
  const ref = doc(db, 'users', uid, 'studySessions', session.id);
  try {
    await ensureParentProfileReady(uid);
    await setDoc(ref, {
      ownerId: uid,
      specialty: session.specialty,
      mode: session.mode,
      topic: session.topic.slice(0, 100),
      durationSeconds: Math.min(43200, Math.max(60, Math.round(session.durationSeconds))),
      studyDate: session.studyDate,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStudySessionFromFirestore(
  uid: string,
  sessionId: string,
): Promise<void> {
  const path = `users/${uid}/studySessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studySessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

