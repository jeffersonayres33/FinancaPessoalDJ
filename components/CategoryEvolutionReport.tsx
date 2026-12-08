import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { Calendar, Plus, X, Check, ChevronDown, Search, TrendingUp } from 'lucide-react';
import { Despesa, Category, User } from '../types';
import { formatCurrency } from '../utils';

interface CategoryEvolutionReportProps {
  despesas: Despesa[];
  categories: Category[];
  user?: User;
}

const SHORT_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const FULL_MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const LINE_COLORS = [
  '#2563EB', // Blue
  '#DC2626', // Red
  '#059669', // Emerald
  '#D97706', // Amber
  '#7C3AED', // Violet
  '#DB2777', // Pink
  '#0891B2', // Cyan
  '#EA580C', // Orange
  '#4F46E5', // Indigo
  '#65A30D', // Lime
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name: string;
    value: number;
    color: string;
    dataKey: string;
  }>;
  label?: string;
  selectedYear: number;
}

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label, selectedYear }) => {
  if (!active || !payload || payload.length === 0) return null;

  const monthIdx = SHORT_MONTHS.indexOf(label || '');
  const monthLabel = monthIdx >= 0 ? FULL_MONTHS[monthIdx] : label;
  const totalMonth = payload.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
  const sortedPayload = [...payload].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3 min-w-[200px] text-xs">
      <div className="font-semibold text-gray-800 pb-1.5 mb-2 border-b border-gray-100">
        {monthLabel} de {selectedYear}
      </div>
      <div className="space-y-1.5">
        {sortedPayload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span className="text-gray-700 truncate max-w-[140px]">{entry.name}</span>
            </div>
            <span className="font-semibold text-gray-900 tabular-nums whitespace-nowrap">
              {formatCurrency(Number(entry.value) || 0)}
            </span>
          </div>
        ))}
      </div>
      {payload.length > 1 && (
        <div className="flex items-center justify-between gap-4 pt-2 mt-2 border-t border-gray-100 font-bold text-gray-900">
          <span>Total no mês</span>
          <span className="tabular-nums">{formatCurrency(totalMonth)}</span>
        </div>
      )}
    </div>
  );
};

