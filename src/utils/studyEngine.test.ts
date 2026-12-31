import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLANNER_YEAR,
  addDaysToDateString,
  buildBankHierarchy,
  buildCalendarMonthGrid,
  buildErrorNotebookSummary,
  buildFlashcardHierarchy,
  buildHiddenFlashcardAreaKey,
  buildHiddenFlashcardLessonKey,
  buildHiddenFlashcardSubareaKey,
  buildQuestionsChartSeries,
  buildSimuladoQuestions,
  buildYearlyPerformanceAnalytics,
  calculateDashboardPeriodStats,
  calculateMonthStudyProgress,
  calculateNextSM2Review,
  calculateOverallStats,
  calculateQuestionStreak,
  calculateSpecialtyStats,
  calculateWeeklyStudyProgress,
  canUserManageQuestion,
  collectDeletableFlashcardItems,
  collectDeletableItemsForBox,
  daysUntilDate,
  filterQuestions,
  formatDateLongPtBr,
  formatDurationMMSS,
  formatIntervalLabel,
  getAvailableInstitutions,
  getAvailableYears,
  getDayOfWeekFromDateString,
  getFlashcardLessonTopicsForSubarea,
  getFlashcardSubareasForSpecialty,
  getLessonTopicsForSubarea,
  getSubareasForSpecialty,
  getUnpublishedLocalQuestions,
  getWeakestSpecialty,
  getWeekBoundsForDate,
  gradeSimulado,
  isCardDue,
  isQuestionMasteredError,
  isQuestionPendingError,
  isValidCalendarDateForYear,
  mergeSharedAndLocalQuestions,
  parseImportedQuestionsJson,
  resolveFlashcardSubarea,
  validateAuthCredentials,
  validateFlashcardInput,
  validateNoteInput,
  validateQuestionInput,
  validateStudyTaskInput,
  validateTopicBoxInput,
} from './studyEngine';
import type {
  CustomTopicBox,
  Flashcard,
  MedicalQuestion,
  QuestionAttempt,
  SimuladoResult,
  StudyActivityEntry,
  StudyTask,
} from '../types/study';

const SAMPLE_QUESTIONS: MedicalQuestion[] = [
  {
    id: 'q-cm-1',
    institution: 'USP-SP',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Cardiologia',
    subtopic: 'Síndrome Coronariana Aguda (IAM)',
    difficulty: 'media',
    vignette: 'Paciente com dor torácica típica e supra de ST em V1-V4 em hospital com hemodinâmica.',
    options: ['Trombólise imediata', 'Angioplastia primária', 'Alta hospitalar', 'Teste ergométrico'],
    optionComments: [
      'Incorreta: trombólise só é preferida se não houver ICP em tempo hábil.',
      'Correta: ICP primária é o padrão-ouro se tempo porta-balão <= 90 min.',
      'Incorreta: IAMCSST é emergência médica com alto risco de óbito.',
      'Incorreta: teste ergométrico é contraindicado na síndrome coronariana aguda.',
    ],
    correctIndex: 1,
    keyTakeaway: 'IAMCSST: ICP primária <= 90 min.',
  },
  {
    id: 'q-cg-1',
    institution: 'ENARE',
    year: 2025,
    specialty: 'cirurgia_geral',
    subarea: 'Trauma e ATLS',
    subtopic: 'Trauma Torácico',
    difficulty: 'alta',
    vignette: 'Politrauma com turgência jugular, hipotensão e murmúrio abolido à direita.',
    options: ['Descompressão torácica imediata', 'TC de tórax', 'Laparotomia', 'Observação'],
    optionComments: [
      'Correta: pneumotórax hipertensivo tem diagnóstico clínico e tratamento imediato.',
      'Incorreta: não se atrasa descompressão para exames de imagem.',
      'Incorreta: o choque obstrutivo é de origem torácica.',
      'Incorreta: conduta expectante leva a parada cardiorrespiratória.',
    ],
    correctIndex: 0,
    keyTakeaway: 'Pneumotórax hipertensivo nunca espera radiografia.',
  },
  {
    id: 'q-go-1',
    institution: 'UNIFESP',
    year: 2024,
    specialty: 'ginecologia_obstetricia',
    subarea: 'Obstetrícia de Alto Risco',
    subtopic: 'Pré-Eclâmpsia, Eclâmpsia e Síndrome HELLP',
    difficulty: 'media',
    vignette: 'Gestante 34 semanas com PA 160x110 e cefaleia intensa.',
    options: ['Metildopa oral', 'Sulfato de magnésio + hidralazina', 'Repouso domiciliar', 'Enalapril'],
    optionComments: [
      'Incorreta: metildopa não controla crise hipertensiva aguda.',
      'Correta: iminência de eclâmpsia exige MgSO4 e controle pressórico agudo.',
      'Incorreta: quadro grave exige internação imediata.',
      'Incorreta: IECA é teratogênico e contraindicado na gestação.',
    ],
    correctIndex: 1,
    keyTakeaway: 'Sulfato de magnésio previne eclâmpsia.',
  },
  {
    id: 'q-ped-1',
    institution: 'SUS-SP',
    year: 2025,
    specialty: 'pediatria',
    subarea: 'Neonatologia',
    subtopic: 'Reanimação Neonatal (SBP)',
    difficulty: 'baixa',
    vignette: 'RN termo sem chorar e hipotônico ao nascimento após passos iniciais.',
    options: ['VPP em ar ambiente', 'Adrenalina imediata', 'Massagem cardíaca', 'Observação'],
    optionComments: [
      'Correta: VPP em FiO2 21% é o passo mais importante para RN >= 34 semanas.',
      'Incorreta: adrenalina só é usada se FC < 60 após VPP e massagem.',
      'Incorreta: massagem só entra se FC < 60 após VPP eficaz.',
      'Incorreta: RN em apneia precisa de suporte ventilatório imediato.',
    ],
    correctIndex: 0,
    keyTakeaway: 'VPP é o passo mais importante na reanimação neonatal.',
  },
  {
    id: 'q-prev-1',
    institution: 'ENARE',
    year: 2024,
    specialty: 'preventiva',
    subarea: 'Epidemiologia e Bioestatística',
    subtopic: 'Estudos Epidemiológicos (Coorte, Caso-Controle, Ensaios)',
    difficulty: 'media',
    vignette: 'Estudo que acompanha expostos e não expostos ao longo do tempo.',
    options: ['Transversal', 'Caso-controle', 'Coorte', 'Ecológico'],
    optionComments: [
      'Incorreta: transversal avalia prevalência em um único momento.',
      'Incorreta: caso-controle parte do desfecho e olha para o passado.',
      'Correta: coorte acompanha expostos e não expostos medindo incidência e RR.',
      'Incorreta: ecológico analisa dados agregados populacionais.',
    ],
    correctIndex: 2,
    keyTakeaway: 'Coorte mede incidência e risco relativo.',
  },
];

