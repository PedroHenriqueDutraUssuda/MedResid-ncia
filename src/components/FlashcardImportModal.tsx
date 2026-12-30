import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import type { CustomTopicBox, Flashcard, SpecialtyId } from '../types/study';
import {
  FIELD_LIMITS,
  SPECIALTIES,
  getFlashcardLessonTopicsForSubarea,
  getFlashcardSubareasForSpecialty,
} from '../utils/studyEngine';
import {
  FLASHCARD_CSV_TEMPLATE,
  extractSpreadsheetRowsFromArrayBuffer,
  parseCsvRows,
  parseFlashcardsFromSpreadsheetRows,
  parseImportedFlashcardsJson,
  parseRawFlashcardsText,
  triggerTextFileDownload,
  type FlashcardDraftInput,
} from '../utils/importExport';

interface FlashcardImportModalProps {
  isOpen: boolean;
  defaultSpecialty?: SpecialtyId;
  defaultSubarea?: string;
  defaultTopic?: string;
  existingFlashcards: Flashcard[];
  customTopics: CustomTopicBox[];
  onClose: () => void;
  onImportBatch: (drafts: FlashcardDraftInput[]) => void;
}

type ImportFormatTab = 'texto' | 'planilha' | 'json';

const EXAMPLE_RAW_FLASHCARDS = `Qual o tempo porta-balão ideal no IAMCSST em hospital com hemodinâmica? ; Até 90 minutos.
Quais os critérios de Light para definir exsudato pleural? ; Proteína pleural/sérica > 0,5, LDH pleural/sérical > 0,6 ou LDH pleural > 2/3 do limite superior sérico.
Qual a droga de escolha na crise convulsiva da eclâmpsia? ; Sulfato de magnésio (esquema de Pritchard ou Zuspan).`;

const EXAMPLE_JSON_FLASHCARDS = JSON.stringify(
  [
    {
      front: 'Qual o antídoto da intoxicação por benzodiazepínicos?',
      back: 'Flumazenil (evitar se uso crônico ou coingestão de tricíclicos pelo risco de convulsão).',
      specialty: 'clinica_medica',
      subarea: 'Emergências',
      topic: 'Intoxicações Exógenas',
    },
  ],
  null,
  2,
);

