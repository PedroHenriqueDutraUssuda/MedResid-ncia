import type {
  ClinicalNote,
  Flashcard,
  MedicalQuestion,
  QuestionAttempt,
  SimuladoResult,
  StudyTask,
  UserStudyProfile,
} from '../types/study';
import { addDaysToDateString, getLocalDateString } from '../utils/studyEngine';

/**
 * O banco de questões inicia vazio para o usuário cadastrar ou importar
 * suas próprias questões por especialidade, subárea, tema, ano e instituição.
 */
export const INITIAL_QUESTIONS: MedicalQuestion[] = [];

export const INITIAL_ATTEMPTS: Record<string, QuestionAttempt> = {};

export const INITIAL_SIMULADOS: SimuladoResult[] = [];

export const EXAMPLE_QUESTION_JSON_TEMPLATE = `[
  {
    "institution": "USP-SP",
    "year": 2025,
    "specialty": "clinica_medica",
    "subarea": "Cardiologia",
    "subtopic": "Síndrome Coronariana Aguda (IAM)",
    "difficulty": "media",
    "vignette": "Homem de 62 anos chega ao pronto-socorro com dor retroesternal típica há 90 minutos e supradesnivelamento de ST de 3 mm em V1-V4. O hospital dispõe de hemodinâmica 24h. Qual a estratégia de reperfusão prioritária?",
    "options": [
      "Trombólise venosa com tenecteplase imediatamente.",
      "Intervenção coronariana percutânea (ICP) primária com meta porta-balão até 90 minutos.",
      "Aguardar curva de troponina ultrassensível em 3 horas.",
      "Iniciar enoxaparina plena e realizar teste ergométrico."
    ],
    "optionComments": [
      "Incorreta: a fibrinólise só é preferida quando não há disponibilidade de ICP primária em até 120 minutos.",
      "Correta: em serviço com hemodinâmica disponível, a ICP primária é o tratamento de escolha no IAMCSST (tempo porta-balão <= 90 min).",
      "Incorreta: no IAMCSST o diagnóstico é eletrocardiográfico; nunca se aguarda troponina para reperfundir.",
      "Incorreta: teste ergométrico é formalmente contraindicado na fase aguda do infarto."
    ],
    "correctIndex": 1,
    "keyTakeaway": "IAMCSST em hospital com hemodinâmica: ICP primária imediata (porta-balão <= 90 min)."
  }
]`;

export function createInitialFlashcards(_todayStr: string = getLocalDateString()): Flashcard[] {
  return [];
}

export function createInitialNotes(todayStr: string = getLocalDateString()): ClinicalNote[] {
  return [
    {
      id: 'note-01',
      title: 'Manejo da Cetoacidose Diabética na Emergência',
      specialty: 'clinica_medica',
      topic: 'Endocrinologia',
      content:
        '1. Expansão volêmica inicial: SF 0,9% 15–20 mL/kg na 1ª hora.\n2. Checar potássio ANTES da insulina: se K+ < 3,3 repor KCl primeiro; entre 3,3 e 5,2 repor K+ junto à insulina; > 5,2 não repor e monitorar.\n3. Insulina regular 0,1 UI/kg/h em BIC. Quando glicemia <= 200 mg/dL, associar SG 5% e reduzir insulina para 0,05 UI/kg/h até fechar ânion gap e pH > 7,30.',
      highYieldPearl: 'Nunca desligar a insulina só porque a glicemia caiu para 200 mg/dL; associar glicose até resolver a acidose.',
      updatedDate: todayStr,
    },
    {
      id: 'note-02',
      title: 'Intoxicação por Sulfato de Magnésio na Obstetrícia',
      specialty: 'ginecologia_obstetricia',
      topic: 'Pré-Eclâmpsia',
      content:
        'Monitorização obrigatória durante a infusão de MgSO4:\n- Reflexo patelar presente (primeiro sinal perdido na intoxicação)\n- Frequência respiratória >= 16 irpm\n- Diurese >= 25–30 mL/h (excreção renal).\nAntídoto em caso de depressão respiratória ou arreflexia: Gluconato de Cálcio 10% (1 g IV lento).',
      highYieldPearl: 'Oligúria (< 25 mL/h) exige cautela ou suspensão da dose de manutenção pelo risco de intoxicação.',
      updatedDate: addDaysToDateString(todayStr, -2),
    },
  ];
}

export function createInitialStudyTasks(): StudyTask[] {
  return [
    {
      id: 'task-01',
      title: 'Cadastrar questões de Cardiologia e resolver bloco',
      specialty: 'clinica_medica',
      dayOfWeek: 'seg',
      scheduledDate: '2027-01-04',
      durationMinutes: 90,
      completed: false,
    },
    {
      id: 'task-02',
      title: 'ATLS Trauma Torácico e Abdominal',
      specialty: 'cirurgia_geral',
      dayOfWeek: 'ter',
      scheduledDate: '2027-01-05',
      durationMinutes: 75,
      completed: false,
    },
    {
      id: 'task-03',
      title: 'Síndromes Hipertensivas na Gestação e HPP',
      specialty: 'ginecologia_obstetricia',
      dayOfWeek: 'qua',
      scheduledDate: '2027-01-06',
      durationMinutes: 90,
      completed: false,
    },
    {
      id: 'task-04',
      title: 'Reanimação Neonatal + Calendário PNI',
      specialty: 'pediatria',
      dayOfWeek: 'qui',
      scheduledDate: '2027-01-07',
      durationMinutes: 60,
      completed: false,
    },
    {
      id: 'task-05',
      title: 'Bioestatística: Sensibilidade, Especificidade e VPP',
      specialty: 'preventiva',
      dayOfWeek: 'sex',
      scheduledDate: '2027-01-08',
      durationMinutes: 60,
      completed: false,
    },
    {
      id: 'task-06',
      title: 'Simulado Cronometrado das 5 Grandes Áreas',
      specialty: 'clinica_medica',
      dayOfWeek: 'sab',
      scheduledDate: '2027-01-09',
      durationMinutes: 120,
      completed: false,
    },
  ];
}

export const DEFAULT_USER_PROFILE: UserStudyProfile = {
  targetSpecialty: 'Clínica Médica',
  targetExam: 'ENARE / USP-SP',
  dailyQuestionGoal: 20,
  examDate: '2027-11-14',
};