test('SM-2 spaced repetition schedules intervals accurately for all 4 ratings', () => {
  const baseCard = { easeFactor: 2.5, intervalDays: 0, repetitions: 0 };

  const again = calculateNextSM2Review(baseCard, 1, '2026-05-01');
  assert.equal(again.repetitions, 0);
  assert.equal(again.intervalDays, 1);
  assert.equal(again.easeFactor, 2.3);
  assert.equal(again.nextReviewDate, '2026-05-02');

  const good1 = calculateNextSM2Review(baseCard, 3, '2026-05-01');
  assert.equal(good1.intervalDays, 1);
  const good2 = calculateNextSM2Review(good1, 3, '2026-05-02');
  assert.equal(good2.intervalDays, 6);
  const good3 = calculateNextSM2Review(good2, 3, '2026-05-08');
  assert.equal(good3.intervalDays, 15);

  const easy = calculateNextSM2Review(baseCard, 4, '2026-05-01');
  assert.equal(easy.intervalDays, 4);
  assert.equal(easy.easeFactor, 2.65);
});

test('date helpers and time formatting behave deterministically', () => {
  assert.equal(addDaysToDateString('2026-05-30', 3), '2026-06-02');
  assert.equal(daysUntilDate('2026-11-15', '2026-11-01'), 14);
  assert.equal(isCardDue({ nextReviewDate: '2026-05-01' }, '2026-05-01'), true);
  assert.equal(isCardDue({ nextReviewDate: '2026-05-02' }, '2026-05-01'), false);
  assert.equal(formatIntervalLabel(6), '6 dias');
  assert.equal(formatDurationMMSS(125), '02:05');
  assert.equal(formatDurationMMSS(3665), '01:01:05');
});

test('filtering by specialty, year, and institution works accurately', () => {
  assert.deepEqual(getAvailableYears(SAMPLE_QUESTIONS), [2025, 2024]);
  assert.deepEqual(getAvailableInstitutions(SAMPLE_QUESTIONS), ['ENARE', 'SUS-SP', 'UNIFESP', 'USP-SP']);

  const byInstitutionAndYear = filterQuestions(SAMPLE_QUESTIONS, {}, {
    specialty: 'todas',
    year: 2025,
    institution: 'ENARE',
    status: 'todas',
    difficulty: 'todas',
    searchQuery: '',
  });
  assert.equal(byInstitutionAndYear.length, 1);
  assert.equal(byInstitutionAndYear[0].id, 'q-cg-1');

  const bySpecialty = filterQuestions(SAMPLE_QUESTIONS, {}, {
    specialty: 'pediatria',
    year: 'todos',
    institution: 'todas',
    status: 'todas',
    difficulty: 'todas',
    searchQuery: '',
  });
  assert.equal(bySpecialty.length, 1);
  assert.equal(bySpecialty[0].id, 'q-ped-1');
});

test('simulado builder and per-specialty grading report work accurately', () => {
  const simQuestions = buildSimuladoQuestions(SAMPLE_QUESTIONS, {
    specialtyFilter: 'todas',
    yearFilter: 'todos',
    institutionFilter: 'todas',
    count: 5,
  });
  assert.equal(simQuestions.length, 5);

  const graded = gradeSimulado(simQuestions, {
    'q-cm-1': 1,
    'q-cg-1': 0,
    'q-go-1': 0, // wrong
    'q-ped-1': 0,
    // q-prev-1 unanswered
  });
  assert.equal(graded.correctCount, 3);
  assert.equal(graded.incorrectCount, 1);
  assert.equal(graded.unansweredCount, 1);
  assert.equal(graded.accuracyPercent, 60);
  assert.equal(graded.breakdown.length, 5);

  const goReport = graded.breakdown.find((b) => b.specialty === 'ginecologia_obstetricia');
  assert.equal(goReport?.incorrect, 1);
  assert.equal(goReport?.tier, 'prioridade');

  const cmReport = graded.breakdown.find((b) => b.specialty === 'clinica_medica');
  assert.equal(cmReport?.correct, 1);
  assert.equal(cmReport?.tier, 'forte');
});

