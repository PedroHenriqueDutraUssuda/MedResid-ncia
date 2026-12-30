import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomTopicBox,
  DifficultyLevel,
  MedicalQuestion,
  QuestionPrefillContext,
  SpecialtyId,
} from '../types/study';
import {
  FIELD_LIMITS,
  SPECIALTIES,
  getLessonTopicsForSubarea,
  getSubareasForSpecialty,
  parseImportedQuestionsJson,
  resolveQuestionLessonTopic,
  resolveQuestionSubarea,
  validateQuestionInput,
  type QuestionDraftInput,
} from '../utils/studyEngine';
import {
  QUESTION_CSV_TEMPLATE,
  extractSpreadsheetRowsFromArrayBuffer,
  parseCsvRows,
  parseQuestionsFromSpreadsheetRows,
  parseRawExamQuestionsText,
  triggerTextFileDownload,
} from '../utils/importExport';
import { EXAMPLE_QUESTION_JSON_TEMPLATE } from '../data/medicalBank';

interface QuestionEditorModalProps {
  isOpen: boolean;
  initialMode?: 'single' | 'import';
  editingQuestion?: MedicalQuestion | null;
  prefill?: QuestionPrefillContext | null;
  existingQuestions?: MedicalQuestion[];
  customTopics?: CustomTopicBox[];
  isAuthenticated?: boolean;
  onRequestAuth?: () => void;
  onClose: () => void;
  onSaveSingle: (draft: QuestionDraftInput, existingId?: string) => void;
  onImportBatch: (drafts: QuestionDraftInput[]) => void;
}

type ImportFormatTab = 'texto' | 'planilha' | 'json';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

const COMMON_INSTITUTIONS = [
  'ENARE',
  'USP-SP',
  'USP-RP',
  'UNIFESP',
  'UNICAMP',
  'SUS-SP',
  'UERJ',
  'PSU-MG',
  'AMRIGS',
  'SES-PE',
  'SES-DF',
  'HCPA',
  'Santa Casa SP',
];

