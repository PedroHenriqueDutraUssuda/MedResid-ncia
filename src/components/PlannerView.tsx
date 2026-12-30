import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Plus,
  Repeat,
  Square,
  Trash2,
} from 'lucide-react';
import type { SpecialtyId, StudyTask } from '../types/study';
import {
  FIELD_LIMITS,
  MONTHS_PT_BR,
  PLANNER_YEAR,
  SPECIALTIES,
  SPECIALTY_MAP,
  WEEKDAY_SUN_FIRST,
  buildCalendarMonthGrid,
  calculateMonthStudyProgress,
  calculateWeeklyStudyProgress,
  formatDateLongPtBr,
  getDayOfWeekFromDateString,
  isSpacedReviewTaskTitle,
  resolveTaskScheduledDate,
  validateStudyTaskInput,
} from '../utils/studyEngine';

interface PlannerViewProps {
  tasks: StudyTask[];
  examDate?: string;
  onCreateTask: (input: Omit<StudyTask, 'id' | 'completed'>) => void;
  onScheduleSpacedReviews?: (input: {
    topic: string;
    specialty: SpecialtyId;
    baseDate?: string;
    durationMinutes?: number;
  }) => number;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
}

type CalendarViewMode = 'mensal' | 'anual';

const DURATION_PRESETS = [30, 60, 90, 120] as const;