test('question validation and JSON batch importer reject invalid inputs and accept valid ones', () => {
  const missingCommentsErr = validateQuestionInput({
    institution: 'USP-SP',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Cardiologia',
    subtopic: 'Síndrome Coronariana Aguda',
    difficulty: 'media',
    vignette: 'Paciente de 60 anos com dor torácica típica.',
    options: ['A', 'B', 'C', 'D'],
    optionComments: ['Comentário A', '', 'Comentário C', 'Comentário D'],
    correctIndex: 0,
    keyTakeaway: '',
  });
  assert.notEqual(missingCommentsErr, null);

  const validJson = JSON.stringify([
    {
      institution: 'ENARE',
      year: 2025,
      specialty: 'clinica_medica',
      subarea: 'Nefrologia',
      subtopic: 'Distúrbios do Sódio e do Potássio',
      difficulty: 'media',
      vignette: 'Homem de 70 anos com DRC e K+ de 7,3 com alargamento de QRS.',
      options: ['Gluconato de cálcio', 'Dieta', 'Alta', 'Aguardar'],
      optionComments: [
        'Correta: estabiliza membrana miocárdica imediatamente.',
        'Incorreta: não atua na emergência elétrica.',
        'Incorreta: risco iminente de FV.',
        'Incorreta: conduta expectante é fatal.',
      ],
      correctIndex: 0,
      keyTakeaway: 'Alteração de ECG na hipercalemia: cálcio IV primeiro.',
    },
    {
      institution: 'USP-SP',
      year: 2024,
      specialty: 'clinica_medica',
      subtopic: 'Neurologia · AVC Isquêmico',
      difficulty: 'media',
      vignette: 'Paciente com hemiparesia súbita há 2 horas e TC de crânio sem sangramento.',
      options: ['Alteplase IV', 'AAS apenas', 'Alta', 'Observação'],
      optionComments: [
        'Correta: dentro da janela de 4,5h sem contraindicações indica trombólise.',
        'Incorreta: não substitui reperfusão na janela.',
        'Incorreta: emergência neurológica.',
        'Incorreta: atrasa tratamento tempo-dependente.',
      ],
      correctIndex: 0,
      keyTakeaway: 'Janela de trombólise no AVCi: até 4,5 horas.',
    },
  ]);

  const parsed = parseImportedQuestionsJson(validJson);
  assert.equal(parsed.error, null);
  assert.equal(parsed.questions.length, 2);
  assert.equal(parsed.questions[0].subarea, 'Nefrologia');
  assert.equal(parsed.questions[1].subarea, 'Neurologia');
  assert.equal(parsed.questions[1].subtopic, 'AVC Isquêmico');

  const badJson = parseImportedQuestionsJson('{ invalid json');
  assert.notEqual(badJson.error, null);
});

test('3-level bank hierarchy merges curriculum, custom boxes, and questions with accurate counts', () => {
  const customBoxes: CustomTopicBox[] = [
    { id: 'box-1', specialty: 'clinica_medica', subarea: 'Geriatria', lessonTopic: '' },
    {
      id: 'box-2',
      specialty: 'clinica_medica',
      subarea: 'Geriatria',
      lessonTopic: 'Quedas e Fragilidade no Idoso',
    },
  ];
  const attempts: Record<string, QuestionAttempt> = {
    'q-cm-1': {
      questionId: 'q-cm-1',
      specialty: 'clinica_medica',
      selectedIndex: 1,
      isCorrect: true,
      flagged: false,
      attemptsCount: 1,
      wrongCount: 0,
      answeredDate: '2026-05-01',
    },
  };

  const tree = buildBankHierarchy(SAMPLE_QUESTIONS, attempts, customBoxes);
  assert.equal(tree.length, 5);

  const cm = tree.find((a) => a.specialty === 'clinica_medica');
  assert.ok(cm);
  assert.equal(cm.totalQuestions, 1);
  assert.equal(cm.accuracyPercent, 100);

  const cardio = cm.subareas.find((s) => s.name === 'Cardiologia');
  assert.ok(cardio);
  assert.equal(cardio.totalQuestions, 1);
  assert.equal(cardio.accuracyPercent, 100);

  const geriatria = cm.subareas.find((s) => s.name === 'Geriatria');
  assert.ok(geriatria);
  assert.equal(geriatria.isCustom, true);
  assert.equal(geriatria.lessonTopics.length, 1);
  assert.equal(geriatria.lessonTopics[0].name, 'Quedas e Fragilidade no Idoso');

  // Filtering by subarea + subtopic
  const filteredCardio = filterQuestions(SAMPLE_QUESTIONS, attempts, {
    specialty: 'clinica_medica',
    subarea: 'cardiologia',
    subtopic: 'Sindrome Coronariana Aguda (IAM)',
    year: 'todos',
    institution: 'todas',
    status: 'todas',
    difficulty: 'todas',
    searchQuery: '',
  });
  assert.equal(filteredCardio.length, 1);
  assert.equal(filteredCardio[0].id, 'q-cm-1');

  assert.ok(getSubareasForSpecialty('clinica_medica', SAMPLE_QUESTIONS, customBoxes).includes('Geriatria'));
  assert.ok(
    getLessonTopicsForSubarea('clinica_medica', 'Geriatria', SAMPLE_QUESTIONS, customBoxes).includes(
      'Quedas e Fragilidade no Idoso',
    ),
  );

  assert.notEqual(
    validateTopicBoxInput({ specialty: 'clinica_medica', subarea: 'A', lessonTopic: '' }),
    null,
  );
  assert.notEqual(
    validateTopicBoxInput({
      specialty: 'clinica_medica',
      subarea: 'Cardiologia',
      lessonTopic: '',
      requireLessonTopic: true,
    }),
    null,
  );
  assert.equal(
    validateTopicBoxInput({
      specialty: 'clinica_medica',
      subarea: 'Cardiologia',
      lessonTopic: 'Pericardites',
      requireLessonTopic: true,
    }),
    null,
  );
});

test('stats, weakest specialty, weekly progress and validators work as expected', () => {
  const attempts: Record<string, QuestionAttempt> = {
    'q-cm-1': {
      questionId: 'q-cm-1',
      specialty: 'clinica_medica',
      selectedIndex: 1,
      isCorrect: true,
      flagged: false,
      attemptsCount: 1,
      wrongCount: 0,
      answeredDate: '2026-05-01',
    },
    'q-cg-1': {
      questionId: 'q-cg-1',
      specialty: 'cirurgia_geral',
      selectedIndex: 2,
      isCorrect: false,
      flagged: true,
      attemptsCount: 1,
      wrongCount: 1,
      answeredDate: '2026-05-01',
    },
  };

  const overall = calculateOverallStats(SAMPLE_QUESTIONS, attempts, '2026-05-01');
  assert.equal(overall.totalAnswered, 2);
  assert.equal(overall.accuracyPercent, 50);

  const specStats = calculateSpecialtyStats(SAMPLE_QUESTIONS, attempts);
  assert.equal(getWeakestSpecialty(specStats)?.specialty, 'cirurgia_geral');

  const tasks: StudyTask[] = [
    {
      id: 't1',
      title: 'IAMCSST',
      specialty: 'clinica_medica',
      dayOfWeek: 'seg',
      scheduledDate: '2027-01-04',
      durationMinutes: 60,
      completed: true,
    },
    {
      id: 't2',
      title: 'Trauma ATLS',
      specialty: 'cirurgia_geral',
      dayOfWeek: 'ter',
      scheduledDate: '2027-01-05',
      durationMinutes: 90,
      completed: false,
    },
  ];
  assert.equal(calculateWeeklyStudyProgress(tasks).completionPercent, 50);

  assert.notEqual(validateFlashcardInput({ front: '', back: 'ok', topic: 'Cardio' }), null);
  assert.notEqual(validateNoteInput({ title: 'A', topic: 'Cardio', content: 'Conteúdo válido', highYieldPearl: '' }), null);
  assert.notEqual(validateStudyTaskInput({ title: 'Bloco', durationMinutes: 5 }), null);
});

