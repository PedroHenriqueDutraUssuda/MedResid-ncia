import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  Clock,
  Layers,
  Timer,
} from 'lucide-react';
import type {
  ActiveTab,
  QuestionAttempt,
  SimuladoResult,
  StudyActivityEntry,
  StudySession,
} from '../types/study';
import {
  SPECIALTIES,
  SPECIALTY_MAP,
  aggregateStudyHoursAnalytics,
  buildQuestionsChartSeries,
  buildYearlyPerformanceAnalytics,
  formatStudyDurationPtBr,
  getLocalDateString,
} from '../utils/studyEngine';

interface PerformanceOverviewViewProps {
  activityLog: StudyActivityEntry[];
  attempts: Record<string, QuestionAttempt>;
  simulados: SimuladoResult[];
  studySessions?: StudySession[];
  onNavigate: (tab: ActiveTab) => void;
}

type BreakdownMode = 'mensal' | 'anual';

function formatHitsMisses(correct: number, incorrect: number): string {
  const hitLabel = correct === 1 ? '1 acerto' : `${correct} acertos`;
  const missLabel = incorrect === 1 ? '1 erro' : `${incorrect} erros`;
  return `${hitLabel} · ${missLabel}`;
}

export const PerformanceOverviewView: React.FC<PerformanceOverviewViewProps> = ({
  activityLog,
  attempts,
  simulados,
  studySessions = [],
  onNavigate,
}) => {
  const today = getLocalDateString();
  const currentYear = Number(today.slice(0, 4)) || 2026;
  const currentMonthIndex = Math.min(11, Math.max(0, (Number(today.slice(5, 7)) || 1) - 1));

  const analytics = useMemo(
    () => buildYearlyPerformanceAnalytics(activityLog, attempts, simulados, today),
    [activityLog, attempts, simulados, today],
  );

  const [breakdownMode, setBreakdownMode] = useState<BreakdownMode>('mensal');
  const [chartAxis, setChartAxis] = useState<BreakdownMode>('mensal');
  const [selectedYear, setSelectedYear] = useState<number>(
    analytics.availableYears.includes(currentYear)
      ? currentYear
      : analytics.availableYears[0] ?? currentYear,
  );
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number>(currentMonthIndex);
  const [hoveredBarKey, setHoveredBarKey] = useState<string | null>(null);

  const activeYearSummary =
    analytics.byYear[selectedYear] ?? analytics.byYear[analytics.availableYears[0]];
  const activeMonthRow =
    activeYearSummary?.months[selectedMonthIndex] ?? activeYearSummary?.months[0];

  const studyHoursForScope = useMemo(
    () =>
      aggregateStudyHoursAnalytics(
        studySessions,
        breakdownMode === 'mensal' && activeYearSummary
          ? { year: activeYearSummary.year }
          : {},
      ),
    [studySessions, breakdownMode, activeYearSummary],
  );

  const studyHoursYearMeta = useMemo(
    () =>
      aggregateStudyHoursAnalytics(studySessions, {
        year: activeYearSummary?.year ?? selectedYear,
      }),
    [studySessions, activeYearSummary?.year, selectedYear],
  );

  const activeMonthStudyHours = useMemo(
    () =>
      aggregateStudyHoursAnalytics(studySessions, {
        year: activeYearSummary?.year ?? selectedYear,
        monthIndex: selectedMonthIndex,
      }),
    [studySessions, activeYearSummary?.year, selectedYear, selectedMonthIndex],
  );

  const chartData = useMemo(
    () =>
      buildQuestionsChartSeries(
        analytics,
        chartAxis,
        activeYearSummary?.year ?? selectedYear,
      ),
    [analytics, chartAxis, activeYearSummary?.year, selectedYear],
  );

  const focusedChartPoint = useMemo(() => {
    if (hoveredBarKey) {
      const hovered = chartData.points.find((p) => p.key === hoveredBarKey);
      if (hovered) return hovered;
    }
    if (chartAxis === 'mensal') {
      return (
        chartData.points.find((p) => p.monthIndex === selectedMonthIndex) ??
        chartData.peakPoint ??
        chartData.points[0] ??
        null
      );
    }
    return (
      chartData.points.find((p) => p.year === selectedYear) ??
      chartData.peakPoint ??
      chartData.points[0] ??
      null
    );
  }, [hoveredBarKey, chartData, chartAxis, selectedMonthIndex, selectedYear]);

  const handleChangeBreakdownMode = (mode: BreakdownMode) => {
    setBreakdownMode(mode);
    setChartAxis(mode);
    setHoveredBarKey(null);
  };

  const handleSelectYear = (year: number, switchToMonthly = false) => {
    setSelectedYear(year);
    if (switchToMonthly) {
      setBreakdownMode('mensal');
      setChartAxis('mensal');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
            Aproveitamento Geral
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
            Histórico separado por mês e por ano de aproveitamento, questões resolvidas, simulados realizados e revisão espaçada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mode Switcher: Por Mês vs Por Ano */}
          <div
            role="tablist"
            aria-label="Agrupamento do aproveitamento geral"
            className="inline-flex items-center p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={breakdownMode === 'mensal'}
              onClick={() => handleChangeBreakdownMode('mensal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                breakdownMode === 'mensal'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Por Mês</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={breakdownMode === 'anual'}
              onClick={() => handleChangeBreakdownMode('anual')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                breakdownMode === 'anual'
                  ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Por Ano</span>
            </button>
          </div>

          {/* Year Selector (in Por Mês mode) */}
          {breakdownMode === 'mensal' && (
            <div
              role="group"
              aria-label="Selecionar ano"
              className="inline-flex items-center p-1 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-lg"
            >
              {analytics.availableYears.map((year) => (
                <button
                  key={year}
                  type="button"
                  onClick={() => handleSelectYear(year)}
                  className={`px-3 py-1.5 text-xs font-mono tabular-nums font-semibold rounded-md transition-colors cursor-pointer ${
                    selectedYear === year
                      ? 'bg-slate-50 dark:bg-[#18181D] text-blue-600 dark:text-red-400 border border-blue-200 dark:border-red-500/40'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 border border-transparent'
                  }`}
                >
                  {year}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Selected Year 5-KPI Summary Strip (including Net Study Hours) */}
      {activeYearSummary && (
        <section
          aria-label={`Resumo anual de ${activeYearSummary.year}`}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-zinc-800"
        >
          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              Aproveitamento ({breakdownMode === 'mensal' ? activeYearSummary.year : 'Acumulado'})
            </div>
            {(() => {
              const target =
                breakdownMode === 'mensal' ? activeYearSummary.metrics : analytics.allTime;
              return (
                <>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                      {target.questionsAnswered > 0 ? `${target.accuracyPercent}%` : '—'}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                      {formatHitsMisses(target.correct, target.incorrect)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
                    {target.activeDays}{' '}
                    {target.activeDays === 1 ? 'dia com estudo registrado' : 'dias com estudo registrados'}
                  </div>
                </>
              );
            })()}
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              Questões Resolvidas ({breakdownMode === 'mensal' ? activeYearSummary.year : 'Acumulado'})
            </div>
            {(() => {
              const target =
                breakdownMode === 'mensal' ? activeYearSummary.metrics : analytics.allTime;
              return (
                <>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                      {target.questionsAnswered}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-zinc-400">questões</span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500">
                    Banco, Caderno de Erros e Simulados
                  </div>
                </>
              );
            })()}
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              Simulados Realizados ({breakdownMode === 'mensal' ? activeYearSummary.year : 'Acumulado'})
            </div>
            {(() => {
              const target =
                breakdownMode === 'mensal' ? activeYearSummary.metrics : analytics.allTime;
              return (
                <>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                      {target.simuladosCount}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                      {target.avgSimuladoScore !== null
                        ? `Média ${target.avgSimuladoScore}%`
                        : 'Nenhum registrado'}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500">
                    Provas cronometradas concluídas
                  </div>
                </>
              );
            })()}
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              Revisão Espaçada ({breakdownMode === 'mensal' ? activeYearSummary.year : 'Acumulado'})
            </div>
            {(() => {
              const target =
                breakdownMode === 'mensal' ? activeYearSummary.metrics : analytics.allTime;
              return (
                <>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-red-400">
                      {target.flashcardReviews}
                    </span>
                    <span className="text-xs text-slate-600 dark:text-zinc-400">
                      {target.flashcardReviews === 1 ? 'revisão SM-2' : 'revisões SM-2'}
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500">
                    Flashcards avaliados no período
                  </div>
                </>
              );
            })()}
          </div>

          <div className="p-5">
            <div className="text-xs font-medium text-slate-600 dark:text-zinc-400">
              Horas Líquidas ({breakdownMode === 'mensal' ? activeYearSummary.year : 'Acumulado'})
            </div>
            <div
              data-testid="overview-net-hours-kpi"
              className="mt-2 flex items-baseline gap-2"
            >
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                {formatStudyDurationPtBr(studyHoursForScope.totalSeconds)}
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-zinc-500 tabular-nums">
              {studyHoursForScope.sessionCount}{' '}
              {studyHoursForScope.sessionCount === 1 ? 'sessão registrada' : 'sessões registradas'}
            </div>
          </div>
        </section>
      )}

      {/* Horas Líquidas por Grande Área */}
      <section
        aria-label="Horas líquidas por grande área médica"
        className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
              Horas Líquidas por Grande Área ({breakdownMode === 'mensal' && activeYearSummary ? activeYearSummary.year : 'Acumulado'})
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Tempo real cronometrado no Pomodoro, Cronômetro Livre ou Registro Manual.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pomodoro')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 hover:text-slate-900 dark:hover:text-white transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
            <span>Abrir Cronômetro / Pomodoro</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {studyHoursForScope.bySpecialty.map((item) => (
            <div
              key={item.specialty}
              className="relative bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg p-4 overflow-hidden space-y-2"
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{ backgroundColor: item.accentColor }}
              />
              <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">{item.shortLabel}</div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                  {formatStudyDurationPtBr(item.seconds)}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                  {item.sharePercent}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${item.sharePercent}%`,
                    backgroundColor: item.accentColor,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                {item.sessionCount} {item.sessionCount === 1 ? 'sessão' : 'sessões'}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          VIEW 1: POR MÊS (12 Meses do Ano Selecionado + Detalhe do Mês)
      ===================================================================== */}
      {breakdownMode === 'mensal' && activeYearSummary && (
        <div className="space-y-6">
          <section
            aria-label={`Desempenho mensal de ${activeYearSummary.year}`}
            className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Desempenho Mensal — {activeYearSummary.year}
                </h2>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                  Clique em qualquer mês para inspecionar o detalhamento por grande área médica.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                12 meses de {activeYearSummary.year}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-600 dark:text-zinc-400 bg-slate-50 dark:bg-[#0E0E12]">
                    <th className="py-3 px-5">Mês</th>
                    <th className="py-3 px-4">Aproveitamento</th>
                    <th className="py-3 px-4 text-right">Questões</th>
                    <th className="py-3 px-4 text-right">Simulados</th>
                    <th className="py-3 px-4 text-right">Revisão Espaçada</th>
                    <th className="py-3 px-5 text-right">Horas Líquidas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-zinc-800/70 text-sm">
                  {activeYearSummary.months.map((row) => {
                    const isSelected = row.monthIndex === selectedMonthIndex;
                    const hasActivity =
                      row.metrics.questionsAnswered > 0 ||
                      row.metrics.simuladosCount > 0 ||
                      row.metrics.flashcardReviews > 0;
                    const accColor =
                      row.metrics.questionsAnswered === 0
                        ? 'text-slate-500 dark:text-zinc-500'
                        : row.metrics.accuracyPercent >= 80
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : row.metrics.accuracyPercent >= 60
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400';

                    return (
                      <tr
                        key={row.monthIndex}
                        onClick={() => setSelectedMonthIndex(row.monthIndex)}
                        className={`transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/80 dark:bg-red-600/10'
                            : 'hover:bg-slate-100 dark:hover:bg-zinc-900/60'
                        }`}
                      >
                        <td className="py-3.5 px-5 font-medium whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedMonthIndex(row.monthIndex)}
                            className={`text-left font-semibold cursor-pointer ${
                              isSelected ? 'text-blue-600 dark:text-red-400' : hasActivity ? 'text-slate-900 dark:text-zinc-100' : 'text-slate-600 dark:text-zinc-400'
                            }`}
                          >
                            {row.monthName}
                          </button>
                        </td>

                        <td className="py-3.5 px-4 min-w-[220px]">
                          {row.metrics.questionsAnswered > 0 ? (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-3 text-xs font-mono tabular-nums">
                                <span className={`font-semibold ${accColor}`}>
                                  {row.metrics.accuracyPercent}%
                                </span>
                                <span className="text-slate-600 dark:text-zinc-400">
                                  {formatHitsMisses(row.metrics.correct, row.metrics.incorrect)}
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-slate-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-600 dark:bg-[#DC2626] rounded-full"
                                  style={{ width: `${row.metrics.accuracyPercent}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500 dark:text-zinc-600 font-mono">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs sm:text-sm">
                          <span className={row.metrics.questionsAnswered > 0 ? 'text-slate-900 dark:text-zinc-100 font-semibold' : 'text-slate-500 dark:text-zinc-600'}>
                            {row.metrics.questionsAnswered}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap">
                          {row.metrics.simuladosCount > 0 ? (
                            <span className="text-slate-900 dark:text-zinc-100 font-semibold">
                              {row.metrics.simuladosCount}
                              <span className="text-slate-600 dark:text-zinc-400 font-normal ml-1.5">
                                ({row.metrics.avgSimuladoScore}%)
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-zinc-600">0</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap">
                          <span className={row.metrics.flashcardReviews > 0 ? 'text-blue-600 dark:text-red-400 font-semibold' : 'text-slate-500 dark:text-zinc-600'}>
                            {row.metrics.flashcardReviews}
                          </span>
                          <span className="text-slate-500 dark:text-zinc-500 text-xs ml-1">rev.</span>
                        </td>

                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-xs sm:text-sm whitespace-nowrap">
                          {(() => {
                            const mSecs = studyHoursYearMeta.byMonthSeconds[row.monthIndex] ?? 0;
                            return (
                              <span className={mSecs > 0 ? 'text-slate-900 dark:text-zinc-100 font-semibold' : 'text-slate-500 dark:text-zinc-600'}>
                                {mSecs > 0 ? formatStudyDurationPtBr(mSecs) : '—'}
                              </span>
                            );
                          })()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Detailed Month Panel */}
          {activeMonthRow && (
            <section
              aria-label={`Detalhamento de ${activeMonthRow.monthName} de ${activeMonthRow.year}`}
              className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-zinc-800/80">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                    Detalhamento de {activeMonthRow.monthName} de {activeMonthRow.year}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {activeMonthRow.metrics.questionsAnswered} questões ·{' '}
                    {activeMonthRow.metrics.simuladosCount} simulados ·{' '}
                    {activeMonthRow.metrics.flashcardReviews} revisões espaçadas ·{' '}
                    <span className="text-slate-800 dark:text-zinc-200 font-mono">
                      {formatStudyDurationPtBr(activeMonthStudyHours.totalSeconds)} líquidas
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('questoes')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                    <span>Resolver questões</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('flashcards')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 bg-slate-50 dark:bg-[#18181D] border border-slate-300 dark:border-zinc-700 rounded-lg hover:border-blue-400 dark:hover:border-red-500/50 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-red-400" />
                    <span>Revisar flashcards</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {SPECIALTIES.map((spec) => {
                  const s = activeMonthRow.metrics.bySpecialty[spec.id];
                  const specHours = activeMonthStudyHours.bySpecialtyMap[spec.id];
                  const meta = SPECIALTY_MAP[spec.id];
                  return (
                    <div
                      key={spec.id}
                      className="relative bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800 rounded-lg p-4 overflow-hidden"
                    >
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[2px]"
                        style={{ backgroundColor: meta.accentColor }}
                      />
                      <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">
                        {spec.shortLabel}
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                          {s.answered > 0 ? `${s.accuracyPercent}%` : '—'}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                          {s.answered} q.
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                        {formatHitsMisses(s.correct, s.incorrect)}
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-zinc-800/80 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                        <span>Horas líquidas</span>
                        <span className={specHours.seconds > 0 ? 'text-slate-800 dark:text-zinc-200 font-semibold' : 'text-slate-500 dark:text-zinc-600'}>
                          {specHours.seconds > 0 ? formatStudyDurationPtBr(specHours.seconds) : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* =====================================================================
          VIEW 2: POR ANO (Comparativo Anual Completo)
      ===================================================================== */}
      {breakdownMode === 'anual' && (
        <section
          aria-label="Comparativo anual de desempenho"
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {analytics.availableYears.map((year) => {
              const summary = analytics.byYear[year];
              const m = summary.metrics;
              return (
                <div
                  key={year}
                  className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5 hover:border-blue-300 dark:hover:border-red-500/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-zinc-800/80">
                    <div>
                      <h2 className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                        Ano {year}
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                        {m.activeDays}{' '}
                        {m.activeDays === 1 ? 'dia ativo registrado' : 'dias ativos registrados'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectYear(year, true)}
                      className="px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-red-400 bg-blue-50/80 dark:bg-red-600/10 border border-blue-200 dark:border-red-500/30 rounded-lg hover:bg-blue-100 dark:hover:bg-red-600/20 transition-colors cursor-pointer"
                    >
                      Ver meses de {year}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800/90 rounded-lg p-3.5">
                      <div className="text-xs text-slate-600 dark:text-zinc-400">Aproveitamento</div>
                      <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                        {m.questionsAnswered > 0 ? `${m.accuracyPercent}%` : '—'}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                        {formatHitsMisses(m.correct, m.incorrect)}
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800/90 rounded-lg p-3.5">
                      <div className="text-xs text-slate-600 dark:text-zinc-400 inline-flex items-center gap-1">
                        <BookOpen className="w-3 h-3 text-blue-600 dark:text-red-400" />
                        <span>Questões</span>
                      </div>
                      <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                        {m.questionsAnswered}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-500">resolvidas no ano</div>
                    </div>

                    <div className="bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800/90 rounded-lg p-3.5">
                      <div className="text-xs text-slate-600 dark:text-zinc-400 inline-flex items-center gap-1">
                        <Timer className="w-3 h-3 text-blue-600 dark:text-red-400" />
                        <span>Simulados</span>
                      </div>
                      <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                        {m.simuladosCount}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                        {m.avgSimuladoScore !== null ? `Média ${m.avgSimuladoScore}%` : 'Sem média'}
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800/90 rounded-lg p-3.5">
                      <div className="text-xs text-slate-600 dark:text-zinc-400 inline-flex items-center gap-1">
                        <Layers className="w-3 h-3 text-blue-600 dark:text-red-400" />
                        <span>Revisão Espaçada</span>
                      </div>
                      <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-600 dark:text-red-400">
                        {m.flashcardReviews}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-500">flashcards revisados</div>
                    </div>

                    <div className="col-span-2 bg-slate-50 dark:bg-[#18181D] border border-slate-200 dark:border-zinc-800/90 rounded-lg p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-600 dark:text-zinc-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-blue-600 dark:text-red-400" />
                          <span>Horas Líquidas em {year}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-500">
                          Pomodoro, cronômetro livre e registros manuais
                        </div>
                      </div>
                      <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-zinc-50">
                        {formatStudyDurationPtBr(studyHoursYearMeta.byYearSeconds[year] ?? 0)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =====================================================================
          CONCLUDING CHART: NÚMERO DE QUESTÕES × MÊS OU ANO
      ===================================================================== */}
      {activeYearSummary && (
        <section
          aria-label="Gráfico de número de questões por mês ou ano"
          className="bg-white dark:bg-[#121216] border border-slate-200 dark:border-zinc-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                Número de Questões ×{' '}
                {chartAxis === 'mensal' ? `Mês (${activeYearSummary.year})` : 'Ano'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                {chartAxis === 'mensal'
                  ? `Evolução mensal de questões resolvidas em ${activeYearSummary.year}. Clique em uma barra para detalhar o mês.`
                  : 'Comparativo anual do total de questões resolvidas ao longo dos anos.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Eixo do gráfico de questões"
                className="inline-flex items-center p-1 bg-slate-50 dark:bg-[#0E0E12] border border-slate-200 dark:border-zinc-800 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => {
                    setChartAxis('mensal');
                    setHoveredBarKey(null);
                  }}
                  aria-pressed={chartAxis === 'mensal'}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    chartAxis === 'mensal'
                      ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  Questões × Mês
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChartAxis('anual');
                    setHoveredBarKey(null);
                  }}
                  aria-pressed={chartAxis === 'anual'}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    chartAxis === 'anual'
                      ? 'bg-blue-600 dark:bg-[#DC2626] text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  Questões × Ano
                </button>
              </div>
            </div>
          </div>

          {/* Focused Bar Callout + Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 dark:bg-[#0E0E12] border border-slate-200 dark:border-zinc-800/80 rounded-lg text-xs">
            {focusedChartPoint ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  {focusedChartPoint.fullLabel}
                </span>
                <span className="font-mono tabular-nums text-blue-600 dark:text-red-400 font-semibold">
                  {focusedChartPoint.total}{' '}
                  {focusedChartPoint.total === 1 ? 'questão' : 'questões'}
                </span>
                <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                  {formatHitsMisses(focusedChartPoint.correct, focusedChartPoint.incorrect)}
                </span>
                {focusedChartPoint.total > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-zinc-200 font-medium">
                      {focusedChartPoint.accuracyPercent}% de aproveitamento
                    </span>
                  </>
                )}
              </div>
            ) : (
              <span className="text-slate-500 dark:text-zinc-500">Sem questões registradas no período.</span>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-zinc-400">
              <span>
                Total:{' '}
                <strong className="text-slate-900 dark:text-zinc-100 font-semibold">
                  {chartData.totalQuestions}
                </strong>
              </span>
              {chartData.peakPoint && (
                <>
                  <span aria-hidden="true" className="text-slate-500 dark:text-zinc-600">
                    ·
                  </span>
                  <span>
                    Pico:{' '}
                    <strong className="text-blue-600 dark:text-red-400 font-semibold">
                      {chartData.peakPoint.label} ({chartData.peakPoint.total} q.)
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Responsive SVG Bar Chart */}
          <div className="w-full overflow-x-auto">
            {(() => {
              const svgW = 760;
              const svgH = 264;
              const padL = 48;
              const padR = 20;
              const padT = 26;
              const padB = 38;
              const plotW = svgW - padL - padR;
              const plotH = svgH - padT - padB;
              const count = Math.max(1, chartData.points.length);
              const slotW = plotW / count;
              const barW =
                chartAxis === 'mensal'
                  ? Math.min(34, slotW * 0.56)
                  : Math.min(84, slotW * 0.34);

              return (
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  role="img"
                  aria-label={`Gráfico de barras de número de questões por ${
                    chartAxis === 'mensal' ? `mês em ${activeYearSummary.year}` : 'ano'
                  }`}
                  className="w-full min-w-[520px] h-auto select-none"
                >
                  <defs>
                    <linearGradient id="medres-bar-default" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-bar-start)" />
                      <stop offset="100%" stopColor="var(--chart-bar-end)" />
                    </linearGradient>
                    <linearGradient id="medres-bar-active" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-bar-hover-start)" />
                      <stop offset="100%" stopColor="var(--chart-bar-hover-end)" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Y-Axis Gridlines & Integer Labels */}
                  {chartData.yTicks.map((tick) => {
                    const ratio = chartData.yAxisMax > 0 ? tick / chartData.yAxisMax : 0;
                    const y = padT + plotH - ratio * plotH;
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke={tick === 0 ? 'var(--chart-grid-zero)' : 'var(--chart-grid)'}
                          strokeDasharray={tick === 0 ? undefined : '3 4'}
                          strokeWidth={1}
                        />
                        <text
                          x={padL - 10}
                          y={y + 4}
                          textAnchor="end"
                          fill="var(--chart-axis)"
                          fontSize="11"
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {/* Vertical Bars */}
                  {chartData.points.map((point, idx) => {
                    const cx = padL + slotW * idx + slotW / 2;
                    const x = cx - barW / 2;
                    const ratio =
                      chartData.yAxisMax > 0 ? point.total / chartData.yAxisMax : 0;
                    const barH = point.total > 0 ? Math.max(6, ratio * plotH) : 3;
                    const y = padT + plotH - barH;
                    const isFocused = focusedChartPoint?.key === point.key;
                    const isSelectedBar =
                      chartAxis === 'mensal'
                        ? point.monthIndex === selectedMonthIndex
                        : point.year === selectedYear;

                    const handleActivateBar = () => {
                      if (chartAxis === 'mensal' && point.monthIndex !== undefined) {
                        setSelectedMonthIndex(point.monthIndex);
                      } else if (chartAxis === 'anual' && point.year !== undefined) {
                        setSelectedYear(point.year);
                      }
                    };

                    return (
                      <g
                        key={point.key}
                        role="button"
                        tabIndex={0}
                        aria-label={`${point.fullLabel}: ${point.total} ${
                          point.total === 1 ? 'questão' : 'questões'
                        }`}
                        className="cursor-pointer focus:outline-none"
                        onMouseEnter={() => setHoveredBarKey(point.key)}
                        onMouseLeave={() => setHoveredBarKey(null)}
                        onFocus={() => setHoveredBarKey(point.key)}
                        onBlur={() => setHoveredBarKey(null)}
                        onClick={handleActivateBar}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleActivateBar();
                          }
                        }}
                      >
                        {/* Invisible full-column hit target for easy hover/click */}
                        <rect
                          x={padL + slotW * idx + 2}
                          y={padT}
                          width={Math.max(4, slotW - 4)}
                          height={plotH + padB - 6}
                          fill={isFocused ? 'var(--chart-bar-hover-bg)' : 'transparent'}
                          rx={6}
                        />

                        {/* Data Bar */}
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          rx={point.total > 0 ? 5 : 1.5}
                          fill={
                            point.total === 0
                              ? isFocused
                                ? 'var(--chart-bar-empty-active)'
                                : 'var(--chart-bar-empty)'
                              : isFocused || isSelectedBar
                                ? 'url(#medres-bar-active)'
                                : 'url(#medres-bar-default)'
                          }
                        />

                        {/* Value Label Above Bar */}
                        {point.total > 0 && (
                          <text
                            x={cx}
                            y={y - 7}
                            textAnchor="middle"
                            fill={isFocused || isSelectedBar ? 'var(--chart-value-active)' : 'var(--chart-value)'}
                            fontSize="11"
                            fontWeight="600"
                            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          >
                            {point.total}
                          </text>
                        )}

                        {/* X-Axis Category Label */}
                        <text
                          x={cx}
                          y={padT + plotH + 20}
                          textAnchor="middle"
                          fill={isFocused || isSelectedBar ? 'var(--chart-label-active)' : 'var(--chart-label)'}
                          fontSize="11"
                          fontWeight={isFocused || isSelectedBar ? '600' : '500'}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        >
                          {point.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        </section>
      )}
    </div>
  );
};
