import React, { useMemo, useState } from 'react';
import { FileDown, Plus, Search, Trash2, X } from 'lucide-react';
import type { ClinicalNote, SpecialtyId } from '../types/study';
import {
  FIELD_LIMITS,
  SPECIALTIES,
  SPECIALTY_MAP,
  validateNoteInput,
} from '../utils/studyEngine';

interface NotesViewProps {
  notes: ClinicalNote[];
  onCreateNote: (input: Omit<ClinicalNote, 'id' | 'updatedDate'>) => void;
  onDeleteNote: (noteId: string) => void;
  onExportNotesPdf?: () => void;
}

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  onCreateNote,
  onDeleteNote,
  onExportNotesPdf,
}) => {
  const [specialtyFilter, setSpecialtyFilter] = useState<SpecialtyId | 'todas'>('todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [specialty, setSpecialty] = useState<SpecialtyId>('clinica_medica');
  const [topic, setTopic] = useState('');
  const [content, setContent] = useState('');
  const [highYieldPearl, setHighYieldPearl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (specialtyFilter !== 'todas' && n.specialty !== specialtyFilter) return false;
      if (q) {
        const hay = `${n.title} ${n.topic} ${n.content} ${n.highYieldPearl}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, specialtyFilter, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateNoteInput({ title, topic, content, highYieldPearl });
    if (err) {
      setFormError(err);
      return;
    }
    onCreateNote({
      title: title.trim(),
      specialty,
      topic: topic.trim(),
      content: content.trim(),
      highYieldPearl: highYieldPearl.trim(),
    });
    setTitle('');
    setTopic('');
    setContent('');
    setHighYieldPearl('');
    setFormError(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Caderno Clínico
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
            Organize resumos dirigidos, fluxogramas escritos e pontos de prova por grande área.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onExportNotesPdf && notes.length > 0 && (
            <button
              type="button"
              onClick={onExportNotesPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-blue-600 dark:text-red-400" />
              <span>Exportar PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowForm((s) => !s);
              setFormError(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Fechar formulário' : 'Nova Anotação'}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <select
          aria-label="Filtrar anotações por especialidade"
          value={specialtyFilter}
          onChange={(e) => setSpecialtyFilter(e.target.value as SpecialtyId | 'todas')}
          className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 sm:w-64 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
        >
          <option value="todas">Todas as Áreas</option>
          {SPECIALTIES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Buscar no caderno clínico"
            placeholder="Buscar por título, tema ou conduta..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
          />
        </div>
      </div>

      {/* New Note Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">Nova Anotação Clínica</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="note-title" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Título
              </label>
              <input
                id="note-title"
                type="text"
                placeholder="Ex.: Conduta na Hemorragia Digestiva Alta"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={FIELD_LIMITS.noteTitleMax}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="note-spec" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Especialidade
              </label>
              <select
                id="note-spec"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
              >
                {SPECIALTIES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="note-topic" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Subtema
            </label>
            <input
              id="note-topic"
              type="text"
              placeholder="Ex.: Gastroenterologia"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={FIELD_LIMITS.noteTopicMax}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="note-content" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Resumo Clínico
            </label>
            <textarea
              id="note-content"
              rows={5}
              placeholder="Condutas, critérios diagnósticos, doses e fluxogramas..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={FIELD_LIMITS.noteContentMax}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 leading-relaxed focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="note-pearl" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
              Ponto de Prova (opcional)
            </label>
            <input
              id="note-pearl"
              type="text"
              placeholder="O detalhe que as bancas mais cobram neste tema..."
              value={highYieldPearl}
              onChange={(e) => setHighYieldPearl(e.target.value)}
              maxLength={FIELD_LIMITS.notePearlMax}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] cursor-pointer"
            >
              Salvar Anotação
            </button>
          </div>
        </form>
      )}

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <section className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-zinc-200">Nenhuma anotação encontrada</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
            Crie sua primeira ficha de revisão clínica para consolidar os temas que mais caem.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredNotes.map((note) => (
            <article
              key={note.id}
              className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-600 dark:text-zinc-400">
                      {SPECIALTY_MAP[note.specialty].label} · {note.topic} ·{' '}
                      <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-500">{note.updatedDate}</span>
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50 mt-1">
                      {note.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    aria-label={`Excluir anotação ${note.title}`}
                    className="p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 rounded-md shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                  {note.content}
                </p>
              </div>

              {note.highYieldPearl && (
                <div className="pt-3 border-t border-slate-200 dark:border-zinc-800/80 text-xs text-slate-700 dark:text-zinc-300">
                  <span className="font-semibold text-blue-600 dark:text-red-400">Ponto de prova: </span>
                  {note.highYieldPearl}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