test('error notebook separates missed questions by area, tracks mastered retries, and ignores unanswered flags', () => {
  const attempts: Record<string, QuestionAttempt> = {
    // Missed in Clinica Medica (pending)
    'q-cm-1': {
      questionId: 'q-cm-1',
      specialty: 'clinica_medica',
      selectedIndex: 0,
      isCorrect: false,
      flagged: false,
      attemptsCount: 1,
      wrongCount: 1,
      answeredDate: '2026-05-10',
    },
    // Previously missed in Cirurgia Geral, now redone correctly (mastered)
    'q-cg-1': {
      questionId: 'q-cg-1',
      specialty: 'cirurgia_geral',
      selectedIndex: 0,
      isCorrect: true,
      flagged: false,
      attemptsCount: 2,
      wrongCount: 1,
      answeredDate: '2026-05-11',
    },
    // Flagged without answering in GO (must NOT count as error or answered)
    'q-go-1': {
      questionId: 'q-go-1',
      specialty: 'ginecologia_obstetricia',
      selectedIndex: -1,
      isCorrect: false,
      flagged: true,
      attemptsCount: 0,
      wrongCount: 0,
      answeredDate: '2026-05-11',
    },
    // Answered right on first try in Pediatria (never in error notebook)
    'q-ped-1': {
      questionId: 'q-ped-1',
      specialty: 'pediatria',
      selectedIndex: 0,
      isCorrect: true,
      flagged: false,
      attemptsCount: 1,
      wrongCount: 0,
      answeredDate: '2026-05-11',
    },
  };

  assert.equal(isQuestionPendingError(attempts['q-cm-1']), true);
  assert.equal(isQuestionPendingError(attempts['q-go-1']), false);
  assert.equal(isQuestionMasteredError(attempts['q-cg-1']), true);
  assert.equal(isQuestionMasteredError(attempts['q-ped-1']), false);

  const summary = buildErrorNotebookSummary(SAMPLE_QUESTIONS, attempts);
  assert.equal(summary.areas.length, 5);
  assert.equal(summary.totalPending, 1);
  assert.equal(summary.totalMastered, 1);
  assert.equal(summary.totalEverMissed, 2);
  assert.equal(summary.recoveryPercent, 50);
  assert.equal(summary.worstArea?.specialty, 'clinica_medica');

  const cm = summary.areas.find((a) => a.specialty === 'clinica_medica');
  assert.equal(cm?.pendingCount, 1);
  assert.deepEqual(cm?.affectedSubareas, ['Cardiologia']);

  const cg = summary.areas.find((a) => a.specialty === 'cirurgia_geral');
  assert.equal(cg?.pendingCount, 0);
  assert.equal(cg?.masteredCount, 1);
  assert.equal(cg?.recoveryPercent, 100);

  const go = summary.areas.find((a) => a.specialty === 'ginecologia_obstetricia');
  assert.equal(go?.pendingCount, 0);
  assert.equal(go?.totalEverMissed, 0);
});

test('2027 calendar grid, weekday mapping, monthly progress and date validation are accurate', () => {
  assert.equal(PLANNER_YEAR, 2027);
  // Jan 1, 2027 is a Friday (sexta-feira); Dec 31, 2027 is a Friday
  assert.equal(getDayOfWeekFromDateString('2027-01-01'), 'sex');
  assert.equal(getDayOfWeekFromDateString('2027-12-31'), 'sex');
  assert.equal(formatDateLongPtBr('2027-01-01'), '1 de janeiro de 2027 (sexta-feira)');

  // 2027 is not a leap year: Feb has 28 days
  const febGrid = buildCalendarMonthGrid(2027, 1);
  const febDays = febGrid.filter((c) => c.isCurrentMonth);
  assert.equal(febDays.length, 28);
  assert.equal(febGrid.length % 7, 0);
  assert.equal(isValidCalendarDateForYear('2027-02-28', 2027), true);
  assert.equal(isValidCalendarDateForYear('2027-02-29', 2027), false);
  assert.equal(isValidCalendarDateForYear('2026-05-10', 2027), false);

  // Validate task input rejects non-2027 dates and accepts valid 2027 dates
  assert.notEqual(
    validateStudyTaskInput({ title: 'Revisão Cardio', durationMinutes: 60, scheduledDate: '2026-12-31' }),
    null,
  );
  assert.equal(
    validateStudyTaskInput({ title: 'Revisão Cardio', durationMinutes: 60, scheduledDate: '2027-03-15' }),
    null,
  );

  // Monthly progress counts only tasks in that month
  const tasks: StudyTask[] = [
    {
      id: 't-jan',
      title: 'Bloco Janeiro',
      specialty: 'clinica_medica',
      dayOfWeek: 'sex',
      scheduledDate: '2027-01-01',
      durationMinutes: 60,
      completed: true,
    },
    {
      id: 't-mar',
      title: 'Bloco Março',
      specialty: 'pediatria',
      dayOfWeek: 'seg',
      scheduledDate: '2027-03-15',
      durationMinutes: 90,
      completed: false,
    },
  ];
  assert.equal(calculateMonthStudyProgress(tasks, 0).totalTasks, 1);
  assert.equal(calculateMonthStudyProgress(tasks, 0).completedTasks, 1);
  assert.equal(calculateMonthStudyProgress(tasks, 2).totalTasks, 1);
  assert.equal(calculateMonthStudyProgress(tasks, 2).completedTasks, 0);
  assert.equal(calculateMonthStudyProgress(tasks, 5).totalTasks, 0);
});

