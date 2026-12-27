import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClinicalNote, MedicalQuestion, StudySession } from '../types/study';
import {
  PLANNER_YEAR,
  aggregateStudyHoursAnalytics,
  buildFlashcardDraftFromQuestion,
  buildSpacedReviewTasks,
  calculateDashboardStudyHours,
  deduplicateSpacedReviewTasks,
  formatStudyDurationPtBr,
  isSpacedReviewTaskTitle,
  validateFlashcardInput,
  validateStudySessionInput,
  validateStudyTaskInput,
} from './studyEngine';
import {
  FLASHCARD_CSV_TEMPLATE,
  QUESTION_CSV_TEMPLATE,
  buildClinicalNotebookPrintHtml,
  buildErrorNotebookPrintHtml,
  mergeWorkspaces,
  parseCsvRows,
  parseFlashcardsFromSpreadsheetRows,
  parseQuestionsFromSpreadsheetRows,
  parseRawExamQuestionsText,
  parseRawFlashcardsText,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from './importExport';
import { DEFAULT_USER_PROFILE } from '../data/medicalBank';
import type { LocalWorkspaceState } from '../lib/studyStorage';

const SAMPLE_QUESTION: MedicalQuestion = {
  id: 'q-test-1',
  institution: 'ENARE',
  year: 2025,
  specialty: 'clinica_medica',
  subarea: 'Cardiologia',
  subtopic: 'Síndrome Coronariana Aguda',
  difficulty: 'media',
  vignette:
    'Paciente de 64 anos, hipertenso e diabético, chega ao pronto-socorro com dor torácica retroesternal em aperto há 50 minutos e supradesnivelamento de ST em V1-V4. Hospital possui serviço de hemodinâmica 24h. Qual a conduta imediata mais indicada?',
  options: [
    'Fibrinólise química imediata com tenecteplase',
    'Angioplastia coronariana primária com tempo porta-balão até 90 minutos',
    'Observação com troponina seriada em 6 horas',
    'Alta com ácido acetilsalicílico e retorno ambulatorial',
  ],
  optionComments: [
    'Incorreta: com hemodinâmica disponível, ICP primária é superior.',
    'Correta: IAMCSST em centro com hemodinâmica exige ICP primária em até 90 min.',
    'Incorreta: supra de ST dispensa aguardar troponina para reperfusão.',
    'Incorreta: emergência cardiovascular com alto risco de óbito.',
  ],
  correctIndex: 1,
  keyTakeaway: 'IAMCSST em hospital com hemodinâmica -> ICP primária em até 90 min.',
};

test('buildFlashcardDraftFromQuestion preserves specialty, subarea, topic and passes validation', () => {
  const draft = buildFlashcardDraftFromQuestion(SAMPLE_QUESTION);
  assert.equal(draft.specialty, 'clinica_medica');
  assert.equal(draft.subarea, 'Cardiologia');
  assert.equal(draft.topic, 'Síndrome Coronariana Aguda');
  assert.ok(draft.front.includes('ENARE 2025'));
  assert.ok(draft.back.includes('Gabarito (B)'));
  assert.ok(draft.back.includes('ICP primária'));
  assert.equal(validateFlashcardInput(draft), null);
});

test('buildFlashcardDraftFromQuestion clamps oversized vignette and comments cleanly', () => {
  const longQ: MedicalQuestion = {
    ...SAMPLE_QUESTION,
    vignette: 'A'.repeat(1200),
    optionComments: ['x', 'B'.repeat(1500), 'x', 'x'],
    keyTakeaway: 'C'.repeat(400),
  };
  const draft = buildFlashcardDraftFromQuestion(longQ);
  assert.ok(draft.front.length <= 400);
  assert.ok(draft.back.length <= 1000);
  assert.equal(validateFlashcardInput(draft), null);
});

test('study hours formatting, validation, and specialty/monthly aggregation', () => {
  assert.equal(formatStudyDurationPtBr(0), '0 min');
  assert.equal(formatStudyDurationPtBr(45 * 60), '45 min');
  assert.equal(formatStudyDurationPtBr(90 * 60), '1h 30min');
  assert.equal(formatStudyDurationPtBr(120 * 60), '2h');

  assert.notEqual(
    validateStudySessionInput({
      specialty: 'clinica_medica',
      mode: 'pomodoro',
      durationSeconds: 30,
      topic: 'Cardio',
      studyDate: '2026-12-27',
    }),
    null,
  );
  assert.equal(
    validateStudySessionInput({
      specialty: 'clinica_medica',
      mode: 'pomodoro',
      durationSeconds: 1500,
      topic: 'Cardio',
      studyDate: '2026-12-27',
    }),
    null,
  );

  const sessions: StudySession[] = [
    {
      id: 's1',
      specialty: 'clinica_medica',
      mode: 'pomodoro',
      topic: 'IAM',
      durationSeconds: 3600,
      studyDate: '2026-12-20',
    },
    {
      id: 's2',
      specialty: 'cirurgia_geral',
      mode: 'cronometro',
      topic: 'ATLS',
      durationSeconds: 1800,
      studyDate: '2026-12-21',
    },
    {
      id: 's3',
      specialty: 'pediatria',
      mode: 'manual',
      topic: 'PNI',
      durationSeconds: 1800,
      studyDate: '2027-01-05',
    },
  ];

  const agg2026 = aggregateStudyHoursAnalytics(sessions, { year: 2026 });
  assert.equal(agg2026.totalSeconds, 5400);
  assert.equal(agg2026.sessionCount, 2);
  assert.equal(agg2026.bySpecialtyMap.clinica_medica.sharePercent, 67);
  assert.equal(agg2026.bySpecialtyMap.cirurgia_geral.sharePercent, 33);
  assert.equal(agg2026.byMonthSeconds[11], 5400); // December index 11
  assert.equal(agg2026.byYearSeconds[2027], 1800);
});

test('buildSpacedReviewTasks creates valid 1/7/15/30-day review schedule in Cronograma 2027', () => {
  const tasks = buildSpacedReviewTasks({
    topic: 'Síndrome Coronariana Aguda',
    specialty: 'clinica_medica',
    baseDate: '2027-03-10',
    durationMinutes: 30,
  });
  assert.equal(tasks.length, 4);
  assert.deepEqual(
    tasks.map((t) => t.scheduledDate),
    ['2027-03-11', '2027-03-17', '2027-03-25', '2027-04-09'],
  );
  assert.ok(tasks[0].title.startsWith('Revisão 1d:'));
  assert.ok(tasks[3].title.startsWith('Revisão 30d:'));
  for (const t of tasks) {
    assert.equal(validateStudyTaskInput(t), null);
    assert.ok(t.scheduledDate.startsWith(`${PLANNER_YEAR}-`));
  }

  // Clamps end-of-year overflow to 2027-12-31
  const lateYearTasks = buildSpacedReviewTasks({
    topic: 'Sepse',
    specialty: 'clinica_medica',
    baseDate: '2027-12-20',
  });
  assert.equal(lateYearTasks[3].scheduledDate, '2027-12-31');
  assert.equal(validateStudyTaskInput(lateYearTasks[3]), null);
});

test('parseRawExamQuestionsText parses multi-question pasted exam text cleanly', () => {
  const raw = `
Questão 1. Homem de 55 anos com dor torácica em aperto há 1h e supra de ST anterior. Qual a melhor conduta em hospital com hemodinâmica?
A) Fibrinólise química imediata
B) Angioplastia primária em até 90 min
C) Alta com AAS
D) Observação em enfermaria
Gabarito: B
Ponto-chave: Porta-balão <= 90 minutos.

Questão 2. Gestante com 32 semanas apresenta PA 170x110 mmHg e convulsão tônico-clônica generalizada. Qual a droga de escolha?
A) Fenitoína IV
B) Diazepam IV
C) Sulfato de magnésio
D) Midazolam IM
Resposta: C
  `;

  const result = parseRawExamQuestionsText(raw, {
    institution: 'ENARE',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Cardiologia',
    subtopic: 'Urgências',
    difficulty: 'media',
  });

  assert.equal(result.error, null);
  assert.equal(result.questions.length, 2);
  assert.equal(result.questions[0].correctIndex, 1);
  assert.equal(result.questions[1].correctIndex, 2);
  assert.equal(result.questions[0].keyTakeaway, 'Porta-balão <= 90 minutos.');
});

test('CSV parsing works for both questions and flashcards templates', () => {
  const qRows = parseCsvRows(QUESTION_CSV_TEMPLATE);
  const qParsed = parseQuestionsFromSpreadsheetRows(qRows, {
    institution: 'ENARE',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Geral',
    subtopic: 'Geral',
    difficulty: 'media',
  });
  assert.equal(qParsed.error, null);
  assert.equal(qParsed.questions.length, 1);
  assert.equal(qParsed.questions[0].correctIndex, 1);

  const fRows = parseCsvRows(FLASHCARD_CSV_TEMPLATE);
  const fParsed = parseFlashcardsFromSpreadsheetRows(fRows, {
    specialty: 'clinica_medica',
    subarea: 'Geral',
    topic: 'Revisão',
  });
  assert.equal(fParsed.error, null);
  assert.equal(fParsed.flashcards.length, 2);
  assert.equal(fParsed.flashcards[1].specialty, 'ginecologia_obstetricia');
});

test('parseRawFlashcardsText supports semicolon and P:/R: block styles', () => {
  const lineRes = parseRawFlashcardsText(
    'Qual a droga de escolha na eclâmpsia? ; Sulfato de magnésio\nTempo porta-balão no IAMCSST? ; Até 90 minutos',
    { specialty: 'clinica_medica', subarea: 'Cardiologia', topic: 'Emergências' },
  );
  assert.equal(lineRes.error, null);
  assert.equal(lineRes.flashcards.length, 2);

  const prRes = parseRawFlashcardsText(
    'P: Qual a tríade de Cushing?\nR: Hipertensão, bradicardia e bradipneia.\nP: Conduta inicial no pneumotórax hipertensivo?\nR: Toracocentese de alívio imediata.',
    { specialty: 'cirurgia_geral', subarea: 'Trauma', topic: 'ATLS' },
  );
  assert.equal(prRes.error, null);
  assert.equal(prRes.flashcards.length, 2);
});

test('workspace backup serialize, restore, merge, and XSS-safe PDF HTML generation', () => {
  const ws: LocalWorkspaceState = {
    profile: { ...DEFAULT_USER_PROFILE },
    questions: [SAMPLE_QUESTION],
    customTopics: [],
    attempts: {
      'q-test-1': {
        questionId: 'q-test-1',
        specialty: 'clinica_medica',
        selectedIndex: 0,
        isCorrect: false,
        flagged: false,
        attemptsCount: 1,
        wrongCount: 1,
        answeredDate: '2026-12-27',
      },
    },
    questionActivityDates: ['2026-12-27'],
    activityLog: [],
    flashcards: [],
    simulados: [],
    notes: [
      {
        id: 'n1',
        title: 'Sepse <script>alert(1)</script>',
        specialty: 'clinica_medica',
        topic: 'Infectologia',
        content: 'Antibiótico em até 1 hora + cristalóide 30 mL/kg.',
        highYieldPearl: 'Lactato > 2 mmol/L',
        updatedDate: '2026-12-27',
      },
    ],
    tasks: [],
    studySessions: [
      {
        id: 'ss-1',
        specialty: 'clinica_medica',
        mode: 'pomodoro',
        topic: 'Cardiologia',
        durationSeconds: 1500,
        studyDate: '2026-12-27',
      },
    ],
    demoContentCleared: true,
  };

  const json = serializeWorkspaceBackup(ws);
  const restored = parseWorkspaceBackup(json, DEFAULT_USER_PROFILE);
  assert.equal(restored.error, null);
  assert.ok(restored.workspace);
  assert.equal(restored.workspace.questions.length, 1);
  assert.equal(restored.workspace.studySessions.length, 1);

  const merged = mergeWorkspaces(ws, { ...ws, notes: [] });
  assert.equal(merged.notes.length, 1);

  const noteHtml = buildClinicalNotebookPrintHtml(ws.notes as ClinicalNote[]);
  assert.ok(!noteHtml.includes('<script>alert(1)</script>'));
  assert.ok(noteHtml.includes('&lt;script&gt;'));

  const errorHtml = buildErrorNotebookPrintHtml(ws.questions, ws.attempts);
  assert.ok(errorHtml.includes('Caderno de Erros'));
  assert.ok(errorHtml.includes('ENARE 2025'));
});

test('deduplicateSpacedReviewTasks prevents duplicate review scheduling and detects review titles', () => {
  assert.equal(isSpacedReviewTaskTitle('Revisão 1d: Cardiologia'), true);
  assert.equal(isSpacedReviewTaskTitle('Revisão 30d: ATLS'), true);
  assert.equal(isSpacedReviewTaskTitle('Aula de Cardiologia'), false);

  const candidates = buildSpacedReviewTasks({
    topic: 'Síndrome Coronariana Aguda',
    specialty: 'clinica_medica',
    baseDate: '2027-04-01',
    durationMinutes: 30,
  });
  const existing = candidates.slice(0, 2).map((c, idx) => ({
    ...c,
    id: `existing-${idx}`,
    completed: false,
  }));

  const deduped = deduplicateSpacedReviewTasks(existing, candidates);
  assert.equal(deduped.length, 2);
  assert.deepEqual(
    deduped.map((t) => t.scheduledDate),
    ['2027-04-16', '2027-05-01'],
  );
});

test('calculateDashboardStudyHours summarizes today, week, and month study seconds accurately', () => {
  const sessions: StudySession[] = [
    {
      id: 'd1',
      specialty: 'clinica_medica',
      mode: 'pomodoro',
      topic: 'Cardio',
      durationSeconds: 1800,
      studyDate: '2026-12-27',
    },
    {
      id: 'd2',
      specialty: 'pediatria',
      mode: 'cronometro',
      topic: 'PNI',
      durationSeconds: 1200,
      studyDate: '2026-12-23',
    },
    {
      id: 'd3',
      specialty: 'cirurgia_geral',
      mode: 'manual',
      topic: 'Trauma',
      durationSeconds: 3600,
      studyDate: '2026-12-05',
    },
  ];
  // 2026-12-27 is Sunday -> week is 2026-12-21..2026-12-27
  const summary = calculateDashboardStudyHours(sessions, '2026-12-27');
  assert.equal(summary.todaySeconds, 1800);
  assert.equal(summary.weekSeconds, 3000);
  assert.equal(summary.monthSeconds, 6600);
});

test('parseRawExamQuestionsText supports trailing multi-question answer key footer', () => {
  const raw = `
Questão 1. Paciente de 60 anos com dor torácica em aperto e supra de ST em DII, DIII e aVF. Qual artéria mais provável?
A) Descendente anterior
B) Coronária direita
C) Circunflexa proximal
D) Tronco de coronária esquerda

Questão 2. Lactente de 4 meses com sibilos e tiragem subcostal após pródromo viral. Conduta inicial na emergência?
A) Corticoide sistêmico de rotina
B) Salbutamol endovenoso
C) Suporte com oxigenioterapia se hipoxemia e hidratação
D) Antibioticoterapia empírica imediata

Gabarito Oficial: 1-B, 2-C
  `;

  const parsed = parseRawExamQuestionsText(raw, {
    institution: 'ENARE',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Geral',
    subtopic: 'Geral',
    difficulty: 'media',
  });
  assert.equal(parsed.error, null);
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.questions[0].correctIndex, 1);
  assert.equal(parsed.questions[1].correctIndex, 2);
});
