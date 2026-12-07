import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Check, 
  X, 
  Zap, 
  Layers, 
  Wrench, 
  Target, 
  ShieldCheck, 
  Sparkles, 
  CheckSquare, 
  Users, 
  Info,
  Clock,
  ArrowRight,
  Lock,
  Truck,
  KeyRound,
  RotateCcw
} from 'lucide-react';

export default function SheetServicesConfigModal({
  isOpen,
  onClose,
  serviceConfig,
  onSaveConfig,
  hospitalName = '',
  planTitle = '',
  totalEquipments = 0,
  isInitialSetup = false
}) {
  const [enableCalibracao, setEnableCalibracao] = useState(true);
  const [enablePreventiva, setEnablePreventiva] = useState(true);
  const [enableSeguranca, setEnableSeguranca] = useState(true);
  const [executionMode, setExecutionMode] = useState('all_at_once'); // Padrão: 'all_at_once' (Pacote Completo Fixado)
  const [enableCarrinhoDevolucao, setEnableCarrinhoDevolucao] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setEnableCalibracao(serviceConfig?.enableCalibracao ?? true);
      setEnablePreventiva(serviceConfig?.enablePreventiva ?? true);
      setEnableSeguranca(serviceConfig?.enableSeguranca ?? true);
      setExecutionMode(serviceConfig?.executionMode || 'all_at_once');
      setEnableCarrinhoDevolucao(Boolean(serviceConfig?.enableCarrinhoDevolucao));
    }
  }, [isOpen, serviceConfig]);

  if (!isOpen) return null;

  // Alterna serviço garantindo pelo menos 1 ativo; se restar só 1 (ex: só Calibração), muda automaticamente para "Separado um por um"
  const toggleService = (key) => {
    const next = {
      calibracao: key === 'calibracao' ? !enableCalibracao : enableCalibracao,
      preventiva: key === 'preventiva' ? !enablePreventiva : enablePreventiva,
      seguranca: key === 'seguranca' ? !enableSeguranca : enableSeguranca
    };
    const nextCount = [next.calibracao, next.preventiva, next.seguranca].filter(Boolean).length;
    if (nextCount === 0) return;

    setEnableCalibracao(next.calibracao);
    setEnablePreventiva(next.preventiva);
    setEnableSeguranca(next.seguranca);

    if (nextCount === 1) {
      setExecutionMode('separated');
    }
  };

  const handleSetOnlyCalibracao = () => {
    setEnableCalibracao(true);
    setEnablePreventiva(false);
    setEnableSeguranca(false);
    setExecutionMode('separated');
  };

  const handleSelectAllAtOnce = () => {
    setEnableCalibracao(true);
    setEnablePreventiva(true);
    setEnableSeguranca(true);
    setExecutionMode('all_at_once');
  };

  const activeCount = [enableCalibracao, enablePreventiva, enableSeguranca].filter(Boolean).length;

  const handleSave = (e) => {
    e.preventDefault();
    onSaveConfig({
      enableCalibracao,
      enablePreventiva,
      enableSeguranca,
      executionMode,
      enableCarrinhoDevolucao
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Simples e Direto */}
        <div className="relative p-5 pb-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-slate-900 text-white shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner">
                <Settings className="w-5 h-5 text-blue-200" />
              </div>
              <div>
                <h3 className="font-extrabold text-base sm:text-lg tracking-tight">
                  {isInitialSetup ? 'Configuração Rápida (2 Passos)' : 'Configurações Fáceis da Planilha'}
                </h3>
                <p className="text-xs text-white/80 truncate">
                  {hospitalName} {planTitle ? `• ${planTitle}` : ''}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {isInitialSetup && (
            <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold bg-white/15 backdrop-blur-xs px-2.5 py-1.5 rounded-xl border border-white/20">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Tudo pronto com {totalEquipments} aparelhos! Basta escolher abaixo e clicar em Salvar:</span>
            </div>
          )}
        </div>

        {/* Content Form */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs sm:text-sm">
          
          {/* Atalho Super Fácil */}
          <div className="p-3.5 rounded-2xl bg-primary-container/50 border border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="font-black text-xs sm:text-sm text-on-surface flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>Não quer complicação? Use o Padrão Fácil</span>
              </div>
              <p className="text-[11px] text-on-surface-variant mt-0.5">
                Um único bip na câmera já marca Calibração, Preventiva e Segurança juntas.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSelectAllAtOnce}
              className="px-3.5 py-2 rounded-xl bg-primary hover:opacity-90 text-on-primary text-xs font-black shadow-md transition shrink-0 flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>Usar Padrão Fácil</span>
            </button>
          </div>

          {/* Seção 1: Quais serviços deseja checar nesta planilha */}
          <div className="space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-blue-500" />
                <span>Passo 1: O que você vai conferir nos aparelhos?</span>
              </label>

              <button
                type="button"
                onClick={handleSetOnlyCalibracao}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                  enableCalibracao && !enablePreventiva && !enableSeguranca
                    ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Só Calibração
              </button>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Toque para ligar ou desligar o que faz parte deste plano:
            </p>

            {/* Grid dos 3 Serviços */}
            <div className="space-y-2 pt-1">
              
              {/* Calibração Metrológica */}
              <button
                type="button"
                onClick={() => toggleService('calibracao')}
                className={`w-full p-3 rounded-2xl border text-left transition flex items-center justify-between gap-3 ${
                  enableCalibracao
                    ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    enableCalibracao ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                  }`}>
                    <Target className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Calibração Metrológica
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Conferência metrológica e calibração dos equipamentos
                    </div>
                  </div>
                </div>

                <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                  enableCalibracao ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600'
                }`}>
                  {enableCalibracao && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </button>

              {/* Manutenção Preventiva */}
              <button
                type="button"
                onClick={() => toggleService('preventiva')}
                className={`w-full p-3 rounded-2xl border text-left transition flex items-center justify-between gap-3 ${
                  enablePreventiva
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    enablePreventiva ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                  }`}>
                    <Wrench className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Manutenção Preventiva
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Inspeção de bateria, limpeza técnica e mecanismo
                    </div>
                  </div>
                </div>

                <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                  enablePreventiva ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 dark:border-slate-600'
                }`}>
                  {enablePreventiva && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </button>

              {/* Teste de Segurança Elétrica (TSE) */}
              <button
                type="button"
                onClick={() => toggleService('seguranca')}
                className={`w-full p-3 rounded-2xl border text-left transition flex items-center justify-between gap-3 ${
                  enableSeguranca
                    ? 'bg-purple-50/70 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    enableSeguranca ? 'bg-purple-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-400'
                  }`}>
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Teste de Segurança Elétrica (TSE)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Corrente de fuga, aterramento e isolação (NBR IEC 60601)
                    </div>
                  </div>
                </div>

                <div className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                  enableSeguranca ? 'bg-purple-600 border-purple-600 text-white' : 'border-slate-300 dark:border-slate-600'
                }`}>
                  {enableSeguranca && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </button>

            </div>
          </div>

          {/* Seção 2: Modo de Bipagem e Checagem */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>2. Como deseja bipar os equipamentos?</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              
              {/* Opção A: Tudo de Uma Vez */}
              <button
                type="button"
                onClick={handleSelectAllAtOnce}
                className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between ${
                  executionMode === 'all_at_once'
                    ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-200 shadow-sm ring-2 ring-amber-500/40'
                    : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-extrabold text-xs sm:text-sm flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <Zap className="w-4 h-4" />
                      <span>Tudo de uma vez</span>
                    </span>
                    {executionMode === 'all_at_once' && (
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    <strong>1 único bip</strong> valida automaticamente todos os serviços ativos juntos.
                  </p>
                </div>
                <div className="mt-2 text-[10px] text-amber-700 dark:text-amber-300 font-bold bg-amber-500/15 px-2 py-0.5 rounded-md w-fit">
                  ⚡ Recomendado para 1 técnico fazendo tudo
                </div>
              </button>

              {/* Opção B: Separado um por um */}
              <button
                type="button"
                onClick={() => setExecutionMode('separated')}
                className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between ${
                  executionMode === 'separated'
                    ? 'bg-blue-500/10 border-blue-500 text-blue-900 dark:text-blue-200 shadow-sm ring-2 ring-blue-500/40'
                    : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-extrabold text-xs sm:text-sm flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                      <Users className="w-4 h-4" />
                      <span>Separado um por um</span>
                    </span>
                    {executionMode === 'separated' && (
                      <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    )}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    Cada equipe bipa apenas a sua modalidade selecionada (Calibração, Preventiva ou TSE).
                  </p>
                </div>
                <div className="mt-2 text-[10px] text-blue-700 dark:text-blue-300 font-bold bg-blue-500/15 px-2 py-0.5 rounded-md w-fit">
                  🎯 Recomendado para 2 ou mais equipes
                </div>
              </button>

            </div>
          </div>

          {/* Seção 3: Logística e Carrinho de Devolução aos Setores */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-emerald-500" />
                <span>3. Logística: Carrinho & Devolução aos Setores</span>
              </label>

              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                enableCarrinhoDevolucao 
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' 
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}>
                {enableCarrinhoDevolucao ? 'Com Carrinho' : 'Sem Carrinho'}
              </span>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Escolha livremente se este plano utiliza a aba de separação e devolução de equipamentos no carrinho ou se opera direto sem carrinho.
            </p>

            {/* Seletor Direto: Sem Carrinho vs Com Carrinho (1 clique, sem senha) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEnableCarrinhoDevolucao(false)}
                className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                  !enableCarrinhoDevolucao
                    ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-500 ring-1 ring-blue-500/40 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  !enableCarrinhoDevolucao ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                }`}>
                  <X className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-xs text-slate-900 dark:text-white">
                    Sem Carrinho de Devolução
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Oculta aba, barra de devolução no celular e avisos de remessa.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setEnableCarrinhoDevolucao(true)}
                className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                  enableCarrinhoDevolucao
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-500 ring-1 ring-emerald-500/40 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  enableCarrinhoDevolucao ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                }`}>
                  <Truck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-xs text-slate-900 dark:text-white">
                    Com Carrinho & Devolução
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Ativa separação por setor e confirmação de entrega aos setores.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Resumo da Configuração Escolhida */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Resumo do Modo Operacional:</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              • Serviços contratados / ativos: <strong>{activeCount} de 3</strong> ({[
                enableCalibracao ? 'Calibração' : null,
                enablePreventiva ? 'Preventiva' : null,
                enableSeguranca ? 'Seg. Elétrica' : null
              ].filter(Boolean).join(', ')})
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              • Regra de Bipagem: <strong>{executionMode === 'all_at_once' ? '🔒 1 Bip carimba Calibração + Preventiva + Seg. Elétrica juntas (Fixado)' : 'Bipa por frentes separadas de trabalho'}</strong>
            </p>
            {executionMode === 'all_at_once' && (
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                ✓ Prevenção de erros ativada: O scanner bipará todas as etapas juntas. A única exceção alterável é Manutenção Externa.
              </p>
            )}
          </div>

          {/* Botões do Rodapé */}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition text-xs sm:text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="flex-1 py-2.5 px-4 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-500 transition text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/20 active:scale-95"
            >
              <Check className="w-4 h-4" />
              <span>{isInitialSetup ? 'Iniciar com Esta Configuração' : 'Salvar Configurações'}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}