test('3-level flashcard hierarchy merges curriculum, custom boxes, due counts, and legacy subarea resolution', () => {
  const customBoxes: CustomTopicBox[] = [
    { id: 'fc-box-1', specialty: 'clinica_medica', subarea: 'Geriatria', lessonTopic: '' },
    {
      id: 'fc-box-2',
      specialty: 'clinica_medica',
      subarea: 'Geriatria',
      lessonTopic: 'Delirium no Idoso',
    },
  ];
  const cards: Flashcard[] = [
    {
      id: 'fc-1',
      specialty: 'clinica_medica',
      subarea: 'Pneumologia',
      topic: 'Derrame Pleural e Critérios de Light',
      front: 'Quais são os 3 critérios de Light?',
      back: 'PTN pl/s > 0,5; LDH pl/s > 0,6; LDH pl > 2/3 LSN.',
      isCustom: false,
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: '2026-12-21',
    },
    {
      id: 'fc-2',
      specialty: 'clinica_medica',
      subarea: 'Pneumologia',
      topic: 'Derrame Pleural e Critérios de Light',
      front: 'Conduta no empiema pleural?',
      back: 'Drenagem pleural em selo d água + antibioticoterapia.',
      isCustom: true,
      easeFactor: 2.5,
      intervalDays: 6,
      repetitions: 2,
      nextReviewDate: '2026-12-27',
    },
    {
      id: 'fc-legacy',
      specialty: 'cirurgia_geral',
      subarea: '',
      topic: 'Trauma Torácico',
      front: 'Tríade de Beck?',
      back: 'Hipotensão, turgência jugular, bulhas abafadas.',
      isCustom: false,
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: '2026-12-20',
    },
  ];

  assert.equal(resolveFlashcardSubarea(cards[2]), 'Trauma e ATLS');

  const tree = buildFlashcardHierarchy(cards, customBoxes, '2026-12-21');
  assert.equal(tree.length, 5);

  const cm = tree.find((a) => a.specialty === 'clinica_medica');
  assert.ok(cm);
  assert.equal(cm.totalCards, 2);
  assert.equal(cm.dueCards, 1);

  const pneumo = cm.subareas.find((s) => s.name === 'Pneumologia');
  assert.ok(pneumo);
  assert.equal(pneumo.totalCards, 2);
  assert.equal(pneumo.dueCards, 1);

  const lightTopic = pneumo.lessonTopics.find((t) => t.name === 'Derrame Pleural e Critérios de Light');
  assert.ok(lightTopic);
  assert.equal(lightTopic.totalCards, 2);
  assert.equal(lightTopic.dueCards, 1);

  const geriatria = cm.subareas.find((s) => s.name === 'Geriatria');
  assert.ok(geriatria);
  assert.equal(geriatria.isCustom, true);
  assert.equal(geriatria.lessonTopics[0]?.name, 'Delirium no Idoso');

  const cg = tree.find((a) => a.specialty === 'cirurgia_geral');
  assert.equal(cg?.totalCards, 1);
  assert.equal(cg?.dueCards, 1);

  assert.ok(getFlashcardSubareasForSpecialty('clinica_medica', cards, customBoxes).includes('Geriatria'));
  assert.ok(
    getFlashcardLessonTopicsForSubarea('clinica_medica', 'Geriatria', cards, customBoxes).includes(
      'Delirium no Idoso',
    ),
  );
  assert.notEqual(
    validateFlashcardInput({ front: 'Pergunta', back: 'Resposta', subarea: 'A', topic: 'Tema' }),
    null,
  );
  assert.equal(
    validateFlashcardInput({ front: 'Pergunta', back: 'Resposta', subarea: 'Cardiologia', topic: 'IAM' }),
    null,
  );
});

test('question flame streak tracks consecutive days, at-risk state, broken streaks, and best record', () => {
  const mkAttempt = (id: string, date: string): QuestionAttempt => ({
    questionId: id,
    specialty: 'clinica_medica',
    selectedIndex: 1,
    isCorrect: true,
    flagged: false,
    attemptsCount: 1,
    wrongCount: 0,
    answeredDate: date,
  });

  // Active 3-day streak ending today (Dec 19, 20, 21) + older 4-day record (Dec 10..13)
  const activeToday = calculateQuestionStreak(
    {
      q1: mkAttempt('q1', '2026-12-19'),
      q2: mkAttempt('q2', '2026-12-20'),
      q3: mkAttempt('q3', '2026-12-21'),
    },
    [],
    ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'],
    '2026-12-21',
  );
  assert.equal(activeToday.currentStreak, 3);
  assert.equal(activeToday.bestStreak, 4);
  assert.equal(activeToday.answeredToday, true);
  assert.equal(activeToday.streakAtRisk, false);
  assert.equal(activeToday.totalActiveDays, 7);
  assert.equal(activeToday.last7Days.length, 7);
  assert.equal(activeToday.last7Days[6].isToday, true);
  assert.equal(activeToday.last7Days[6].active, true);

  // Streak at risk: answered yesterday & day before, not yet today
  const atRisk = calculateQuestionStreak(
    {
      q1: mkAttempt('q1', '2026-12-19'),
      q2: mkAttempt('q2', '2026-12-20'),
    },
    [],
    [],
    '2026-12-21',
  );
  assert.equal(atRisk.currentStreak, 2);
  assert.equal(atRisk.answeredToday, false);
  assert.equal(atRisk.streakAtRisk, true);

  // Broken streak: last answer was 2 days ago
  const broken = calculateQuestionStreak(
    { q1: mkAttempt('q1', '2026-12-19') },
    [],
    [],
    '2026-12-21',
  );
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.bestStreak, 1);
  assert.equal(broken.streakAtRisk, false);
});

