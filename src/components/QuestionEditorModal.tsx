import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileJson, Plus, X } from 'lucide-react';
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
import { EXAMPLE_QUESTION_JSON_TEMPLATE } from '../data/medicalBank';

interface QuestionEditorModalProps {
  isOpen: boolean;
  initialMode?: 'single' | 'import';
  editingQuestion?: MedicalQuestion | null;
  prefill?: QuestionPrefillContext | null;
  existingQuestions?: MedicalQuestion[];
  customTopics?: CustomTopicBox[];
  onClose: () => void;
  onSaveSingle: (draft: QuestionDraftInput, existingId?: string) => void;
  onImportBatch: (drafts: QuestionDraftInput[]) => void;
}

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

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  isOpen,
  initialMode = 'single',
  editingQuestion = null,
  prefill = null,
  existingQuestions = [],
  customTopics = [],
  onClose,
  onSaveSingle,
  onImportBatch,
}) => {
  const [mode, setMode] = useState<'single' | 'import'>(initialMode);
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

  const [jsonInput, setJsonInput] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const subareaSuggestions = useMemo(
    () => getSubareasForSpecialty(specialty, existingQuestions, customTopics),
    [specialty, existingQuestions, customTopics],
  );

  const lessonSuggestions = useMemo(
    () => getLessonTopicsForSubarea(specialty, subarea, existingQuestions, customTopics),
    [specialty, subarea, existingQuestions, customTopics],
  );

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setImportError(null);
    setCopiedTemplate(false);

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

  const handleSubmitImport = (e: React.FormEvent) => {
    e.preventDefault();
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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-[#121216] border border-zinc-800 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="question-modal-title" className="text-lg font-semibold text-zinc-50">
              {editingQuestion ? 'Editar Questão' : 'Adicionar Questões ao Banco'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Cadastre enunciado, metadados da banca e comentário individual para cada alternativa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher (only when creating new) */}
        {!editingQuestion && (
          <div className="px-6 pt-4 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 bg-[#18181D] border border-zinc-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'single'
                    ? 'bg-[#DC2626] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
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
                    ? 'bg-[#DC2626] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>Importar Lote JSON</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {mode === 'single' ? (
            <form id="single-question-form" onSubmit={handleSubmitSingle} noValidate className="space-y-5">
              {/* Row 1: Specialty, Institution, Year */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="q-specialty" className="block text-xs font-medium text-zinc-300 mb-1">
                    Especialidade (Grande Área)
                  </label>
                  <select
                    id="q-specialty"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  >
                    {SPECIALTIES.map((spec) => (
                      <option key={spec.id} value={spec.id}>
                        {spec.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="q-institution" className="block text-xs font-medium text-zinc-300 mb-1">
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
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                  />
                  <datalist id="common-institutions">
                    {COMMON_INSTITUTIONS.map((inst) => (
                      <option key={inst} value={inst} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="q-year" className="block text-xs font-medium text-zinc-300 mb-1">
                    Ano da Prova
                  </label>
                  <input
                    id="q-year"
                    type="number"
                    min={FIELD_LIMITS.questionYearMin}
                    max={FIELD_LIMITS.questionYearMax}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Subarea, Lesson Topic & Difficulty */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="q-subarea" className="block text-xs font-medium text-zinc-300 mb-1">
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
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                  />
                  <datalist id="subarea-suggestions">
                    {subareaSuggestions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="q-subtopic" className="block text-xs font-medium text-zinc-300 mb-1">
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
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                  />
                  <datalist id="lesson-suggestions">
                    {lessonSuggestions.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="q-difficulty" className="block text-xs font-medium text-zinc-300 mb-1">
                    Dificuldade
                  </label>
                  <select
                    id="q-difficulty"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 focus:border-red-500 focus:outline-none"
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
                  <label htmlFor="q-vignette" className="block text-xs font-medium text-zinc-300">
                    Enunciado / Caso Clínico
                  </label>
                  <span className="text-xs font-mono tabular-nums text-zinc-500">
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
                  className="w-full px-3 py-2.5 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 leading-relaxed focus:border-red-500 focus:outline-none"
                />
              </div>

              {/* Alternatives + Per-Option Comments */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-50">
                      Alternativas e Comentários Detalhados
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Marque o gabarito e explique por que cada alternativa está correta ou incorreta.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-[#18181D] border border-zinc-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleOptionCountChange(4)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        optionCount === 4 ? 'bg-[#DC2626] text-white' : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      4 opções (A–D)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOptionCountChange(5)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        optionCount === 5 ? 'bg-[#DC2626] text-white' : 'text-zinc-400 hover:text-zinc-100'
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
                            ? 'border-emerald-500/50 bg-emerald-500/[0.06]'
                            : 'border-zinc-800 bg-[#16161B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <label
                            htmlFor={`q-opt-${letter}`}
                            className="text-xs font-semibold text-zinc-100"
                          >
                            Alternativa {letter}
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer text-zinc-300">
                            <input
                              type="radio"
                              name="correctOption"
                              checked={isCorrect}
                              onChange={() => setCorrectIndex(idx)}
                              className="accent-emerald-500"
                            />
                            <span className={isCorrect ? 'text-emerald-400 font-semibold' : ''}>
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
                          className="w-full px-3 py-2 text-sm bg-[#121216] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                        />

                        <div className="mt-2.5">
                          <label
                            htmlFor={`q-comment-${letter}`}
                            className="block text-xs font-medium text-zinc-400 mb-1"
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
                            className="w-full px-3 py-2 text-xs sm:text-sm bg-[#121216] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 leading-relaxed focus:border-red-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Key Takeaway */}
              <div>
                <label htmlFor="q-takeaway" className="block text-xs font-medium text-zinc-300 mb-1">
                  Ponto-Chave de Prova (opcional)
                </label>
                <input
                  id="q-takeaway"
                  type="text"
                  placeholder="Ex.: IAMCSST em hospital com hemodinâmica -> ICP primária em até 90 min."
                  value={keyTakeaway}
                  onChange={(e) => setKeyTakeaway(e.target.value)}
                  maxLength={FIELD_LIMITS.questionTakeawayMax}
                  className="w-full px-3 py-2 text-sm bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-500/10 border border-rose-500/35 rounded-lg text-xs font-medium text-rose-300"
                >
                  {formError}
                </div>
              )}
            </form>
          ) : (
            <form id="import-json-form" onSubmit={handleSubmitImport} className="space-y-4">
              <div className="p-4 bg-[#18181D] border border-zinc-800 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100">
                    Formato esperado (até 50 questões por lote)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setJsonInput(EXAMPLE_QUESTION_JSON_TEMPLATE);
                        setImportError(null);
                      }}
                      className="text-xs font-medium text-red-400 hover:text-red-300 hover:underline cursor-pointer"
                    >
                      Preencher modelo de estrutura
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyTemplate}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-200 bg-[#121216] border border-zinc-700 rounded-md hover:bg-zinc-800 cursor-pointer"
                    >
                      {copiedTemplate ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedTemplate ? 'Copiado' : 'Copiar modelo'}</span>
                    </button>
                  </div>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Valores aceitos em <code className="font-mono text-zinc-200">specialty</code>:{' '}
                  <code className="font-mono text-zinc-200">clinica_medica</code>,{' '}
                  <code className="font-mono text-zinc-200">cirurgia_geral</code>,{' '}
                  <code className="font-mono text-zinc-200">ginecologia_obstetricia</code>,{' '}
                  <code className="font-mono text-zinc-200">pediatria</code>,{' '}
                  <code className="font-mono text-zinc-200">preventiva</code>.
                </p>
              </div>

              <div>
                <label htmlFor="json-batch-input" className="block text-xs font-medium text-zinc-300 mb-1">
                  Cole o JSON das questões
                </label>
                <textarea
                  id="json-batch-input"
                  rows={12}
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder='[ { "institution": "ENARE", "year": 2025, ... } ]'
                  className="w-full px-3 py-2.5 text-xs font-mono bg-[#18181D] border border-zinc-700 rounded-lg text-zinc-100 placeholder:text-zinc-500 leading-relaxed focus:border-red-500 focus:outline-none"
                />
              </div>

              {importError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-500/10 border border-rose-500/35 rounded-lg text-xs font-medium text-rose-300"
                >
                  {importError}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 bg-[#0E0E11] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-zinc-300 bg-[#18181D] border border-zinc-700 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          {mode === 'single' ? (
            <button
              type="submit"
              form="single-question-form"
              className="px-5 py-2 text-sm font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              {editingQuestion ? 'Salvar Alterações' : 'Salvar Questão'}
            </button>
          ) : (
            <button
              type="submit"
              form="import-json-form"
              className="px-5 py-2 text-sm font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
            >
              Importar Questões
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
