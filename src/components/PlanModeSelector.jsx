import React from 'react';
import { Zap, Users, Truck, X, Target, Wrench, ShieldCheck } from 'lucide-react';
import { applyExecutionMode, normalizeServiceConfig, togglePlanService } from '../utils/serviceConfig';

/**
 * Seletor visual reutilizável do modo do plano:
 * - Bipe conjunto (Tudo de uma vez) vs Bipes separados (Um por um)
 * - Logística Com Carrinho vs Sem Carrinho de Devolução
 */
export default function PlanModeSelector({ value, onChange, compact = false }) {
  const cfg = normalizeServiceConfig(value);

  const handleSetOnlyCalibracao = () => {
    onChange({
      ...cfg,
      enableCalibracao: true,
      enablePreventiva: false,
      enableSeguranca: false,
      executionMode: 'separated'
    });
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      {/* 1. Bipe Conjunto vs Separado */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>Modo de Bipagem</span>
          </span>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            {cfg.executionMode === 'all_at_once' ? '⚡ Conjunto (1 bip p/ tudo)' : '🎯 Separado (1 por 1)'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange(applyExecutionMode(cfg, 'all_at_once'))}
            className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2 ${
              cfg.executionMode === 'all_at_once'
                ? 'bg-amber-500/15 border-amber-500 text-amber-900 dark:text-amber-200 ring-1 ring-amber-500/40'
                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            <Zap className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.executionMode === 'all_at_once' ? 'text-amber-500' : 'text-slate-400'}`} />
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight">Conjunto</div>
              <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                1 bip marca Calibração, Preventiva e TSE
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChange(applyExecutionMode(cfg, 'separated'))}
            className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2 ${
              cfg.executionMode === 'separated'
                ? 'bg-blue-500/15 border-blue-500 text-blue-900 dark:text-blue-200 ring-1 ring-blue-500/40'
                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            <Users className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.executionMode === 'separated' ? 'text-blue-500' : 'text-slate-400'}`} />
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight">Separado</div>
              <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                Bipa cada serviço separadamente
              </div>
            </div>
          </button>
        </div>

        {/* Serviços incluídos */}
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <button
            type="button"
            onClick={() => onChange(togglePlanService(cfg, 'calibracao'))}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
              cfg.enableCalibracao
                ? 'bg-blue-500/15 border-blue-500/50 text-blue-700 dark:text-blue-300'
                : 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400'
            }`}
          >
            <Target className="w-3 h-3" />
            <span>Calibração</span>
          </button>

          <button
            type="button"
            onClick={() => onChange(togglePlanService(cfg, 'preventiva'))}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
              cfg.enablePreventiva
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-700 dark:text-amber-300'
                : 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400'
            }`}
          >
            <Wrench className="w-3 h-3" />
            <span>Preventiva</span>
          </button>

          <button
            type="button"
            onClick={() => onChange(togglePlanService(cfg, 'seguranca'))}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
              cfg.enableSeguranca
                ? 'bg-purple-500/15 border-purple-500/50 text-purple-700 dark:text-purple-300'
                : 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>Seg. Elétrica</span>
          </button>

          <button
            type="button"
            onClick={handleSetOnlyCalibracao}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
              cfg.enableCalibracao && !cfg.enablePreventiva && !cfg.enableSeguranca
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400'
            }`}
            title="Ativar apenas Calibração no modo separado"
          >
            Só Calibração
          </button>
        </div>
      </div>

      {/* 2. Com Carrinho vs Sem Carrinho */}
      <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Logística / Carrinho de Devolução</span>
          </span>
          <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
            cfg.enableCarrinhoDevolucao
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}>
            {cfg.enableCarrinhoDevolucao ? 'Com Carrinho' : 'Sem Carrinho'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...cfg, enableCarrinhoDevolucao: false })}
            className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2 ${
              !cfg.enableCarrinhoDevolucao
                ? 'bg-blue-500/15 border-blue-500 text-blue-900 dark:text-blue-200 ring-1 ring-blue-500/40'
                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            <X className={`w-4 h-4 shrink-0 mt-0.5 ${!cfg.enableCarrinhoDevolucao ? 'text-blue-500' : 'text-slate-400'}`} />
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight">Sem Carrinho</div>
              <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                Bipagem direta sem aba de devolução
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...cfg, enableCarrinhoDevolucao: true })}
            className={`p-2.5 rounded-xl border text-left transition flex items-start gap-2 ${
              cfg.enableCarrinhoDevolucao
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500/40'
                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            <Truck className={`w-4 h-4 shrink-0 mt-0.5 ${cfg.enableCarrinhoDevolucao ? 'text-emerald-500' : 'text-slate-400'}`} />
            <div className="min-w-0">
              <div className="text-xs font-extrabold leading-tight">Com Carrinho</div>
              <div className="text-[10px] opacity-80 leading-snug mt-0.5">
                Separa por setor e registra devolução
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