test('weekly dashboard period stats and monthly/yearly analytics aggregate all 4 study pillars accurately', () => {
  // 2026-12-21 is a Monday -> week bounds are 2026-12-21 .. 2026-12-27
  const bounds = getWeekBoundsForDate('2026-12-21');
  assert.equal(bounds.start, '2026-12-21');
  assert.equal(bounds.end, '2026-12-27');

  const log: StudyActivityEntry[] = [
    // Current week (Dec 21, 2026): 2 questions (1 right, 1 wrong), 1 simulado (80%), 2 flashcard reviews
    { id: 'e1', date: '2026-12-21', type: 'question', specialty: 'clinica_medica', isCorrect: true, refId: 'q-cm-1' },
    { id: 'e2', date: '2026-12-21', type: 'question', specialty: 'cirurgia_geral', isCorrect: false, refId: 'q-cg-1' },
    { id: 'e3', date: '2026-12-21', type: 'simulado', scorePercent: 80, refId: 'sim-1' },
    { id: 'e4', date: '2026-12-21', type: 'flashcard', specialty: 'clinica_medica', refId: 'fc-1' },
    { id: 'e5', date: '2026-12-21', type: 'flashcard', specialty: 'pediatria', refId: 'fc-2' },
    // Earlier in December 2026 (outside current week): 2 questions (both right), 1 flashcard review
    { id: 'e6', date: '2026-12-05', type: 'question', specialty: 'pediatria', isCorrect: true, refId: 'q-ped-1' },
    { id: 'e7', date: '2026-12-05', type: 'question', specialty: 'preventiva', isCorrect: true, refId: 'q-prev-1' },
    { id: 'e8', date: '2026-12-05', type: 'flashcard', specialty: 'preventiva', refId: 'fc-3' },
    // Next year (Jan 2027): 1 question right, 1 simulado (90%)
    { id: 'e9', date: '2027-01-10', type: 'question', specialty: 'ginecologia_obstetricia', isCorrect: true, refId: 'q-go-1' },
    { id: 'e10', date: '2027-01-10', type: 'simulado', scorePercent: 90, refId: 'sim-2' },
  ];

  // Legacy attempts & simulados that overlap with log should NOT be double-counted
  const attempts: Record<string, QuestionAttempt> = {
    'q-cm-1': {
      questionId: 'q-cm-1',
      specialty: 'clinica_medica',
      selectedIndex: 1,
      isCorrect: true,
      flagged: false,
      attemptsCount: 1,
      wrongCount: 0,
      answeredDate: '2026-12-21',
    },
  };
  const simulados: SimuladoResult[] = [
    {
      id: 'sim-1',
      title: 'Simulado ENARE',
      specialtyFilter: 'todas',
      totalQuestions: 10,
      correctCount: 8,
      unansweredCount: 0,
      accuracyPercent: 80,
      timeLimitSeconds: 1800,
      durationSeconds: 600,
      areaTotals: {
        clinica_medica: 2,
        cirurgia_geral: 2,
        ginecologia_obstetricia: 2,
        pediatria: 2,
        preventiva: 2,
      },
      areaCorrects: {
        clinica_medica: 2,
        cirurgia_geral: 1,
        ginecologia_obstetricia: 2,
        pediatria: 2,
        preventiva: 1,
      },
      status: 'completed',
      completedDate: '2026-12-21',
    },
  ];

  const period = calculateDashboardPeriodStats(log, attempts, simulados, '2026-12-21');
  // Week stats
  assert.equal(period.week.questionsAnswered, 2);
  assert.equal(period.week.correct, 1);
  assert.equal(period.week.incorrect, 1);
  assert.equal(period.week.accuracyPercent, 50);
  assert.equal(period.week.simuladosCount, 1);
  assert.equal(period.week.flashcardReviews, 2);

  // Month stats (December 2026: 4 questions, 3 right, 1 wrong -> 75%, 1 simulado, 3 flashcard reviews)
  assert.equal(period.month.questionsAnswered, 4);
  assert.equal(period.month.correct, 3);
  assert.equal(period.month.incorrect, 1);
  assert.equal(period.month.accuracyPercent, 75);
  assert.equal(period.month.simuladosCount, 1);
  assert.equal(period.month.flashcardReviews, 3);
  assert.equal(period.monthName, 'Dezembro');

  // Yearly / Monthly analytics
  const yearly = buildYearlyPerformanceAnalytics(log, attempts, simulados, '2026-12-21');
  assert.ok(yearly.availableYears.includes(2026));
  assert.ok(yearly.availableYears.includes(2027));

  const y2026 = yearly.byYear[2026];
  assert.equal(y2026.metrics.questionsAnswered, 4);
  assert.equal(y2026.metrics.accuracyPercent, 75);
  assert.equal(y2026.metrics.simuladosCount, 1);
  assert.equal(y2026.metrics.flashcardReviews, 3);
  assert.equal(y2026.months[11].monthName, 'Dezembro');
  assert.equal(y2026.months[11].metrics.questionsAnswered, 4);
  assert.equal(y2026.months[11].metrics.bySpecialty.clinica_medica.correct, 1);

  const y2027 = yearly.byYear[2027];
  assert.equal(y2027.metrics.questionsAnswered, 1);
  assert.equal(y2027.metrics.accuracyPercent, 100);
  assert.equal(y2027.metrics.simuladosCount, 1);
  assert.equal(y2027.months[0].metrics.questionsAnswered, 1);

  // All-time total
  assert.equal(yearly.allTime.questionsAnswered, 5);
  assert.equal(yearly.allTime.correct, 4);
  assert.equal(yearly.allTime.incorrect, 1);
  assert.equal(yearly.allTime.accuracyPercent, 80);
  assert.equal(yearly.allTime.simuladosCount, 2);
  assert.equal(yearly.allTime.flashcardReviews, 3);

  // Questions x Month chart series (12 chronological months for 2026)
  const monthlyChart = buildQuestionsChartSeries(yearly, 'mensal', 2026);
  assert.equal(monthlyChart.points.length, 12);
  assert.equal(monthlyChart.points[0].label, 'Jan');
  assert.equal(monthlyChart.points[11].label, 'Dez');
  assert.equal(monthlyChart.points[11].total, 4);
  assert.equal(monthlyChart.peakPoint?.label, 'Dez');
  assert.equal(monthlyChart.yAxisMax, 4);
  assert.deepEqual(monthlyChart.yTicks, [0, 1, 2, 3, 4]);

  // Questions x Year chart series (sorted ascending left-to-right: 2026 then 2027)
  const yearlyChart = buildQuestionsChartSeries(yearly, 'anual', 2026);
  assert.deepEqual(
    yearlyChart.points.map((p) => p.label),
    ['2026', '2027'],
  );
  assert.equal(yearlyChart.points[0].total, 4);
  assert.equal(yearlyChart.points[1].total, 1);
  assert.equal(yearlyChart.totalQuestions, 5);
  assert.equal(yearlyChart.peakPoint?.label, '2026');
});