export const CategoryEvolutionReport: React.FC<CategoryEvolutionReportProps> = ({
  despesas,
  categories,
  user,
}) => {
  const currentYear = new Date().getFullYear();
  const storageKey = `category_line_report_cats_${user?.id || 'default'}`;

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Lista de anos disponíveis com base nas despesas + faixa padrão em torno do ano corrente
  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>([
      currentYear - 2,
      currentYear - 1,
      currentYear,
      currentYear + 1,
    ]);

    const startDay = user?.financialMonthStartDay || 1;
    despesas.forEach((t) => {
      if (t.type !== 'expense' || !t.date) return;
      const [y, m, d] = t.date.split('-').map(Number);
      if (!y) return;
      let finYear = y;
      if (d < startDay && m === 1) {
        finYear--;
      }
      yearsSet.add(finYear);
    });

    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [despesas, currentYear, user?.financialMonthStartDay]);

  // Todas as categorias de despesa disponíveis (cadastradas + usadas em lançamentos)
  const availableCategories = useMemo(() => {
    const catSet = new Set<string>();
    categories.forEach((c) => {
      if (c.type === 'expense' || c.type === 'both') {
        catSet.add(c.name);
      }
    });
    despesas.forEach((t) => {
      if (t.type === 'expense' && t.category) {
        catSet.add(t.category);
      }
    });
    return Array.from(catSet).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [categories, despesas]);

  // Totais mensais e anuais por categoria para o ano e status selecionados
  const { monthlyByCategory, annualTotalsByCategory } = useMemo(() => {
    const monthly: Record<string, number[]> = {};
    const annual: Record<string, number> = {};
    const startDay = user?.financialMonthStartDay || 1;

    availableCategories.forEach((cat) => {
      monthly[cat] = new Array(12).fill(0);
      annual[cat] = 0;
    });

    despesas.forEach((t) => {
      if (t.type !== 'expense' || !t.date || !t.category) return;
      if (statusFilter !== 'all' && t.status !== statusFilter) return;

      const [y, m, d] = t.date.split('-').map(Number);
      if (!y || !m) return;

      let finMonth = m - 1;
      let finYear = y;
      if (d < startDay) {
        finMonth--;
        if (finMonth < 0) {
          finMonth = 11;
          finYear--;
        }
      }

      if (finYear === selectedYear && finMonth >= 0 && finMonth < 12) {
        if (!monthly[t.category]) {
          monthly[t.category] = new Array(12).fill(0);
          annual[t.category] = 0;
        }
        monthly[t.category][finMonth] += t.amount;
        annual[t.category] += t.amount;
      }
    });

    return { monthlyByCategory: monthly, annualTotalsByCategory: annual };
  }, [despesas, availableCategories, selectedYear, statusFilter, user?.financialMonthStartDay]);

  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const hasAutoInitializedRef = useRef(false);

  // Se o usuário ainda não tiver seleção salva no localStorage, seleciona automaticamente a maior categoria do ano corrente (se houver)
  useEffect(() => {
    if (hasAutoInitializedRef.current) return;

    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        hasAutoInitializedRef.current = true;
        return;
      }
    } catch {
      // ignore
    }

    if (availableCategories.length > 0) {
      hasAutoInitializedRef.current = true;
      const topCat = [...availableCategories].sort(
        (a, b) => (annualTotalsByCategory[b] || 0) - (annualTotalsByCategory[a] || 0)
      )[0];
      if (topCat) {
        setSelectedCategories([topCat]);
      }
    }
  }, [availableCategories, annualTotalsByCategory, storageKey]);

  // Persiste apenas categorias válidas
  const activeSelectedCategories = useMemo(
    () => selectedCategories.filter((c) => availableCategories.includes(c)),
    [selectedCategories, availableCategories]
  );

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(activeSelectedCategories));
    } catch {
      // ignore
    }
  }, [activeSelectedCategories, storageKey]);

  // Fecha o dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  const toggleCategory = (catName: string) => {
    setSelectedCategories((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName]
    );
  };

  const selectTopCategories = () => {
    const sortedWithSpend = [...availableCategories]
      .filter((cat) => (annualTotalsByCategory[cat] || 0) > 0)
      .sort((a, b) => (annualTotalsByCategory[b] || 0) - (annualTotalsByCategory[a] || 0))
      .slice(0, 3);

    if (sortedWithSpend.length > 0) {
      setSelectedCategories(sortedWithSpend);
    } else if (availableCategories.length > 0) {
      setSelectedCategories(availableCategories.slice(0, 3));
    }
    setIsDropdownOpen(false);
  };

  const clearSelection = () => {
    setSelectedCategories([]);
  };

  // Dados para o LineChart
  const chartData = useMemo(() => {
    return SHORT_MONTHS.map((monthName, monthIndex) => {
      const point: Record<string, string | number> = {
        name: monthName,
      };
      activeSelectedCategories.forEach((cat) => {
        point[cat] = Number((monthlyByCategory[cat]?.[monthIndex] || 0).toFixed(2));
      });
      return point;
    });
  }, [activeSelectedCategories, monthlyByCategory]);

  // Indicadores resumidos do período
  const summaryMetrics = useMemo(() => {
    if (activeSelectedCategories.length === 0) {
      return { totalYear: 0, monthlyAvg: 0, peakMonth: '-', peakAmount: 0, topCategory: '-', topCategoryAmount: 0 };
    }

    let totalYear = 0;
    const combinedByMonth = new Array(12).fill(0);
    let topCategory = activeSelectedCategories[0];
    let topCategoryAmount = -1;

    activeSelectedCategories.forEach((cat) => {
      const catTotal = annualTotalsByCategory[cat] || 0;
      totalYear += catTotal;
      if (catTotal > topCategoryAmount) {
        topCategoryAmount = catTotal;
        topCategory = cat;
      }
      const catMonths = monthlyByCategory[cat] || [];
      for (let m = 0; m < 12; m++) {
        combinedByMonth[m] += catMonths[m] || 0;
      }
    });

    let peakIndex = 0;
    let peakAmount = 0;
    combinedByMonth.forEach((val, idx) => {
      if (val > peakAmount) {
        peakAmount = val;
        peakIndex = idx;
      }
    });

    return {
      totalYear,
      monthlyAvg: totalYear / 12,
      peakMonth: peakAmount > 0 ? FULL_MONTHS[peakIndex] : '-',
      peakAmount,
      topCategory: topCategoryAmount > 0 ? topCategory : '-',
      topCategoryAmount: Math.max(0, topCategoryAmount),
    };
  }, [activeSelectedCategories, annualTotalsByCategory, monthlyByCategory]);

  const filteredDropdownCategories = useMemo(() => {
    const query = categorySearch.trim().toLowerCase();
    const list = query
      ? availableCategories.filter((c) => c.toLowerCase().includes(query))
      : availableCategories;

    // Mostra primeiro categorias com gasto no ano ou já selecionadas, mantendo ordem alfabética secundária
    return [...list].sort((a, b) => {
      const diff = (annualTotalsByCategory[b] || 0) - (annualTotalsByCategory[a] || 0);
      if (diff !== 0) return diff;
      return a.localeCompare(b, 'pt-BR');
    });
  }, [availableCategories, categorySearch, annualTotalsByCategory]);

  const hasAnyExpenseInSelected = summaryMetrics.totalYear > 0;

  return (
    <div className="bg-white p-6 rounded-lg shadow-md border border-gray-100 flex flex-col gap-5">
      {/* Cabeçalho e Controles */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
            <TrendingUp size={20} className="text-blue-600 shrink-0" />
            <span>Evolução de Gastos por Categoria ({selectedYear})</span>
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Selecione uma ou mais categorias para comparar a evolução mensal das despesas ao longo do ano.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Seletor de Ano */}
          <div className="flex items-center gap-1.5 bg-gray-100 px-2.5 py-1.5 rounded-lg border border-gray-200">
            <Calendar size={15} className="text-gray-500 shrink-0" />
            <label htmlFor="category-evolution-year" className="text-xs font-medium text-gray-600 whitespace-nowrap">
              Ano:
            </label>
            <select
              id="category-evolution-year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-sm font-semibold text-gray-800 outline-none cursor-pointer tabular-nums"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro de Status */}
          <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-lg border border-gray-200">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === 'all'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('paid')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === 'paid'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Pagas
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === 'pending'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Pendentes
            </button>
          </div>

          {/* Dropdown Multi-Select de Categorias */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shadow-sm whitespace-nowrap shrink-0"
            >
              <Plus size={15} />
              <span>
                {activeSelectedCategories.length === 0
                  ? 'Selecionar categorias'
                  : `Adicionar categoria (${activeSelectedCategories.length})`}
              </span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-150 ${isDropdownOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isDropdownOpen && (
              <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white border border-gray-200 rounded-lg shadow-xl z-30 overflow-hidden">
                <div className="p-2.5 border-b border-gray-100">
                  <div className="relative">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      placeholder="Buscar categoria..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-md outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      autoFocus
                    />
                  </div>
                  <div className="flex items-center justify-between mt-2 px-0.5">
                    <button
                      type="button"
                      onClick={selectTopCategories}
                      className="text-[11px] font-medium text-blue-600 hover:text-blue-800"
                    >
                      Top 3 de {selectedYear}
                    </button>
                    {activeSelectedCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={clearSelection}
                        className="text-[11px] font-medium text-gray-500 hover:text-red-600"
                      >
                        Limpar seleção
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto divide-y divide-gray-50">
                  {filteredDropdownCategories.length === 0 ? (
                    <div className="p-4 text-center text-xs text-gray-400">
                      Nenhuma categoria encontrada.
                    </div>
                  ) : (
                    filteredDropdownCategories.map((cat) => {
                      const isSelected = activeSelectedCategories.includes(cat);
                      const selectedIndex = activeSelectedCategories.indexOf(cat);
                      const lineColor =
                        selectedIndex >= 0
                          ? LINE_COLORS[selectedIndex % LINE_COLORS.length]
                          : undefined;
                      const annualTotal = annualTotalsByCategory[cat] || 0;

                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                            isSelected ? 'bg-blue-50/70 hover:bg-blue-50' : 'hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'border-transparent text-white'
                                  : 'border-gray-300 bg-white'
                              }`}
                              style={isSelected && lineColor ? { backgroundColor: lineColor } : undefined}
                            >
                              {isSelected && <Check size={11} strokeWidth={3} />}
                            </span>
                            <span
                              className={`truncate ${
                                isSelected ? 'font-semibold text-gray-900' : 'text-gray-700'
                              }`}
                            >
                              {cat}
                            </span>
                          </div>
                          <span className="text-[11px] text-gray-500 tabular-nums whitespace-nowrap shrink-0">
                            {formatCurrency(annualTotal)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Categorias Selecionadas */}
      {activeSelectedCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {activeSelectedCategories.map((cat, idx) => {
            const color = LINE_COLORS[idx % LINE_COLORS.length];
            const catTotal = annualTotalsByCategory[cat] || 0;

            return (
              <div
                key={cat}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-gray-200 bg-gray-50/70 text-xs"
              >
                <span
                  className="w-3 h-1 rounded-sm shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="font-medium text-gray-800 whitespace-nowrap">{cat}</span>
                <span className="text-gray-400" aria-hidden="true">·</span>
                <span className="text-gray-600 font-medium tabular-nums whitespace-nowrap">
                  {formatCurrency(catTotal)}
                </span>
                <button
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className="ml-0.5 p-0.5 text-gray-400 hover:text-red-600 rounded transition-colors"
                  title={`Remover ${cat}`}
                  aria-label={`Remover categoria ${cat}`}
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}

          {activeSelectedCategories.length > 1 && (
            <button
              type="button"
              onClick={clearSelection}
              className="px-2 py-1 text-xs text-gray-500 hover:text-red-600 transition-colors whitespace-nowrap"
            >
              Limpar todas
            </button>
          )}
        </div>
      )}

      {/* Área do Gráfico em Linha */}
      <div className="w-full h-80 sm:h-96">
        {availableCategories.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-lg p-6 text-center">
            <p className="text-sm font-medium text-gray-600">
              Nenhuma categoria de despesa cadastrada.
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Cadastre categorias ou adicione despesas para acompanhar a evolução anual.
            </p>
          </div>
        ) : activeSelectedCategories.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-lg p-6 text-center gap-3">
            <div>
              <p className="text-sm font-medium text-gray-700">
                Nenhuma categoria selecionada
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Escolha uma ou mais categorias acima para visualizar o gráfico em linha de {selectedYear}.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 mt-1">
              {filteredDropdownCategories.slice(0, 5).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus size={13} />
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          </div>
        ) : !hasAnyExpenseInSelected ? (
          <div className="h-full flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-lg p-6 text-center">
            <p className="text-sm font-medium text-gray-700">
              Nenhum gasto registrado em {selectedYear} para{' '}
              {activeSelectedCategories.length === 1
                ? `a categoria "${activeSelectedCategories[0]}"`
                : 'as categorias selecionadas'}
              .
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Altere o ano ou adicione outras categorias para comparar.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 12, right: 16, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: '#6b7280' }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={76}
                tick={{ fontSize: 12, fill: '#6b7280' }}
                tickFormatter={(val: number) =>
                  val >= 1000
                    ? `R$ ${(val / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`
                    : `R$ ${val.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`
                }
              />
              <RechartsTooltip
                content={<CustomChartTooltip selectedYear={selectedYear} />}
              />
              {activeSelectedCategories.map((cat, idx) => {
                const color = LINE_COLORS[idx % LINE_COLORS.length];
                return (
                  <Line
                    key={cat}
                    type="monotone"
                    dataKey={cat}
                    name={cat}
                    stroke={color}
                    strokeWidth={2.5}
                    dot={{ r: 4, strokeWidth: 2, fill: '#ffffff', stroke: color }}
                    activeDot={{ r: 6, strokeWidth: 2, fill: color, stroke: '#ffffff' }}
                    isAnimationActive={true}
                    animationDuration={300}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Resumo Numérico do Período */}
      {activeSelectedCategories.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-gray-100">
          <div>
            <p className="text-xs text-gray-500">Total em {selectedYear}</p>
            <p className="text-base font-bold text-gray-900 tabular-nums mt-0.5">
              {formatCurrency(summaryMetrics.totalYear)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Média mensal (12 meses)</p>
            <p className="text-base font-bold text-gray-900 tabular-nums mt-0.5">
              {formatCurrency(summaryMetrics.monthlyAvg)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Mês de maior gasto</p>
            <p className="text-base font-bold text-gray-900 tabular-nums mt-0.5 truncate">
              {summaryMetrics.peakMonth !== '-'
                ? `${summaryMetrics.peakMonth} · ${formatCurrency(summaryMetrics.peakAmount)}`
                : '-'}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">
              {activeSelectedCategories.length > 1 ? 'Maior categoria' : 'Categoria analisada'}
            </p>
            <p className="text-base font-bold text-gray-900 tabular-nums mt-0.5 truncate">
              {activeSelectedCategories.length > 1
                ? summaryMetrics.topCategory !== '-'
                  ? `${summaryMetrics.topCategory}`
                  : '-'
                : activeSelectedCategories[0]}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