export const FlashcardImportModal: React.FC<FlashcardImportModalProps> = ({
  isOpen,
  defaultSpecialty = 'clinica_medica',
  defaultSubarea = '',
  defaultTopic = '',
  existingFlashcards,
  customTopics,
  onClose,
  onImportBatch,
}) => {
  const [formatTab, setFormatTab] = useState<ImportFormatTab>('texto');
  const [specialty, setSpecialty] = useState<SpecialtyId>(defaultSpecialty);
  const [subarea, setSubarea] = useState(defaultSubarea);
  const [topic, setTopic] = useState(defaultTopic);
  const [rawText, setRawText] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [spreadsheetFileName, setSpreadsheetFileName] = useState<string | null>(null);
  const [spreadsheetDrafts, setSpreadsheetDrafts] = useState<FlashcardDraftInput[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSpecialty(defaultSpecialty);
    setSubarea(defaultSubarea);
    setTopic(defaultTopic);
    setErrorMessage(null);
    setSpreadsheetFileName(null);
    setSpreadsheetDrafts([]);
    setRawText('');
    setJsonText('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, defaultSpecialty, defaultSubarea, defaultTopic, onClose]);

  const subareaSuggestions = useMemo(
    () => getFlashcardSubareasForSpecialty(specialty, existingFlashcards, customTopics),
    [specialty, existingFlashcards, customTopics],
  );

  const lessonSuggestions = useMemo(
    () => getFlashcardLessonTopicsForSubarea(specialty, subarea, existingFlashcards, customTopics),
    [specialty, subarea, existingFlashcards, customTopics],
  );

  const defaults = useMemo(
    () => ({
      specialty,
      subarea: subarea.trim() || 'Geral',
      topic: topic.trim() || 'Revisão Geral',
    }),
    [specialty, subarea, topic],
  );

  const livePreview = useMemo(() => {
    if (formatTab === 'texto') {
      if (!rawText.trim()) return { count: 0, error: null as string | null };
      const res = parseRawFlashcardsText(rawText, defaults);
      return { count: res.flashcards.length, error: res.error };
    }
    if (formatTab === 'planilha') {
      return { count: spreadsheetDrafts.length, error: null as string | null };
    }
    if (!jsonText.trim()) return { count: 0, error: null as string | null };
    const res = parseImportedFlashcardsJson(jsonText, defaults);
    return { count: res.flashcards.length, error: res.error };
  }, [formatTab, rawText, jsonText, spreadsheetDrafts, defaults]);

  if (!isOpen) return null;

  const handleSpreadsheetFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMessage(null);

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

      const { flashcards, error } = parseFlashcardsFromSpreadsheetRows(rows, defaults);
      if (error) {
        setErrorMessage(error);
        setSpreadsheetDrafts([]);
        setSpreadsheetFileName(file.name);
        return;
      }

      setSpreadsheetFileName(file.name);
      setSpreadsheetDrafts(flashcards);
    } catch {
      setErrorMessage('Não foi possível ler a planilha selecionada. Verifique se o arquivo CSV/Excel está válido.');
      setSpreadsheetDrafts([]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (formatTab === 'texto') {
      const { flashcards, error } = parseRawFlashcardsText(rawText, defaults);
      if (error) {
        setErrorMessage(error);
        return;
      }
      onImportBatch(flashcards);
      onClose();
      return;
    }

    if (formatTab === 'planilha') {
      if (spreadsheetDrafts.length === 0) {
        setErrorMessage('Selecione uma planilha CSV ou Excel (.xlsx) válida antes de importar.');
        return;
      }
      onImportBatch(spreadsheetDrafts);
      onClose();
      return;
    }

    const { flashcards, error } = parseImportedFlashcardsJson(jsonText, defaults);
    if (error) {
      setErrorMessage(error);
      return;
    }
    onImportBatch(flashcards);
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] bg-slate-900/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fc-import-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="fc-import-modal-title" className="text-lg font-semibold text-slate-900 dark:text-zinc-50">
              Importar Flashcards em Lote
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Cadastre dezenas de flashcards de uma vez por texto rápido, planilha CSV/Excel ou JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar importação de flashcards"
            className="p-2 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-6 pt-4 shrink-0">
          <div
            role="tablist"
            aria-label="Formato de importação de flashcards"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={formatTab === 'texto'}
              onClick={() => {
                setFormatTab('texto');
                setErrorMessage(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                formatTab === 'texto' ? 'bg-blue-600 dark:bg-[#DC2626] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Texto Rápido</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={formatTab === 'planilha'}
              onClick={() => {
                setFormatTab('planilha');
                setErrorMessage(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                formatTab === 'planilha' ? 'bg-blue-600 dark:bg-[#DC2626] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Planilha CSV / Excel</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={formatTab === 'json'}
              onClick={() => {
                setFormatTab('json');
                setErrorMessage(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                formatTab === 'json' ? 'bg-blue-600 dark:bg-[#DC2626] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <form id="fc-import-form" onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Shared Default Classification */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 dark:bg-[#16161B] border border-slate-200 dark:border-zinc-800 rounded-lg">
            <div>
              <label htmlFor="fci-spec" className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                Grande Área padrão
              </label>
              <select
                id="fci-spec"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              >
                {SPECIALTIES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fci-subarea" className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                Subárea padrão
              </label>
              <input
                id="fci-subarea"
                type="text"
                list="fci-subarea-list"
                placeholder="Ex.: Cardiologia"
                value={subarea}
                onChange={(e) => setSubarea(e.target.value)}
                maxLength={FIELD_LIMITS.flashcardSubareaMax}
                className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
              <datalist id="fci-subarea-list">
                {subareaSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="fci-topic" className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                Tema da Aula padrão
              </label>
              <input
                id="fci-topic"
                type="text"
                list="fci-topic-list"
                placeholder="Ex.: IAMCSST"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={FIELD_LIMITS.flashcardTopicMax}
                className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
              <datalist id="fci-topic-list">
                {lessonSuggestions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          {formatTab === 'texto' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-zinc-400">
                  Cole 1 card por linha (<code className="text-slate-800 dark:text-zinc-200 font-mono">Frente ; Verso</code>) ou blocos <code className="text-slate-800 dark:text-zinc-200 font-mono">P: ... / R: ...</code>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRawText(EXAMPLE_RAW_FLASHCARDS);
                    setErrorMessage(null);
                  }}
                  className="text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 font-medium hover:underline cursor-pointer"
                >
                  Preencher exemplo
                </button>
              </div>
              <textarea
                id="fci-raw-text"
                rows={9}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'Qual o tempo porta-balão ideal no IAMCSST? ; Até 90 minutos.\nQual a droga de escolha na eclâmpsia? ; Sulfato de magnésio.'}
                className="w-full px-3 py-2.5 text-xs sm:text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
            </div>
          )}

          {formatTab === 'planilha' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Colunas aceitas: <code className="text-slate-800 dark:text-zinc-200 font-mono">frente</code>,{' '}
                  <code className="text-slate-800 dark:text-zinc-200 font-mono">verso</code>,{' '}
                  <code className="text-slate-800 dark:text-zinc-200 font-mono">especialidade</code>,{' '}
                  <code className="text-slate-800 dark:text-zinc-200 font-mono">subarea</code>,{' '}
                  <code className="text-slate-800 dark:text-zinc-200 font-mono">tema</code>.
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerTextFileDownload(
                      FLASHCARD_CSV_TEMPLATE,
                      'modelo-flashcards-ph-residencia.csv',
                      'text/csv;charset=utf-8',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-white dark:bg-[#121216] border border-slate-300 dark:border-zinc-700 rounded-md hover:border-blue-400 dark:hover:border-red-500/50 cursor-pointer"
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
                      ? `Arquivo selecionado: ${spreadsheetFileName}`
                      : 'Envie sua planilha CSV ou Excel (.xlsx / .xls)'}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                    Até 100 flashcards por importação. Separadores vírgula (,) ou ponto-e-vírgula (;) detectados automaticamente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Escolher arquivo CSV / Excel</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.xlsx,.xls"
                  onChange={handleSpreadsheetFile}
                  className="hidden"
                  aria-label="Selecionar planilha de flashcards"
                />
              </div>
            </div>
          )}

          {formatTab === 'json' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-zinc-400">Cole um array JSON com campos front/back (ou frente/verso)</span>
                <button
                  type="button"
                  onClick={() => {
                    setJsonText(EXAMPLE_JSON_FLASHCARDS);
                    setErrorMessage(null);
                  }}
                  className="text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 font-medium hover:underline cursor-pointer"
                >
                  Preencher exemplo
                </button>
              </div>
              <textarea
                id="fci-json-text"
                rows={9}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder='[ { "front": "...", "back": "..." } ]'
                className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
            </div>
          )}

          {/* Live parsed preview */}
          {livePreview.count > 0 && !errorMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-lg flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200 font-mono tabular-nums">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>
                {livePreview.count}{' '}
                {livePreview.count === 1 ? 'flashcard pronto para importar' : 'flashcards prontos para importar'}
              </span>
            </div>
          )}

          {(errorMessage || livePreview.error) && (
            <div
              role="alert"
              className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/35 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errorMessage || livePreview.error}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0E0E11] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="fc-import-form"
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
          >
            {livePreview.count > 0
              ? `Importar ${livePreview.count} ${livePreview.count === 1 ? 'Flashcard' : 'Flashcards'}`
              : 'Importar Flashcards'}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