test('email/password auth validation enforces valid email, min password length, confirmation match, and reset mode', () => {
  // Invalid email rejected in all modes
  assert.notEqual(validateAuthCredentials({ mode: 'login', email: '', password: 'secret123' }), null);
  assert.notEqual(validateAuthCredentials({ mode: 'login', email: 'sem-arroba', password: 'secret123' }), null);
  assert.notEqual(validateAuthCredentials({ mode: 'reset', email: 'invalido@' }), null);

  // Password validation in login mode
  assert.notEqual(validateAuthCredentials({ mode: 'login', email: 'medico@usp.br', password: '' }), null);
  assert.notEqual(validateAuthCredentials({ mode: 'login', email: 'medico@usp.br', password: '12345' }), null);
  assert.equal(validateAuthCredentials({ mode: 'login', email: 'medico@usp.br', password: '123456' }), null);

  // Signup mode checks confirmation and name length
  assert.notEqual(
    validateAuthCredentials({
      mode: 'signup',
      email: 'medico@usp.br',
      password: 'password123',
      confirmPassword: 'different123',
      displayName: 'Dr. Pedro',
    }),
    null,
  );
  assert.equal(
    validateAuthCredentials({
      mode: 'signup',
      email: 'medico@usp.br',
      password: 'password123',
      confirmPassword: 'password123',
      displayName: 'Dr. Pedro',
    }),
    null,
  );

  // Password reset only requires valid email
  assert.equal(validateAuthCredentials({ mode: 'reset', email: 'medico@usp.br' }), null);
});

test('shared question bank merge preserves unpublished local drafts, removes remotely deleted shared items, and enforces author/admin permissions', () => {
  const sharedQ1: MedicalQuestion = {
    id: 'q-shared-1',
    institution: 'USP-SP',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Cardiologia',
    subtopic: 'IAM',
    difficulty: 'media',
    vignette: 'Versão atualizada compartilhada da questão 1.',
    options: ['A', 'B', 'C', 'D'],
    optionComments: ['Com A', 'Com B', 'Com C', 'Com D'],
    correctIndex: 1,
    keyTakeaway: 'ICP primária.',
    ownerId: 'user-A',
    isShared: true,
  };

  const staleSharedLocalCopy: MedicalQuestion = {
    ...sharedQ1,
    vignette: 'Versão antiga local',
  };

  const deletedRemotely: MedicalQuestion = {
    ...sharedQ1,
    id: 'q-shared-deleted',
    isShared: true,
  };

  const unpublishedDraft: MedicalQuestion = {
    ...sharedQ1,
    id: 'q-local-draft',
    ownerId: undefined,
    isShared: false,
  };

  const merged = mergeSharedAndLocalQuestions(
    [sharedQ1],
    [staleSharedLocalCopy, deletedRemotely, unpublishedDraft],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'q-shared-1');
  assert.equal(merged[0].vignette, 'Versão atualizada compartilhada da questão 1.');
  assert.equal(merged[0].isShared, true);
  assert.equal(merged[1].id, 'q-local-draft');
  assert.equal(merged[1].isShared, false);

  const unpublished = getUnpublishedLocalQuestions(merged, new Set(['q-shared-1']));
  assert.deepEqual(
    unpublished.map((q) => q.id),
    ['q-local-draft'],
  );

  // Permissions: author & admin can manage shared questions; other users & guests cannot
  assert.equal(canUserManageQuestion(sharedQ1, 'user-A', false), true);
  assert.equal(canUserManageQuestion(sharedQ1, 'user-B', false), false);
  assert.equal(canUserManageQuestion(sharedQ1, null, false), false);
  assert.equal(canUserManageQuestion(sharedQ1, 'admin-uid', true), true);
  // Local unpublished drafts are always manageable locally
  assert.equal(canUserManageQuestion(unpublishedDraft, null, false), true);
});

