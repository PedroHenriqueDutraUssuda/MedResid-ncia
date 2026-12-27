import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileDown,
  FileText,
  HardDriveDownload,
  Upload,
  X,
} from 'lucide-react';
import type { LocalWorkspaceState } from '../lib/studyStorage';
import {
  mergeWorkspaces,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
  summarizeBackupStats,
  triggerTextFileDownload,
} from '../utils/importExport';
import { getLocalDateString } from '../utils/studyEngine';

interface BackupExportModalProps {
  isOpen: boolean;
  workspace: LocalWorkspaceState;
  onClose: () => void;
  onRestoreWorkspace: (nextWorkspace: LocalWorkspaceState, mode: 'merge' | 'replace') => void;
  onExportClinicalPdf: () => void;
  onExportErrorPdf: () => void;
}

export const BackupExportModal: React.FC<BackupExportModalProps> = ({
  isOpen,
  workspace,
  onClose,
  onRestoreWorkspace,
  onExportClinicalPdf,
  onExportErrorPdf,
}) => {
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    parsed: LocalWorkspaceState;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(() => summarizeBackupStats(workspace), [workspace]);
  const pendingStats = useMemo(
    () => (pendingRestore ? summarizeBackupStats(pendingRestore.parsed) : null),
    [pendingRestore],
  );

  useEffect(() => {
    if (!isOpen) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setPendingRestore(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDownloadBackup = () => {
    const json = serializeWorkspaceBackup(workspace);
    const filename = `ph-residencia-backup-${getLocalDateString()}.json`;
    triggerTextFileDownload(json, filename, 'application/json;charset=utf-8');
    setErrorMessage(null);
    setStatusMessage(`Backup salvo em "${filename}". Guarde este arquivo em local seguro.`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const text = await file.text();
      const { workspace: parsed, error } = parseWorkspaceBackup(text, workspace.profile);
      if (error || !parsed) {
        setErrorMessage(error ?? 'Não foi possível ler o arquivo de backup.');
        setStatusMessage(null);
        setPendingRestore(null);
        return;
      }
      setErrorMessage(null);
      setStatusMessage(null);
      setPendingRestore({ filename: file.name, parsed });
    } catch {
      setErrorMessage('Falha ao ler o arquivo selecionado. Tente novamente.');
      setPendingRestore(null);
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    const finalWorkspace =
      restoreMode === 'merge'
        ? mergeWorkspaces(workspace, pendingRestore.parsed)
        : pendingRestore.parsed;

    onRestoreWorkspace(finalWorkspace, restoreMode);
    setPendingRestore(null);
    setErrorMessage(null);
    setStatusMessage(
      restoreMode === 'merge'
        ? 'Backup mesclado com sucesso aos seus dados atuais.'
        : 'Backup restaurado com sucesso (dados anteriores substituídos).',
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bg-[#121216] border border-zinc-800 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-red-600/15 border border-red-500/30 flex items-center justify-center shrink-0">
              <HardDriveDownload className="w-4 h-4 text-red-400" />
            </div>
            <div className="min-w-0">
              <h2 id="backup-modal-title" className="text-base sm:text-lg font-semibold text-zinc-50">
                Backup Completo &amp; Exportação PDF
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Exporte ou restaure todo o seu banco em um único arquivo seguro, ou gere PDFs para impressão.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de backup"
            className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Inventory Strip */}
          <section aria-label="Resumo dos dados armazenados" className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Seu banco atual
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#18181D] border border-zinc-800 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400">Questões</div>
                <div className="text-lg font-bold font-mono tabular-nums text-zinc-50 mt-0.5">
                  {stats.questions}
                </div>
              </div>
              <div className="bg-[#18181D] border border-zinc-800 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400">Erros pendentes</div>
                <div className="text-lg font-bold font-mono tabular-nums text-red-400 mt-0.5">
                  {stats.errors}
                </div>
              </div>
              <div className="bg-[#18181D] border border-zinc-800 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400">Flashcards</div>
                <div className="text-lg font-bold font-mono tabular-nums text-zinc-50 mt-0.5">
                  {stats.flashcards}
                </div>
              </div>
              <div className="bg-[#18181D] border border-zinc-800 rounded-lg p-3">
                <div className="text-[11px] text-zinc-400">Notas / Tarefas</div>
                <div className="text-lg font-bold font-mono tabular-nums text-zinc-50 mt-0.5">
                  {stats.notes} / {stats.tasks}
                </div>
              </div>
            </div>
            <div className="text-xs text-zinc-500 font-mono tabular-nums">
              Simulados: {stats.simulados} · Horas líquidas acumuladas: {stats.studyTimeLabel}
            </div>
          </section>

          {/* Status & Error Feedback */}
          {statusMessage && (
            <div
              role="status"
              className="p-3.5 bg-emerald-500/10 border border-emerald-500/35 rounded-lg flex items-start gap-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 bg-rose-500/10 border border-rose-500/35 rounded-lg flex items-start gap-2.5 text-xs text-rose-200"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Section 1: Single-File Complete Backup (.json) */}
          <section className="bg-[#16161B] border border-zinc-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-50">
                1. Backup Completo de Segurança (.json)
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Inclui todas as suas questões, tentativas e erros, flashcards SM-2, notas do Caderno Clínico, Cronograma 2027, simulados e horas líquidas do Pomodoro.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-[#B91C1C] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Exportar Backup (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-zinc-100 bg-[#18181D] border border-zinc-700 rounded-lg hover:border-red-500/50 hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-red-400" />
                <span>Importar Backup (.json)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Selecionar arquivo JSON de backup"
              />
            </div>

            {/* Pending Restore Confirmation Box */}
            {pendingRestore && pendingStats && (
              <div className="p-4 bg-[#121216] border border-red-500/40 rounded-lg space-y-3">
                <div className="text-xs font-semibold text-zinc-100">
                  Arquivo pronto para restauração: <span className="text-red-400 font-mono">{pendingRestore.filename}</span>
                </div>
                <div className="text-xs text-zinc-400 font-mono tabular-nums">
                  {pendingStats.questions} questões · {pendingStats.flashcards} flashcards · {pendingStats.notes} notas · {pendingStats.tasks} tarefas · {pendingStats.studyTimeLabel}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-xs ${
                      restoreMode === 'merge'
                        ? 'border-red-500/60 bg-red-600/10 text-zinc-100'
                        : 'border-zinc-800 bg-[#18181D] text-zinc-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'merge'}
                      onChange={() => setRestoreMode('merge')}
                      className="mt-0.5 accent-red-600"
                    />
                    <span>
                      <strong className="block text-zinc-100">Mesclar (recomendado)</strong>
                      Mantém seus dados atuais e adiciona o que vier do arquivo.
                    </span>
                  </label>
                  <label
                    className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer text-xs ${
                      restoreMode === 'replace'
                        ? 'border-red-500/60 bg-red-600/10 text-zinc-100'
                        : 'border-zinc-800 bg-[#18181D] text-zinc-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'replace'}
                      onChange={() => setRestoreMode('replace')}
                      className="mt-0.5 accent-red-600"
                    />
                    <span>
                      <strong className="block text-zinc-100">Substituir tudo</strong>
                      Troca o banco atual exatamente pelo conteúdo do arquivo.
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="px-3 py-1.5 text-xs font-medium text-zinc-300 bg-[#18181D] border border-zinc-700 rounded-md hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRestore}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#DC2626] rounded-md hover:bg-[#B91C1C] cursor-pointer"
                  >
                    Confirmar restauração
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 2: Printable PDF Exports */}
          <section className="bg-[#16161B] border border-zinc-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-50">
                2. Gerar PDF para Estudo / Impressão
              </h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Gera uma folha limpa em A4 formatada para salvar em PDF pelo navegador (escolha &ldquo;Salvar como PDF&rdquo; na janela de impressão).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onExportClinicalPdf}
                className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-zinc-700/80 bg-[#18181D] hover:border-red-500/50 hover:bg-zinc-800/80 transition-colors text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span>PDF do Caderno Clínico</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    {stats.notes} {stats.notes === 1 ? 'anotação' : 'anotações'}
                  </div>
                </div>
                <FileDown className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onExportErrorPdf}
                className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-zinc-700/80 bg-[#18181D] hover:border-red-500/50 hover:bg-zinc-800/80 transition-colors text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                    <span>PDF do Caderno de Erros</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    {stats.errors} {stats.errors === 1 ? 'erro pendente' : 'erros pendentes'}
                  </div>
                </div>
                <FileDown className="w-4 h-4 text-zinc-400 shrink-0" />
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-zinc-800 bg-[#0E0E11] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-200 bg-[#18181D] border border-zinc-700 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