export const PlannerView: React.FC<PlannerViewProps> = ({
  tasks,
  examDate,
  onCreateTask,
  onScheduleSpacedReviews,
  onToggleTask,
  onDeleteTask,
}) => {
  const [viewMode, setViewMode] = useState<CalendarViewMode>('mensal');
  const [activeMonth, setActiveMonth] = useState<number>(0); // 0 = Janeiro 2027 .. 11 = Dezembro 2027
  const [selectedDate, setSelectedDate] = useState<string>('2027-01-04');

  // Add-activity form state for the selected day
  const [title, setTitle] = useState('');
  const [specialty, setSpecialty] = useState<SpecialtyId>('clinica_medica');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [autoScheduleReviews, setAutoScheduleReviews] = useState(true);
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Index tasks by exact YYYY-MM-DD date in 2027
  const tasksByDate = useMemo(() => {
    const map: Record<string, StudyTask[]> = {};
    for (const task of tasks) {
      const dateStr = resolveTaskScheduledDate(task);
      if (!map[dateStr]) map[dateStr] = [];
      map[dateStr].push(task);
    }
    return map;
  }, [tasks]);

  // Monthly task counts for the 12-month strip
  const monthCounts = useMemo(() => {
    return MONTHS_PT_BR.map((m) => calculateMonthStudyProgress(tasks, m.index));
  }, [tasks]);

  const yearProgress = useMemo(() => calculateWeeklyStudyProgress(tasks), [tasks]);
  const activeMonthProgress = monthCounts[activeMonth];
  const monthGrid = useMemo(
    () => buildCalendarMonthGrid(PLANNER_YEAR, activeMonth),
    [activeMonth],
  );

  const selectedDayTasks = tasksByDate[selectedDate] ?? [];
  const selectedDayMinutes = selectedDayTasks.reduce((sum, t) => sum + t.durationMinutes, 0);

  const handleSelectMonth = (monthIndex: number) => {
    const clamped = Math.min(11, Math.max(0, monthIndex));
    setActiveMonth(clamped);
    // Keep selected date inside the newly chosen month (day 1 if current selection is outside)
    const prefix = `${PLANNER_YEAR}-${String(clamped + 1).padStart(2, '0')}-`;
    if (!selectedDate.startsWith(prefix)) {
      setSelectedDate(`${prefix}01`);
    }
    setFormError(null);
  };

  const handleSelectDate = (dateStr: string, switchToMonthly = false) => {
    if (!dateStr.startsWith(`${PLANNER_YEAR}-`)) return;
    const monthPart = Number(dateStr.slice(5, 7)) - 1;
    if (monthPart >= 0 && monthPart <= 11) {
      setActiveMonth(monthPart);
    }
    setSelectedDate(dateStr);
    setFormError(null);
    if (switchToMonthly) {
      setViewMode('mensal');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(durationMinutes);
    const err = validateStudyTaskInput({
      title,
      durationMinutes: mins,
      scheduledDate: selectedDate,
    });
    if (err) {
      setFormError(err);
      return;
    }

    const cleanTitle = title.trim();
    onCreateTask({
      title: cleanTitle,
      specialty,
      dayOfWeek: getDayOfWeekFromDateString(selectedDate),
      scheduledDate: selectedDate,
      durationMinutes: mins,
    });
    if (autoScheduleReviews && onScheduleSpacedReviews && !isSpacedReviewTaskTitle(cleanTitle)) {
      const createdCount = onScheduleSpacedReviews({
        topic: cleanTitle,
        specialty,
        baseDate: selectedDate,
        durationMinutes: Math.min(60, Math.max(20, Math.round(mins / 2))),
      });
      if (createdCount > 0) {
        setReviewFeedback(
          `Atividade salva + ${createdCount} revisões automáticas (1 / 7 / 15 / 30 dias) agendadas para "${cleanTitle}".`,
        );
      } else {
        setReviewFeedback(`Atividade "${cleanTitle}" adicionada ao calendário.`);
      }
    } else {
      setReviewFeedback(`Atividade "${cleanTitle}" adicionada ao calendário.`);
    }
    setTitle('');
    setDurationMinutes('60');
    setFormError(null);
  };

  const handleToggleWithAutoReview = (task: StudyTask) => {
    const isCompleting = !task.completed;
    onToggleTask(task.id);
    if (isCompleting && onScheduleSpacedReviews && !isSpacedReviewTaskTitle(task.title)) {
      const createdCount = onScheduleSpacedReviews({
        topic: task.title,
        specialty: task.specialty,
        baseDate: resolveTaskScheduledDate(task),
        durationMinutes: Math.min(60, Math.max(20, Math.round(task.durationMinutes / 2))),
      });
      if (createdCount > 0) {
        setReviewFeedback(
          `Aula concluída! ${createdCount} revisões automáticas (1 / 7 / 15 / 30 dias) agendadas para "${task.title}".`,
        );
      }
    }
  };

  const activeMonthMeta = MONTHS_PT_BR[activeMonth];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Cronograma {PLANNER_YEAR}
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 tabular-nums">
            Calendário completo de {PLANNER_YEAR} separado por mês. Selecione qualquer dia para planejar o que você vai estudar.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-400">
            <span className="text-slate-800 dark:text-zinc-200 font-semibold">
              {yearProgress.completedTasks}/{yearProgress.totalTasks} atividades concluídas ({yearProgress.completionPercent}%)
            </span>
            <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">·</span>
            <span>
              {(yearProgress.completedMinutes / 60).toFixed(1)}h de{' '}
              {(yearProgress.plannedMinutes / 60).toFixed(1)}h planejadas em {PLANNER_YEAR}
            </span>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div
          role="tablist"
          aria-label="Modo de visualização do calendário de 2027"
          className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg self-start md:self-auto shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'mensal'}
            onClick={() => setViewMode('mensal')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'mensal'
                ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Mês a Mês</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'anual'}
            onClick={() => setViewMode('anual')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'anual'
                ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Ano Inteiro (12 Meses)</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          VIEW 1: MÊS A MÊS (12-Month Strip + Full Monthly Grid + Day Agenda)
      ===================================================================== */}
      {viewMode === 'mensal' && (
        <div className="space-y-5">
          {/* 12-Month Selector Bar */}
          <nav
            aria-label="Meses do calendário de 2027"
            className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-2"
          >
            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
              {MONTHS_PT_BR.map((month) => {
                const isSelected = activeMonth === month.index;
                const count = monthCounts[month.index].totalTasks;
                return (
                  <button
                    key={month.index}
                    type="button"
                    onClick={() => handleSelectMonth(month.index)}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`px-2 py-2 rounded-lg text-xs font-medium transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600 dark:bg-[#DC2626] text-white font-semibold'
                        : 'bg-slate-50 dark:bg-[#18181D] text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-950 dark:hover:text-zinc-50'
                    }`}
                  >
                    <span>{month.shortName}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        isSelected
                          ? 'text-blue-100 dark:text-red-100'
                          : count > 0
                            ? 'text-blue-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-zinc-600'
                      }`}
                    >
                      {count > 0 ? `${count} atv.` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Main 2-Column Calendar + Selected Day Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Full Month Calendar Grid */}
            <section
              aria-label={`Calendário de ${activeMonthMeta.name} de ${PLANNER_YEAR}`}
              className="lg:col-span-8 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden"
            >
              {/* Month Toolbar */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-50">
                    {activeMonthMeta.name} de {PLANNER_YEAR}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                    {activeMonthProgress.totalTasks === 0
                      ? 'Nenhuma atividade agendada neste mês'
                      : `${activeMonthProgress.completedTasks}/${activeMonthProgress.totalTasks} concluídas · ${(activeMonthProgress.plannedMinutes / 60).toFixed(1)}h planejadas`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeMonth === 0}
                    onClick={() => handleSelectMonth(activeMonth - 1)}
                    aria-label="Mês anterior de 2027"
                    className="p-2 text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={activeMonth === 11}
                    onClick={() => handleSelectMonth(activeMonth + 1)}
                    aria-label="Próximo mês de 2027"
                    className="p-2 text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Weekday Column Headers */}
              <div className="grid grid-cols-7 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#0E0E11]">
                {WEEKDAY_SUN_FIRST.map((wd) => (
                  <div
                    key={wd}
                    className="py-2.5 text-center text-xs font-medium text-slate-600 dark:text-zinc-400"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Day Cells Grid */}
              <div className="grid grid-cols-7 gap-px bg-slate-100 dark:bg-zinc-800/70">
                {monthGrid.map((cell) => {
                  const isIn2027 = cell.dateStr.startsWith(`${PLANNER_YEAR}-`);
                  const dayTasks = isIn2027 ? tasksByDate[cell.dateStr] ?? [] : [];
                  const isSelected = cell.dateStr === selectedDate;
                  const isExamDay = examDate === cell.dateStr;
                  const completedCount = dayTasks.filter((t) => t.completed).length;

                  if (!cell.isCurrentMonth) {
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={!isIn2027}
                        onClick={() => isIn2027 && handleSelectDate(cell.dateStr)}
                        aria-label={
                          isIn2027 ? `Ir para ${formatDateLongPtBr(cell.dateStr)}` : `Dia fora de ${PLANNER_YEAR}`
                        }
                        className="min-h-[82px] sm:min-h-[96px] p-2 text-left bg-slate-50 dark:bg-[#0C0C0F] text-slate-400 dark:text-zinc-700 hover:bg-slate-100 dark:hover:bg-[#141418] disabled:hover:bg-slate-50 dark:disabled:hover:bg-[#0C0C0F] disabled:cursor-default transition-colors flex flex-col justify-between cursor-pointer"
                      >
                        <span className="text-xs font-mono tabular-nums">{cell.day}</span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => handleSelectDate(cell.dateStr)}
                      aria-label={`${formatDateLongPtBr(cell.dateStr)}, ${dayTasks.length} ${
                        dayTasks.length === 1 ? 'atividade' : 'atividades'
                      }`}
                      aria-pressed={isSelected}
                      className={`min-h-[82px] sm:min-h-[96px] p-2 text-left transition-colors flex flex-col justify-between gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-red-500 ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-[#201215] ring-1 ring-inset ring-blue-500 dark:ring-red-500'
                          : 'bg-white dark:bg-[#121216] hover:bg-slate-100 dark:hover:bg-[#18181D]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span
                          className={`text-xs font-mono tabular-nums font-semibold ${
                            isSelected
                              ? 'text-blue-600 dark:text-red-400'
                              : isExamDay
                                ? 'text-blue-600 dark:text-red-400'
                                : 'text-slate-800 dark:text-zinc-200'
                          }`}
                        >
                          {cell.day}
                        </span>

                        {isExamDay ? (
                          <span className="text-[10px] font-semibold text-blue-600 dark:text-red-400 truncate">
                            Prova
                          </span>
                        ) : dayTasks.length > 0 ? (
                          <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                            {completedCount}/{dayTasks.length}
                          </span>
                        ) : null}
                      </div>

                      {dayTasks.length > 0 && (
                        <div className="space-y-1 w-full min-w-0">
                          {dayTasks.slice(0, 2).map((task) => {
                            const specMeta = SPECIALTY_MAP[task.specialty];
                            return (
                              <div
                                key={task.id}
                                className={`flex items-center gap-1 text-[11px] leading-tight truncate ${
                                  task.completed ? 'line-through text-slate-500 dark:text-zinc-500' : 'text-slate-800 dark:text-zinc-200'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: specMeta.accentColor }}
                                />
                                <span className="truncate">{task.title}</span>
                              </div>
                            );
                          })}
                          {dayTasks.length > 2 && (
                            <div className="text-[10px] font-mono tabular-nums text-blue-600 dark:text-red-400">
                              +{dayTasks.length - 2} mais
                            </div>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Right: Selected Day Details & Add Activity Form */}
            <aside
              aria-label="Atividades do dia selecionado"
              className="lg:col-span-4 space-y-4"
            >
              {/* Selected Date Header & Quick-Add Form */}
              <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
                <div className="pb-3.5 border-b border-slate-200 dark:border-zinc-800/80">
                  <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-red-400">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Dia selecionado</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50 mt-1 capitalize">
                    {formatDateLongPtBr(selectedDate)}
                  </h3>
                  <div className="text-xs text-slate-600 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                    {selectedDayTasks.length}{' '}
                    {selectedDayTasks.length === 1 ? 'atividade' : 'atividades'} ·{' '}
                    {selectedDayMinutes} min planejados
                  </div>
                </div>

                {/* Add Activity Form */}
                <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="calendar-task-title"
                      className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                    >
                      O que vou fazer neste dia
                    </label>
                    <input
                      id="calendar-task-title"
                      type="text"
                      placeholder="Ex.: Revisar Cardiologia + 25 questões"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      maxLength={FIELD_LIMITS.taskTitleMax}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="calendar-task-specialty"
                        className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                      >
                        Área Médica
                      </label>
                      <select
                        id="calendar-task-specialty"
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

                    <div>
                      <label
                        htmlFor="calendar-task-duration"
                        className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1"
                      >
                        Duração (min)
                      </label>
                      <input
                        id="calendar-task-duration"
                        type="number"
                        min={FIELD_LIMITS.taskDurationMin}
                        max={FIELD_LIMITS.taskDurationMax}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg text-slate-900 dark:text-zinc-100 focus:border-blue-500 dark:focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDurationMinutes(String(preset))}
                        className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                          Number(durationMinutes) === preset
                            ? 'bg-blue-100 dark:bg-red-600/20 border-blue-300 dark:border-red-500/50 text-blue-700 dark:text-red-300 font-semibold'
                            : 'bg-slate-50 dark:bg-[#18181D] border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        {preset} min
                      </button>
                    ))}
                  </div>

                  {onScheduleSpacedReviews && (
                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-red-500/40 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoScheduleReviews}
                        onChange={(e) => setAutoScheduleReviews(e.target.checked)}
                        className="mt-0.5 accent-blue-600 dark:accent-[#DC2626] rounded cursor-pointer"
                      />
                      <span className="text-xs text-slate-700 dark:text-zinc-300 leading-snug">
                        <strong className="text-slate-900 dark:text-zinc-100 font-medium">
                          Revisão programada automática (1 / 7 / 15 / 30 dias)
                        </strong>
                        <span className="block text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                          Agenda 4 revisões espaçadas no calendário a partir deste dia.
                        </span>
                      </span>
                    </label>
                  )}

                  {formError && (
                    <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {formError}
                    </p>
                  )}

                  {reviewFeedback && (
                    <div
                      role="status"
                      className="p-2.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/35 rounded-lg text-xs text-emerald-700 dark:text-emerald-300"
                    >
                      {reviewFeedback}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 dark:bg-[#DC2626] rounded-lg hover:bg-blue-700 dark:hover:bg-[#B91C1C] transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {autoScheduleReviews
                        ? 'Adicionar aula + revisões 1/7/15/30d'
                        : 'Adicionar ao dia'}
                    </span>
                  </button>
                </form>
              </div>

              {/* Tasks Scheduled for Selected Day */}
              <div className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-5 space-y-3">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Programação deste dia ({selectedDayTasks.length})
                </h4>

                {selectedDayTasks.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-zinc-500 leading-relaxed py-2">
                    Nenhuma atividade cadastrada para este dia ainda. Adicione acima o tema, aula ou simulado que pretende fazer.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {selectedDayTasks.map((task) => {
                      const specMeta = SPECIALTY_MAP[task.specialty];
                      return (
                        <li
                          key={task.id}
                          className="flex items-start justify-between gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleWithAutoReview(task)}
                            className="flex items-start gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                          >
                            {task.completed ? (
                              <CheckSquare className="w-4 h-4 text-blue-600 dark:text-red-500 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-500 dark:text-zinc-500 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <div
                                className={`text-sm font-medium leading-snug ${
                                  task.completed ? 'line-through text-slate-500 dark:text-zinc-500' : 'text-slate-900 dark:text-zinc-100'
                                }`}
                              >
                                {task.title}
                              </div>
                              <div className="mt-1 text-xs text-slate-600 dark:text-zinc-400">
                                {specMeta.shortLabel} ·{' '}
                                <span className="font-mono tabular-nums">
                                  {task.durationMinutes} min
                                </span>
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {onScheduleSpacedReviews && !isSpacedReviewTaskTitle(task.title) && (
                              <button
                                type="button"
                                onClick={() => {
                                  const count = onScheduleSpacedReviews({
                                    topic: task.title,
                                    specialty: task.specialty,
                                    baseDate: resolveTaskScheduledDate(task),
                                    durationMinutes: 30,
                                  });
                                  if (count > 0) {
                                    setReviewFeedback(
                                      `${count} revisões (1 / 7 / 15 / 30d) agendadas para "${task.title}".`,
                                    );
                                  } else {
                                    setReviewFeedback(
                                      `As revisões 1 / 7 / 15 / 30d de "${task.title}" já estão no Cronograma 2027.`,
                                    );
                                  }
                                }}
                                title="Agendar revisões automáticas de 1, 7, 15 e 30 dias"
                                aria-label={`Agendar revisões 1/7/15/30 dias para ${task.title}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono font-medium text-blue-700 dark:text-red-300 bg-blue-50/80 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/30 rounded-md hover:bg-blue-100 dark:hover:bg-red-600/20 transition-colors cursor-pointer"
                              >
                                <Repeat className="w-3 h-3" />
                                <span>1/7/15/30d</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setReviewFeedback(null);
                                onDeleteTask(task.id);
                              }}
                              aria-label={`Remover atividade ${task.title}`}
                              className="p-1.5 text-slate-500 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-md shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW 2: ANO INTEIRO (All 12 Months of 2027 Separated by Month)
      ===================================================================== */}
      {viewMode === 'anual' && (
        <section aria-label="Calendário anual completo de 2027" className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Clique em qualquer mês ou dia de {PLANNER_YEAR} para abrir a programação detalhada e adicionar suas atividades.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {MONTHS_PT_BR.map((month) => {
              const cells = buildCalendarMonthGrid(PLANNER_YEAR, month.index);
              const stats = monthCounts[month.index];

              return (
                <article
                  key={month.index}
                  className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-zinc-800/80">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                        {month.name} {PLANNER_YEAR}
                      </h2>
                      <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                        {stats.totalTasks === 0
                          ? 'Sem atividades'
                          : `${stats.completedTasks}/${stats.totalTasks} atividades · ${(stats.plannedMinutes / 60).toFixed(1)}h`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectMonth(month.index);
                        setViewMode('mensal');
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-red-400 hover:text-blue-700 dark:hover:text-red-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Abrir mês
                    </button>
                  </div>

                  {/* Mini 7-column calendar */}
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {WEEKDAY_SUN_FIRST.map((wd) => (
                      <div
                        key={wd}
                        className="text-[10px] font-medium text-slate-500 dark:text-zinc-500 pb-1"
                      >
                        {wd.charAt(0)}
                      </div>
                    ))}

                    {cells.map((cell) => {
                      if (!cell.isCurrentMonth) {
                        return (
                          <div
                            key={`${month.index}-${cell.dateStr}`}
                            className="h-7 flex items-center justify-center text-[11px] font-mono text-slate-400/70 dark:text-zinc-700/60"
                          >
                            {cell.day}
                          </div>
                        );
                      }

                      const dayTasks = tasksByDate[cell.dateStr] ?? [];
                      const hasTasks = dayTasks.length > 0;
                      const allDone = hasTasks && dayTasks.every((t) => t.completed);
                      const isExam = examDate === cell.dateStr;
                      const isSelected = selectedDate === cell.dateStr;

                      let cellClass =
                        'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-950 dark:hover:text-zinc-50 border border-transparent';
                      if (isExam) {
                        cellClass =
                          'bg-blue-600 dark:bg-[#DC2626] text-white font-bold border border-blue-500 dark:border-red-400';
                      } else if (allDone) {
                        cellClass =
                          'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35 font-semibold';
                      } else if (hasTasks) {
                        cellClass =
                          'bg-blue-100 dark:bg-red-600/20 text-blue-700 dark:text-red-300 border border-blue-300 dark:border-red-500/45 font-semibold';
                      } else if (isSelected) {
                        cellClass =
                          'bg-slate-200/80 dark:bg-zinc-800 text-slate-900 dark:text-zinc-50 border border-slate-300 dark:border-zinc-600 font-semibold';
                      }

                      return (
                        <button
                          key={`${month.index}-${cell.dateStr}`}
                          type="button"
                          onClick={() => handleSelectDate(cell.dateStr, true)}
                          aria-label={`${formatDateLongPtBr(cell.dateStr)}, ${dayTasks.length} ${
                            dayTasks.length === 1 ? 'atividade' : 'atividades'
                          }`}
                          className={`h-7 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${cellClass}`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