test('collectDeletableItemsForBox collects matching boxes and separates deletable vs protected shared questions', () => {
  const ownQuestion: MedicalQuestion = {
    id: 'q-own-1',
    institution: 'ENARE',
    year: 2025,
    specialty: 'clinica_medica',
    subarea: 'Cardiologia',
    subtopic: 'Pericardite Constritiva',
    difficulty: 'media',
    vignette: 'Caso clínico de pericardite constritiva.',
    options: ['A', 'B', 'C', 'D'],
    optionComments: ['Com A', 'Com B', 'Com C', 'Com D'],
    correctIndex: 0,
    keyTakeaway: 'Sinal de Kussmaul.',
    ownerId: 'user-A',
    isShared: true,
  };

  const otherUserQuestion: MedicalQuestion = {
    ...ownQuestion,
    id: 'q-other-1',
    ownerId: 'user-B',
  };

  const customBoxes: CustomTopicBox[] = [
    {
      id: 'box-lesson-1',
      specialty: 'clinica_medica',
      subarea: 'Cardiologia',
      lessonTopic: 'Pericardite Constritiva',
    },
    {
      id: 'box-lesson-2',
      specialty: 'clinica_medica',
      subarea: 'Cardiologia',
      lessonTopic: 'Endocardite',
    },
  ];

  // As user-A deleting subtopic "Pericardite Constritiva"
  const asAuthor = collectDeletableItemsForBox({
    specialty: 'clinica_medica',
    subareaName: 'Cardiologia',
    lessonTopicName: 'Pericardite Constritiva',
    questions: [ownQuestion, otherUserQuestion],
    customTopics: customBoxes,
    currentUserId: 'user-A',
    isAdmin: false,
  });
  assert.equal(asAuthor.matchingQuestions.length, 2);
  assert.deepEqual(asAuthor.deletableQuestions.map((q) => q.id), ['q-own-1']);
  assert.deepEqual(asAuthor.protectedQuestions.map((q) => q.id), ['q-other-1']);
  assert.deepEqual(asAuthor.matchingBoxIds, ['box-lesson-1']);

  // As admin deleting the entire subarea "Cardiologia"
  const asAdmin = collectDeletableItemsForBox({
    specialty: 'clinica_medica',
    subareaName: 'Cardiologia',
    questions: [ownQuestion, otherUserQuestion],
    customTopics: customBoxes,
    currentUserId: 'admin-uid',
    isAdmin: true,
  });
  assert.deepEqual(asAdmin.deletableQuestions.map((q) => q.id), ['q-own-1', 'q-other-1']);
  assert.equal(asAdmin.protectedQuestions.length, 0);
  assert.deepEqual(asAdmin.matchingBoxIds, ['box-lesson-1', 'box-lesson-2']);

  // Non-curriculum lesson topic derived from a question is marked isCustom: true
  const hierarchy = buildBankHierarchy([ownQuestion], {}, []);
  const cm = hierarchy.find((a) => a.specialty === 'clinica_medica');
  const cardio = cm?.subareas.find((s) => s.name === 'Cardiologia');
  const peri = cardio?.lessonTopics.find((t) => t.name === 'Pericardite Constritiva');
  assert.equal(peri?.isCustom, true);
});

test('collectDeletableFlashcardItems and buildFlashcardHierarchy hidden keys support deleting major areas, subareas, and topics', () => {
  const cards: Flashcard[] = [
    {
      id: 'fc-1',
      front: 'Critérios de Light',
      back: 'Proteína > 0,5, LDH > 0,6 ou LDH > 2/3 LSN',
      specialty: 'clinica_medica',
      subarea: 'Pneumologia',
      topic: 'Derrame Pleural',
      isCustom: true,
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 1,
      nextReviewDate: '2027-01-01',
    },
    {
      id: 'fc-2',
      front: 'Dose de MgSO4 na eclâmpsia',
      back: 'Ataque 4g IV + manutenção 1-2g/h',
      specialty: 'ginecologia_obstetricia',
      subarea: 'Obstetrícia de Alto Risco',
      topic: 'Pré-Eclâmpsia',
      isCustom: true,
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 1,
      nextReviewDate: '2027-01-01',
    },
    {
      id: 'fc-3',
      front: 'Manejo da ICFEr',
      back: '4 pilares: IECA/INRA, BB, ARM, iSGLT2',
      specialty: 'clinica_medica',
      subarea: 'Cardiologia',
      topic: 'Insuficiência Cardíaca',
      isCustom: true,
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 1,
      nextReviewDate: '2027-01-01',
    },
  ];

  const boxes: CustomTopicBox[] = [
    { id: 'box-pneumo', specialty: 'clinica_medica', subarea: 'Pneumologia', lessonTopic: '' },
    { id: 'box-derrame', specialty: 'clinica_medica', subarea: 'Pneumologia', lessonTopic: 'Derrame Pleural' },
    { id: 'box-ic', specialty: 'clinica_medica', subarea: 'Cardiologia', lessonTopic: 'Insuficiência Cardíaca' },
  ];

  // Deleting a single lesson topic
  const lessonTarget = collectDeletableFlashcardItems({
    specialty: 'clinica_medica',
    subareaName: 'Pneumologia',
    lessonTopicName: 'Derrame Pleural',
    flashcards: cards,
    customTopics: boxes,
  });
  assert.deepEqual(lessonTarget.matchingCardIds, ['fc-1']);
  assert.deepEqual(lessonTarget.matchingBoxIds, ['box-derrame']);

  // Deleting a subarea collects both its subarea box, nested topic boxes, and all its cards
  const subareaTarget = collectDeletableFlashcardItems({
    specialty: 'clinica_medica',
    subareaName: 'Pneumologia',
    flashcards: cards,
    customTopics: boxes,
  });
  assert.deepEqual(subareaTarget.matchingCardIds, ['fc-1']);
  assert.deepEqual(subareaTarget.matchingBoxIds, ['box-pneumo', 'box-derrame']);

  // Deleting an entire major area collects all cards and custom boxes in that specialty
  const areaTarget = collectDeletableFlashcardItems({
    specialty: 'clinica_medica',
    flashcards: cards,
    customTopics: boxes,
  });
  assert.deepEqual(areaTarget.matchingCardIds, ['fc-1', 'fc-3']);
  assert.deepEqual(areaTarget.matchingBoxIds, ['box-pneumo', 'box-derrame', 'box-ic']);

  // Hidden keys hide built-in area, subarea, and lesson topic cleanly
  const hidden = new Set<string>([
    buildHiddenFlashcardAreaKey('preventiva'),
    buildHiddenFlashcardSubareaKey('clinica_medica', 'Dermatologia'),
    buildHiddenFlashcardLessonKey('clinica_medica', 'Cardiologia', 'Insuficiência Cardíaca'),
  ]);
  const hierarchy = buildFlashcardHierarchy([], [], '2027-01-01', hidden);
  assert.equal(hierarchy.some((a) => a.specialty === 'preventiva'), false);
  const cm = hierarchy.find((a) => a.specialty === 'clinica_medica');
  assert.ok(cm);
  assert.equal(cm.subareas.some((s) => s.name === 'Dermatologia'), false);
  const cardio = cm.subareas.find((s) => s.name === 'Cardiologia');
  assert.ok(cardio);
  assert.equal(
    cardio.lessonTopics.some((t) => t.name === 'Insuficiência Cardíaca'),
    false,
  );
});
