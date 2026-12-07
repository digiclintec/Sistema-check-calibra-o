import React from 'react';
import { 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Layers, 
  Percent, 
  Target, 
  Wrench, 
  Zap, 
  LayoutGrid, 
  Package,
  PieChart,
  BarChart3,
  TrendingUp,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { MODALITIES } from '../utils/modalities';

export default function StatsCards({ stats, activeFilter, onSelectFilter, activeModality = 'calibracao' }) {
  const { total, checked, pending, expired, expiringSoon, percent, externa = 0, totalBipados } = stats;
  const currentMod = MODALITIES[activeModality] || MODALITIES.calibracao;

  const validInHouse = Math.max(0, checked - externa);
  const validPercent = total > 0 ? ((validInHouse / total) * 100).toFixed(1) : '0';
  const externaPercent = total > 0 ? ((externa / total) * 100).toFixed(1) : '0';
  const pendingPercent = total > 0 ? ((pending / total) * 100).toFixed(1) : '0';

  // Cálculos geométricos precisos para o Gráfico em Pizza / Rosca SVG (SVG Donut Chart)
  const RADIUS = 38;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS; // ~238.761

  const validStroke = total > 0 ? (validInHouse / total) * CIRCUMFERENCE : 0;
  const externaStroke = total > 0 ? (externa / total) * CIRCUMFERENCE : 0;
  const pendingStroke = total > 0 ? (pending / total) * CIRCUMFERENCE : 0;

  const validOffset = 0;
  const externaOffset = -validStroke;
  const pendingOffset = -(validStroke + externaStroke);

  const modalityLabels = {
    calibracao: {
      checkedTitle: 'Calibrações / OK',
      checkedSubtext: `${percent}% da Calibração concluída`,
      pendingTitle: 'Pendentes de Calibração',
      pendingSubtext: 'Aguardando validação metrológica',
      progressGradient: 'bg-gradient-to-r from-blue-600 to-indigo-500'
    },
    preventiva: {
      checkedTitle: 'Preventivas / OK',
      checkedSubtext: `${percent}% da Preventiva concluída`,
      pendingTitle: 'Pendentes de Preventiva',
      pendingSubtext: 'Aguardando manutenção preventiva',
      progressGradient: 'bg-gradient-to-r from-emerald-600 to-teal-500'
    },
    seguranca: {
      checkedTitle: 'Testes de Seg. / OK',
      checkedSubtext: `${percent}% dos testes TSE realizados`,
      pendingTitle: 'Pendentes de Teste Seg.',
      pendingSubtext: 'Aguardando teste de segurança elétrica',
      progressGradient: 'bg-gradient-to-r from-amber-600 to-orange-500'
    },
    externa: {
      checkedTitle: 'Total Bipados',
      checkedSubtext: `${percent}% já atendidos e separados`,
      pendingTitle: 'Falta Bipar',
      pendingSubtext: 'Aguardando conferência',
      progressGradient: 'bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-500'
    },
    geral: {
      checkedTitle: 'Total Bipados',
      checkedSubtext: `${percent}% já lidos e separados (calibração ou manutenção)`,
      pendingTitle: 'Falta Bipar',
      pendingSubtext: 'Aguardando bipagem e separação',
      progressGradient: 'bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-500'
    }
  }[activeModality] || {
    checkedTitle: 'Total Bipados',
    checkedSubtext: `${percent}% da meta concluída`,
    pendingTitle: 'Falta Bipar',
    pendingSubtext: 'Aguardando conferência',
    progressGradient: 'bg-gradient-to-r from-blue-600 to-indigo-500'
  };

  const isBipadosView = activeModality === 'externa' || activeModality === 'geral';

  const cards = [
    {
      id: 'todos',
      label: 'Total de Aparelhos',
      value: total,
      subtext: 'Cadastrados na planilha',
      icon: Layers,
      color: 'blue',
      borderColor: 'border-blue-500/20',
      bgColor: 'bg-blue-500/10',
      textColor: 'text-blue-600 dark:text-blue-400',
      activeRing: 'ring-2 ring-blue-500 shadow-blue-500/20',
    },
    {
      id: 'checados',
      label: isBipadosView ? 'Total Bipados' : modalityLabels.checkedTitle,
      value: isBipadosView ? (totalBipados ?? checked) : checked,
      subtext: modalityLabels.checkedSubtext,
      icon: CheckCircle2,
      color: activeModality === 'preventiva' ? 'emerald' : (activeModality === 'seguranca' ? 'amber' : (activeModality === 'externa' ? 'purple' : 'blue')),
      borderColor: 'border-emerald-500/20',
      bgColor: 'bg-emerald-500/10',
      textColor: 'text-emerald-600 dark:text-emerald-400',
      activeRing: 'ring-2 ring-emerald-500 shadow-emerald-500/20',
    },
    {
      id: 'pendentes',
      label: modalityLabels.pendingTitle,
      value: pending,
      subtext: modalityLabels.pendingSubtext,
      icon: Clock,
      color: 'amber',
      borderColor: 'border-amber-500/20',
      bgColor: 'bg-amber-500/10',
      textColor: 'text-amber-600 dark:text-amber-400',
      activeRing: 'ring-2 ring-amber-500 shadow-amber-500/20',
    },
    {
      id: 'externa',
      label: 'Manutenção Externa',
      value: externa,
      subtext: 'Terceirizada (conserto/calibração)',
      icon: Package,
      color: 'purple',
      borderColor: 'border-purple-500/20',
      bgColor: 'bg-purple-500/10',
      textColor: 'text-purple-600 dark:text-purple-400',
      activeRing: 'ring-2 ring-purple-500 shadow-purple-500/20',
    },
    {
      id: 'vencidos',
      label: 'Calibração Vencida / Alerta',
      value: expired + expiringSoon,
      subtext: `${expired} vencidos, ${expiringSoon} a vencer`,
      icon: AlertTriangle,
      color: 'rose',
      borderColor: 'border-rose-500/20',
      bgColor: 'bg-rose-500/10',
      textColor: 'text-rose-600 dark:text-rose-400',
      activeRing: 'ring-2 ring-rose-500 shadow-rose-500/20',
    }
  ];

  return (
    <div className="space-y-2.5 sm:space-y-3 w-full overflow-hidden">
      
      {/* ============================================================
          DASHBOARD HERO EXECUTIVO COM GRÁFICO EM PIZZA / ROSCA (STITCH TOKENS)
      ============================================================ */}
      <div className="bg-surface-container border border-outline-variant rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm w-full relative overflow-hidden transition-colors duration-200">
        
        {/* Glow de fundo estético */}
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-48 h-48 bg-secondary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 relative">
          
          {/* LADO ESQUERDO: GRÁFICO EM PIZZA / ROSCA SVG */}
          <div className="relative shrink-0 flex items-center justify-center">
            <svg 
              className="w-28 h-28 sm:w-32 sm:h-32 transform -rotate-90 drop-shadow-sm" 
              viewBox="0 0 100 100"
            >
              {/* Trilha de fundo (neutra) */}
              <circle
                cx="50"
                cy="50"
                r={RADIUS}
                fill="transparent"
                strokeWidth="10"
                className="text-surface-container-highest stroke-current"
              />

              {total > 0 && (
                <>
                  {/* Fatia 1: Validadas / Checadas no Hospital */}
                  {validInHouse > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={RADIUS}
                      fill="transparent"
                      strokeWidth="10"
                      strokeDasharray={`${validStroke} ${CIRCUMFERENCE}`}
                      strokeDashoffset={validOffset}
                      className="text-primary stroke-current transition-all duration-700 ease-out"
                    />
                  )}

                  {/* Fatia 2: Manutenção Externa / Terceirizada */}
                  {externa > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={RADIUS}
                      fill="transparent"
                      strokeWidth="10"
                      strokeDasharray={`${externaStroke} ${CIRCUMFERENCE}`}
                      strokeDashoffset={externaOffset}
                      className="text-secondary stroke-current transition-all duration-700 ease-out"
                    />
                  )}

                  {/* Fatia 3: Pendentes de Bipagem */}
                  {pending > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={RADIUS}
                      fill="transparent"
                      strokeWidth="10"
                      strokeDasharray={`${pendingStroke} ${CIRCUMFERENCE}`}
                      strokeDashoffset={pendingOffset}
                      className="text-warning/60 stroke-current transition-all duration-700 ease-out"
                    />
                  )}
                </>
              )}
            </svg>

            {/* Centro do Gráfico: Percentual & Total */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="font-headline text-xl sm:text-2xl font-black tabular-nums tracking-tight text-on-surface leading-none">
                {percent}%
              </span>
              <span className="text-[10px] font-bold text-on-surface-variant mt-0.5 tabular-nums">
                {checked}/{total}
              </span>
              <span className={`text-[8px] font-black uppercase tracking-wider mt-0.5 ${
                percent === 100 
                  ? 'text-emerald-500' 
                  : 'text-primary'
              }`}>
                {percent === 100 ? '✓ 100% OK' : 'BIPADOS'}
              </span>
            </div>
          </div>

          {/* LADO DIREITO: DASHBOARD INFORMATIVO & LEGENDA INTERATIVA */}
          <div className="flex-1 min-w-0 w-full space-y-3">
            
            {/* Header com Identificador da Frente e Meta */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-outline-variant pb-2">
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container">
                    Dashboard Metrológico
                  </span>
                  <span className="font-headline text-xs sm:text-sm font-black text-on-surface">
                    {currentMod.name}
                  </span>
                </div>
                <p className="text-[11px] text-on-surface-variant mt-0.5">
                  Distribuição e cobertura em tempo real da carga de trabalho hospitalar.
                </p>
              </div>

              <div className="text-left sm:text-right shrink-0">
                <span className="text-[11px] font-mono text-on-surface-variant block tabular-nums">
                  Carga Total: <strong className="text-on-surface">{total} equipamentos</strong>
                </span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-success-container text-on-success-container inline-block mt-0.5 tabular-nums">
                  {checked} atendidos ({percent}%)
                </span>
              </div>
            </div>

            {/* Barra Segmentada Multi-Cores Proporcional */}
            <div className="space-y-1">
              <div className="w-full bg-surface-container-highest h-3 rounded-full overflow-hidden flex shadow-inner p-0.5 gap-0.5">
                {/* Segmento Validadas */}
                {parseFloat(validPercent) > 0 && (
                  <div
                    style={{ width: `${validPercent}%` }}
                    className="h-full bg-primary rounded-full transition-all duration-500"
                    title={`Validadas no Hospital: ${validInHouse} (${validPercent}%)`}
                  />
                )}
                {/* Segmento Manutenção Externa */}
                {parseFloat(externaPercent) > 0 && (
                  <div
                    style={{ width: `${externaPercent}%` }}
                    className="h-full bg-secondary rounded-full transition-all duration-500"
                    title={`Manutenção Externa: ${externa} (${externaPercent}%)`}
                  />
                )}
                {/* Segmento Pendentes */}
                {parseFloat(pendingPercent) > 0 && (
                  <div
                    style={{ width: `${pendingPercent}%` }}
                    className="h-full bg-warning/70 rounded-full transition-all duration-500"
                    title={`Pendentes: ${pending} (${pendingPercent}%)`}
                  />
                )}
              </div>
            </div>

            {/* Legenda Interativa com Acesso Rápido a Filtros */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-0.5">
              
              {/* 1. Validadas no Hospital */}
              <button
                type="button"
                onClick={() => onSelectFilter('checados')}
                className={`p-2 rounded-xl border text-left transition active:scale-95 flex items-center justify-between gap-1.5 ${
                  activeFilter === 'checados'
                    ? 'bg-primary-container border-primary shadow-xs ring-1 ring-primary/40'
                    : 'bg-surface-container-low border-outline-variant hover:border-primary/50'
                }`}
                title="Filtrar por equipamentos validados no hospital"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                    <span className="text-[10px] font-bold text-on-surface truncate">
                      Validadas
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-on-surface-variant pl-4 tabular-nums">
                    {validPercent}%
                  </div>
                </div>
                <span className="text-xs sm:text-sm font-extrabold font-mono text-primary shrink-0 tabular-nums">
                  {validInHouse}
                </span>
              </button>

              {/* 2. Manutenção Externa */}
              <button
                type="button"
                onClick={() => onSelectFilter('externa')}
                className={`p-2 rounded-xl border text-left transition active:scale-95 flex items-center justify-between gap-1.5 ${
                  activeFilter === 'externa'
                    ? 'bg-secondary-container border-secondary shadow-xs ring-1 ring-secondary/40'
                    : 'bg-surface-container-low border-outline-variant hover:border-secondary/50'
                }`}
                title="Filtrar por equipamentos em manutenção externa"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-secondary shrink-0" />
                    <span className="text-[10px] font-bold text-on-surface truncate">
                      Manut. Ext.
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-on-surface-variant pl-4 tabular-nums">
                    {externaPercent}%
                  </div>
                </div>
                <span className="text-xs sm:text-sm font-extrabold font-mono text-secondary shrink-0 tabular-nums">
                  {externa}
                </span>
              </button>

              {/* 3. Pendentes de Bipagem */}
              <button
                type="button"
                onClick={() => onSelectFilter('pendentes')}
                className={`p-2 rounded-xl border text-left transition active:scale-95 flex items-center justify-between gap-1.5 col-span-2 sm:col-span-1 ${
                  activeFilter === 'pendentes'
                    ? 'bg-warning-container border-warning shadow-xs ring-1 ring-warning/40'
                    : 'bg-surface-container-low border-outline-variant hover:border-warning/50'
                }`}
                title="Filtrar por equipamentos ainda pendentes de bipagem"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-warning shrink-0" />
                    <span className="text-[10px] font-bold text-on-surface truncate">
                      Pendentes
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-on-surface-variant pl-4 tabular-nums">
                    {pendingPercent}%
                  </div>
                </div>
                <span className="text-xs sm:text-sm font-extrabold font-mono text-warning shrink-0 tabular-nums">
                  {pending}
                </span>
              </button>

            </div>

          </div>

        </div>

      </div>

      {/* ============================================================
          CARDS GRID (5 KPI Cards com Filtros Rápidos de Status)
      ============================================================ */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3 w-full">
        {cards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeFilter === card.id;

          return (
            <button
              key={card.id}
              onClick={() => onSelectFilter(card.id)}
              className={`p-3 sm:p-4 rounded-2xl text-left border transition-all duration-200 flex flex-col justify-between relative group min-w-0 overflow-hidden ${
                isSelected
                  ? 'border-primary ring-2 ring-primary/40 bg-surface-container shadow-lg'
                  : 'bg-surface-container border-outline-variant hover:border-primary/50 shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1.5 sm:mb-2">
                <span className="text-[10px] sm:text-xs font-semibold text-on-surface-variant truncate pr-1">
                  {card.label}
                </span>
                <div className={`p-1.5 sm:p-2 rounded-xl ${card.bgColor} ${card.textColor} shrink-0`}>
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>

              <div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-on-surface font-mono tracking-tight tabular-nums">
                  {card.value}
                </div>
                <div className="text-[9px] sm:text-[11px] text-on-surface-variant mt-0.5 truncate">
                  {card.subtext}
                </div>
              </div>

              {isSelected && (
                <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary animate-ping"></div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