const EXAMPLE_RAW_EXAM_TEXT = `1. Paciente de 62 anos chega ao pronto-socorro com dor torácica retroesternal em aperto há 45 minutos, sudorese fria e ECG com supradesnivelamento de ST em DII, DIII e aVF. O hospital possui serviço de hemodinâmica 24 horas. Qual a conduta imediata mais adequada?
A) Prescrever alta com AAS e solicitar teste ergométrico ambulatorial.
B) Encaminhar imediatamente para angioplastia primária (tempo porta-balão até 90 min).
C) Aguardar resultado de troponina em 6 horas antes de iniciar antiagregação.
D) Administrar betabloqueador venoso em dose máxima apesar de bradicardia.
Gabarito: B
Comentário: Em hospital com hemodinâmica disponível, a ICP primária em até 90 minutos é o tratamento padrão-ouro do IAMCSST.
Ponto-chave: IAMCSST com hemodinâmica -> ICP primária em até 90 min.
---
2. Gestante de 32 semanas com PA 160x110 mmHg, cefaleia intensa e escotomas evolui com crise convulsiva tônico-clônica generalizada. Qual o medicamento de primeira escolha para controle e prevenção de novas crises?
A) Fenitoína endovenosa em ataque.
B) Diazepam contínuo em bomba de infusão.
C) Sulfato de magnésio (esquema de Pritchard ou Zuspan).
D) Ácido valproico via oral.
Gabarito: C
Comentário: O sulfato de magnésio é a droga de escolha absoluta na eclâmpsia por superioridade comprovada em reduzir recorrência de convulsões e mortalidade materna.`;

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  isOpen,
  initialMode = 'single',
  editingQuestion = null,
  prefill = null,
  existingQuestions = [],
  customTopics = [],
  isAuthenticated = false,
  onRequestAuth,
  onClose,
  onSaveSingle,
  onImportBatch,
}) => {
  const [mode, setMode] = useState<'single' | 'import'>(initialMode);
  const [importTab, setImportTab] = useState<ImportFormatTab>('texto');
  const [institution, setInstitution] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [specialty, setSpecialty] = useState<SpecialtyId>('clinica_medica');
  const [subarea, setSubarea] = useState('');
  const [subtopic, setSubtopic] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('media');
  const [vignette, setVignette] = useState('');
  const [optionCount, setOptionCount] = useState<4 | 5>(4);
  const [options, setOptions] = useState<string[]>(['', '', '', '', '']);
  const [optionComments, setOptionComments] = useState<string[]>(['', '', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [keyTakeaway, setKeyTakeaway] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [rawExamInput, setRawExamInput] = useState('');
  const [spreadsheetFileName, setSpreadsheetFileName] = useState<string | null>(null);
  const [spreadsheetDrafts, setSpreadsheetDrafts] = useState<QuestionDraftInput[]>([]);
  const [jsonInput, setJsonInput] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const subareaSuggestions = useMemo(
    () => getSubareasForSpecialty(specialty, existingQuestions, customTopics),
    [specialty, existingQuestions, customTopics],
  );

  const lessonSuggestions = useMemo(
    () => getLessonTopicsForSubarea(specialty, subarea, existingQuestions, customTopics),
    [specialty, subarea, existingQuestions, customTopics],
  );

  const importDefaults = useMemo(() => {
    const parsedYear = Number(year);
    const safeYear =
      Number.isInteger(parsedYear) &&
      parsedYear >= FIELD_LIMITS.questionYearMin &&
      parsedYear <= FIELD_LIMITS.questionYearMax
        ? parsedYear
        : new Date().getFullYear();

    return {
      institution: institution.trim() || 'ENARE',
      year: safeYear,
      specialty,
      subarea: subarea.trim() || 'Geral',
      subtopic: subtopic.trim() || 'Revisão Geral',
      difficulty,
    };
  }, [institution, year, specialty, subarea, subtopic, difficulty]);

  const liveImportPreview = useMemo(() => {
    if (mode !== 'import') return { count: 0, error: null as string | null };
    if (importTab === 'texto') {
      if (!rawExamInput.trim()) return { count: 0, error: null as string | null };
      const res = parseRawExamQuestionsText(rawExamInput, importDefaults);
      return { count: res.questions.length, error: res.error };
    }
    if (importTab === 'planilha') {
      return { count: spreadsheetDrafts.length, error: null as string | null };
    }
    if (!jsonInput.trim()) return { count: 0, error: null as string | null };
    const res = parseImportedQuestionsJson(jsonInput);
    return { count: res.questions.length, error: res.error };
  }, [mode, importTab, rawExamInput, spreadsheetDrafts, jsonInput, importDefaults]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setImportError(null);
    setCopiedTemplate(false);
    setSpreadsheetFileName(null);
    setSpreadsheetDrafts([]);

    if (editingQuestion) {
      setMode('single');
      setInstitution(editingQuestion.institution);
      setYear(String(editingQuestion.year));
      setSpecialty(editingQuestion.specialty);
      setSubarea(resolveQuestionSubarea(editingQuestion));
      setSubtopic(resolveQuestionLessonTopic(editingQuestion));
      setDifficulty(editingQuestion.difficulty);
      setVignette(editingQuestion.vignette);
      const count = editingQuestion.options.length === 5 ? 5 : 4;
      setOptionCount(count);
      setOptions([
        editingQuestion.options[0] ?? '',
        editingQuestion.options[1] ?? '',
        editingQuestion.options[2] ?? '',
        editingQuestion.options[3] ?? '',
        editingQuestion.options[4] ?? '',
      ]);
      setOptionComments([
        editingQuestion.optionComments[0] ?? '',
        editingQuestion.optionComments[1] ?? '',
        editingQuestion.optionComments[2] ?? '',
        editingQuestion.optionComments[3] ?? '',
        editingQuestion.optionComments[4] ?? '',
      ]);
      setCorrectIndex(editingQuestion.correctIndex);
      setKeyTakeaway(editingQuestion.keyTakeaway);
    } else {
      setMode(initialMode);
      setImportTab('texto');
      setInstitution('');
      setYear(String(new Date().getFullYear()));
      setSpecialty(prefill?.specialty ?? 'clinica_medica');
      setSubarea(prefill?.subarea ?? '');
      setSubtopic(prefill?.subtopic ?? '');
      setDifficulty('media');
      setVignette('');
      setOptionCount(4);
      setOptions(['', '', '', '', '']);
      setOptionComments(['', '', '', '', '']);
      setCorrectIndex(0);
      setKeyTakeaway('');
      setRawExamInput('');
      setJsonInput('');
    }
  }, [isOpen, initialMode, editingQuestion, prefill]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleOptionCountChange = (count: 4 | 5) => {
    setOptionCount(count);
    if (correctIndex >= count) {
      setCorrectIndex(0);
    }
  };

  const handleOptionChange = (index: number, value: string) => {
    setOptions((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleCommentChange = (index: number, value: string) => {
    setOptionComments((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const draft: QuestionDraftInput = {
      institution: institution.trim(),
      year: Number(year),
      specialty,
      subarea: subarea.trim(),
      subtopic: subtopic.trim(),
      difficulty,
      vignette: vignette.trim(),
      options: options.slice(0, optionCount).map((o) => o.trim()),
      optionComments: optionComments.slice(0, optionCount).map((c) => c.trim()),
      correctIndex,
      keyTakeaway: keyTakeaway.trim(),
    };

    const error = validateQuestionInput(draft);
    if (error) {
      setFormError(error);
      return;
    }

    onSaveSingle(draft, editingQuestion?.id);
    onClose();
  };

  const handleSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImportError(null);

    try {
      const lower = file.name.toLowerCase();
      let rows: string[][] = [];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        rows = extractSpreadsheetRowsFromArrayBuffer(buffer);
      } else {
        const text = await file.text();
        rows = parseCsvRows(text);
      }

      const { questions, error } = parseQuestionsFromSpreadsheetRows(rows, importDefaults);
      if (error) {
        setImportError(error);
        setSpreadsheetDrafts([]);
        setSpreadsheetFileName(file.name);
        return;
      }

      setSpreadsheetFileName(file.name);
      setSpreadsheetDrafts(questions);
    } catch {
      setImportError('Não foi possível ler o arquivo selecionado. Verifique se o CSV ou Excel está válido.');
      setSpreadsheetDrafts([]);
    }
  };

  const handleSubmitImport = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);

    if (importTab === 'texto') {
      const { questions, error } = parseRawExamQuestionsText(rawExamInput, importDefaults);
      if (error) {
        setImportError(error);
        return;
      }
      onImportBatch(questions);
      onClose();
      return;
    }

    if (importTab === 'planilha') {
      if (spreadsheetDrafts.length === 0) {
        setImportError('Envie uma planilha CSV ou Excel (.xlsx) com questões válidas antes de importar.');
        return;
      }
      onImportBatch(spreadsheetDrafts);
      onClose();
      return;
    }

    if (!jsonInput.trim()) {
      setImportError('Cole um JSON com uma ou mais questões antes de importar.');
      return;
    }
    const { questions, error } = parseImportedQuestionsJson(jsonInput);
    if (error) {
      setImportError(error);
      return;
    }
    onImportBatch(questions);
    onClose();
  };

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(EXAMPLE_QUESTION_JSON_TEMPLATE);
      setCopiedTemplate(true);
      setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {
      setJsonInput(EXAMPLE_QUESTION_JSON_TEMPLATE);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="question-modal-title" className="text-lg font-semibold text-slate-900 dark:text-zinc-50">
              {editingQuestion ? 'Editar Questão' : 'Adicionar Questões ao Banco'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Cadastre individualmente ou importe dezenas de questões por texto de prova, CSV/Excel ou JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher (only when creating new) */}
        {!editingQuestion && (
          <div className="px-6 pt-4 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'single'
                    ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Cadastro Individual</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('import')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'import'
                    ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar em Lote</span>
              </button>
            </div>
          </div>
        )}

        {/* Shared Global Bank Notice */}
        <div className="px-6 pt-3 shrink-0">
          {isAuthenticated ? (
            <div className="px-3.5 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300">
              {mode === 'import'
                ? 'As questões importadas serão salvas no Banco Compartilhado e ficarão visíveis para todos os usuários do site.'
                : 'Esta questão será salva no Banco Compartilhado e ficará visível para todos os usuários do site.'}
            </div>
          ) : (
            <div className="px-3.5 py-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                Entre na sua conta para publicar no Banco Compartilhado (visível para todos). Sem login, a questão fica salva neste navegador até você entrar.
              </span>
              {onRequestAuth && (
                <button
                  type="button"
                  onClick={onRequestAuth}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-md hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors shrink-0 cursor-pointer"
                >
                  Entrar agora
                </button>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {mode === 'single' ? (
            <form id="single-question-form" onSubmit={handleSubmitSingle} noValidate className="space-y-5">
              {/* Row 1: Specialty, Institution, Year */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="q-specialty" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Especialidade (Grande Área)
                  </label>
                  <select
                    id="q-specialty"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  >
                    {SPECIALTIES.map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="q-institution" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Instituição / Banca
                  </label>
                  <input
                    id="q-institution"
                    type="text"
                    list="common-institutions"
                    placeholder="Ex.: USP-SP, ENARE, UNIFESP"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    maxLength={FIELD_LIMITS.questionInstitutionMax}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  <datalist id="common-institutions">
                    {COMMON_INSTITUTIONS.map((inst) => (
                      <option key={inst} value={inst} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="q-year" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Ano da Prova
                  </label>
                  <input
                    id="q-year"
                    type="number"
                    min={FIELD_LIMITS.questionYearMin}
                    max={FIELD_LIMITS.questionYearMax}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Subarea, Lesson Topic & Difficulty */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="q-subarea" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Subárea
                  </label>
                  <input
                    id="q-subarea"
                    type="text"
                    list="subarea-suggestions"
                    placeholder="Ex.: Cardiologia, Neurologia"
                    value={subarea}
                    onChange={(e) => setSubarea(e.target.value)}
                    maxLength={FIELD_LIMITS.questionSubareaMax}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  <datalist id="subarea-suggestions">
                    {subareaSuggestions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="q-subtopic" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Tema da Aula
                  </label>
                  <input
                    id="q-subtopic"
                    type="text"
                    list="lesson-suggestions"
                    placeholder="Ex.: Síndrome Coronariana Aguda"
                    value={subtopic}
                    onChange={(e) => setSubtopic(e.target.value)}
                    maxLength={FIELD_LIMITS.questionSubtopicMax}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                  <datalist id="lesson-suggestions">
                    {lessonSuggestions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="q-difficulty" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Dificuldade
                  </label>
                  <select
                    id="q-difficulty"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  >
                    <option value="baixa">Baixa</option>
                    <option value="media">Média</option>
                    <option value="alta">Alta</option>
                  </select>
                </div>
              </div>

              {/* Vignette */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="q-vignette" className="block text-xs font-medium text-slate-700 dark:text-zinc-300">
                    Enunciado / Caso Clínico
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                    {vignette.length}/{FIELD_LIMITS.questionVignetteMax}
                  </span>
                </div>
                <textarea
                  id="q-vignette"
                  rows={4}
                  placeholder="Descreva o caso clínico, dados de exame físico, exames complementares e a pergunta final..."
                  value={vignette}
                  onChange={(e) => setVignette(e.target.value)}
                  maxLength={FIELD_LIMITS.questionVignetteMax}
                  className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                />
              </div>

              {/* Alternatives + Per-Option Comments */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                      Alternativas e Comentários Detalhados
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      Marque o gabarito e explique por que cada alternativa está correta ou incorreta.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleOptionCountChange(4)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        optionCount === 4 ? 'bg-blue-600 dark:bg-[#DC2626] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      4 opções (A–D)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOptionCountChange(5)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        optionCount === 5 ? 'bg-blue-600 dark:bg-[#DC2626] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      5 opções (A–E)
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {Array.from({ length: optionCount }).map((_, idx) => {
                    const letter = OPTION_LETTERS[idx];
                    const isCorrect = correctIndex === idx;
                    return (
                      <div
                        key={letter}
                        className={`p-4 rounded-lg border transition-colors ${
                          isCorrect
                            ? 'border-emerald-300 dark:border-emerald-500/50 bg-emerald-500/[0.06]'
                            : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#16161B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <label
                            htmlFor={`q-opt-${letter}`}
                            className="text-xs font-semibold text-slate-900 dark:text-zinc-100"
                          >
                            Alternativa {letter}
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer text-slate-700 dark:text-zinc-300">
                            <input
                              type="radio"
                              name="correctOption"
                              checked={isCorrect}
                              onChange={() => setCorrectIndex(idx)}
                              className="accent-emerald-500"
                            />
                            <span className={isCorrect ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''}>
                              {isCorrect ? 'Gabarito (Correta)' : 'Marcar como correta'}
                            </span>
                          </label>
                        </div>

                        <input
                          id={`q-opt-${letter}`}
                          type="text"
                          placeholder={`Texto da alternativa ${letter}...`}
                          value={options[idx]}
                          onChange={(e) => handleOptionChange(idx, e.target.value)}
                          maxLength={FIELD_LIMITS.questionOptionMax}
                          className="w-full px-3 py-2 text-sm bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                        />

                        <div className="mt-2.5">
                          <label
                            htmlFor={`q-comment-${letter}`}
                            className="block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1"
                          >
                            {isCorrect
                              ? `Comentário da alternativa ${letter} (por que está correta)`
                              : `Comentário da alternativa ${letter} (por que está incorreta)`}
                          </label>
                          <textarea
                            id={`q-comment-${letter}`}
                            rows={2}
                            placeholder={
                              isCorrect
                                ? `Explique a justificativa clínica que torna a alternativa ${letter} correta...`
                                : `Explique o erro conceitual ou conduta inadequada da alternativa ${letter}...`
                            }
                            value={optionComments[idx]}
                            onChange={(e) => handleCommentChange(idx, e.target.value)}
                            maxLength={FIELD_LIMITS.questionCommentMax}
                            className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Key Takeaway */}
              <div>
                <label htmlFor="q-takeaway" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Ponto-Chave de Prova (opcional)
                </label>
                <input
                  id="q-takeaway"
                  type="text"
                  placeholder="Ex.: IAMCSST em hospital com hemodinâmica -> ICP primária em até 90 min."
                  value={keyTakeaway}
                  onChange={(e) => setKeyTakeaway(e.target.value)}
                  maxLength={FIELD_LIMITS.questionTakeawayMax}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}
            </form>
          ) : (
            <form id="import-batch-form" onSubmit={handleSubmitImport} className="space-y-4">
              {/* Sub-mode switcher: Texto de Prova | Planilha CSV / Excel | JSON */}
              <div
                role="tablist"
                aria-label="Tipo de importação em lote de questões"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={importTab === 'texto'}
                  onClick={() => {
                    setImportTab('texto');
                    setImportError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    importTab === 'texto'
                      ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Texto de Prova</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importTab === 'planilha'}
                  onClick={() => {
                    setImportTab('planilha');
                    setImportError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    importTab === 'planilha'
                      ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Planilha CSV / Excel</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={importTab === 'json'}
                  onClick={() => {
                    setImportTab('json');
                    setImportError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    importTab === 'json'
                      ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </div>

              {/* Shared Defaults for Texto & Planilha */}
              {importTab !== 'json' && (
                <div className="p-4 bg-slate-50 dark:bg-[#16161B] border border-slate-200 dark:border-zinc-800 rounded-lg space-y-3">
                  <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    Classificação padrão do lote (usada quando não informada no texto ou planilha)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="imp-spec" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                        Grande Área
                      </label>
                      <select
                        id="imp-spec"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      >
                        {SPECIALTIES.map((spec) => (
                          <option key={spec.id} value={spec.id}>
                            {spec.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="imp-subarea" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                        Subárea
                      </label>
                      <input
                        id="imp-subarea"
                        type="text"
                        list="subarea-suggestions"
                        placeholder="Ex.: Cardiologia"
                        value={subarea}
                        onChange={(e) => setSubarea(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="imp-topic" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                        Tema da Aula
                      </label>
                      <input
                        id="imp-topic"
                        type="text"
                        list="lesson-suggestions"
                        placeholder="Ex.: Síndrome Coronariana Aguda"
                        value={subtopic}
                        onChange={(e) => setSubtopic(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="imp-inst" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                        Banca / Instituição
                      </label>
                      <input
                        id="imp-inst"
                        type="text"
                        list="common-institutions"
                        placeholder="ENARE, USP-SP..."
                        value={institution}
                        onChange={(e) => setInstitution(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="imp-year" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                        Ano
                      </label>
                      <input
                        id="imp-year"
                        type="number"
                        min={FIELD_LIMITS.questionYearMin}
                        max={FIELD_LIMITS.questionYearMax}
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="imp-diff" className="block text-[11px] text-slate-600 dark:text-zinc-400 mb-1">
                        Dificuldade
                      </label>
                      <select
                        id="imp-diff"
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      >
                        <option value="baixa">Baixa</option>
                        <option value="media">Média</option>
                        <option value="alta">Alta</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 1: Raw Exam Text */}
              {importTab === 'texto' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 dark:text-zinc-400">
                      Cole enunciado + alternativas (<code className="text-slate-800 dark:text-zinc-200 font-mono">A) B) C) D) E)</code>) +{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">Gabarito: B</code>. Separe questões com{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">---</code> ou numeração (<code className="text-slate-800 dark:text-zinc-200 font-mono">1.</code>, <code className="text-slate-800 dark:text-zinc-200 font-mono">2.</code>).
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRawExamInput(EXAMPLE_RAW_EXAM_TEXT);
                        setImportError(null);
                      }}
                      className="text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 font-medium hover:underline cursor-pointer shrink-0"
                    >
                      Preencher exemplo (2 questões)
                    </button>
                  </div>
                  <textarea
                    id="raw-exam-batch-input"
                    rows={11}
                    value={rawExamInput}
                    onChange={(e) => {
                      setRawExamInput(e.target.value);
                      setImportError(null);
                    }}
                    placeholder={'1. Enunciado do caso clínico...\nA) Alternativa A\nB) Alternativa B\nC) Alternativa C\nD) Alternativa D\nGabarito: B'}
                    className="w-full px-3 py-2.5 text-xs sm:text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                  />
                </div>
              )}

              {/* Tab 2: CSV / Excel Spreadsheet */}
              {importTab === 'planilha' && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed max-w-md">
                      Colunas aceitas: <code className="text-slate-800 dark:text-zinc-200 font-mono">enunciado</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">a</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">b</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">c</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">d</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">e</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">gabarito</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">banca</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">ano</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">especialidade</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">subarea</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">tema</code>,{' '}
                      <code className="text-slate-800 dark:text-zinc-200 font-mono">comentario</code>.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextFileDownload(
                          QUESTION_CSV_TEMPLATE,
                          'modelo-questoes-ph-residencia.csv',
                          'text/csv;charset=utf-8',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md hover:border-blue-400 dark:hover:border-red-500/50 cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                      <span>Baixar modelo CSV</span>
                    </button>
                  </div>

                  <div className="border-2 border-dashed border-slate-300 dark:border-zinc-700 rounded-xl p-6 text-center space-y-3 bg-slate-50 dark:bg-[#151519]">
                    <Upload className="w-7 h-7 text-blue-600 dark:text-red-400 mx-auto" />
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                        {spreadsheetFileName
                          ? `Arquivo carregado: ${spreadsheetFileName}`
                          : 'Suba sua planilha CSV ou Excel (.xlsx / .xls)'}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                        Até 50 questões por lote. Compatível com Excel (ponto-e-vírgula) e Google Planilhas (vírgula).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Selecionar planilha CSV / Excel</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.tsv,.xlsx,.xls"
                      onChange={handleSpreadsheetUpload}
                      className="hidden"
                      aria-label="Selecionar planilha de questões"
                    />
                  </div>
                </div>
              )}

              {/* Tab 3: JSON */}
              {importTab === 'json' && (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        Formato esperado (até 50 questões por lote)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setJsonInput(EXAMPLE_QUESTION_JSON_TEMPLATE);
                            setImportError(null);
                          }}
                          className="text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline cursor-pointer"
                        >
                          Preencher modelo de estrutura
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyTemplate}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          {copiedTemplate ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedTemplate ? 'Copiado' : 'Copiar modelo'}</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                      Valores aceitos em <code className="font-mono text-slate-800 dark:text-zinc-200">specialty</code>:{' '}
                      <code className="font-mono text-slate-800 dark:text-zinc-200">clinica_medica</code>,{' '}
                      <code className="font-mono text-slate-800 dark:text-zinc-200">cirurgia_geral</code>,{' '}
                      <code className="font-mono text-slate-800 dark:text-zinc-200">ginecologia_obstetricia</code>,{' '}
                      <code className="font-mono text-slate-800 dark:text-zinc-200">pediatria</code>,{' '}
                      <code className="font-mono text-slate-800 dark:text-zinc-200">preventiva</code>.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="json-batch-input" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                      Cole o JSON das questões
                    </label>
                    <textarea
                      id="json-batch-input"
                      rows={10}
                      value={jsonInput}
                      onChange={(e) => setJsonInput(e.target.value)}
                      placeholder='[ { "institution": "ENARE", "year": 2025, ... } ]'
                      className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Live Preview Counter */}
              {liveImportPreview.count > 0 && !importError && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-lg flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-mono tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>
                    {liveImportPreview.count}{' '}
                    {liveImportPreview.count === 1
                      ? 'questão identificada e pronta para importar'
                      : 'questões identificadas e prontas para importar'}
                  </span>
                </div>
              )}

              {(importError || liveImportPreview.error) && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {importError || liveImportPreview.error}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0E0E11] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          {mode === 'single' ? (
            <button
              type="submit"
              form="single-question-form"
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              {editingQuestion ? 'Salvar Alterações' : 'Salvar Questão'}
            </button>
          ) : (
            <button
              type="submit"
              form="import-batch-form"
              className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              {liveImportPreview.count > 0
                ? `Importar ${liveImportPreview.count} ${liveImportPreview.count === 1 ? 'Questão' : 'Questões'}`
                : 'Importar Questões'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
