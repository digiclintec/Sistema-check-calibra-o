/**
 * Regras e utilitários compartilhados para o modo operacional de cada plano:
 * - Bipe conjunto ('all_at_once') vs Bipe separado ('separated')
 * - Carrinho de devolução ativo (Com Carrinho) vs direto (Sem Carrinho)
 */

export const DEFAULT_SERVICE_CONFIG = {
  enableCalibracao: true,
  enablePreventiva: true,
  enableSeguranca: true,
  executionMode: 'all_at_once',
  enableCarrinhoDevolucao: false
};

export function normalizeServiceConfig(cfg = null, fallback = DEFAULT_SERVICE_CONFIG) {
  const base = fallback || DEFAULT_SERVICE_CONFIG;
  const enableCalibracao = cfg?.enableCalibracao ?? base.enableCalibracao ?? true;
  const enablePreventiva = cfg?.enablePreventiva ?? base.enablePreventiva ?? true;
  const enableSeguranca = cfg?.enableSeguranca ?? base.enableSeguranca ?? true;
  const rawMode = (cfg?.executionMode || base.executionMode) === 'separated' ? 'separated' : 'all_at_once';
  const activeCount = [enableCalibracao, enablePreventiva, enableSeguranca].filter(Boolean).length;

  return {
    enableCalibracao,
    enablePreventiva,
    enableSeguranca,
    // Se apenas 1 serviço estiver ativo, garante modo separado
    executionMode: activeCount <= 1 ? 'separated' : rawMode,
    enableCarrinhoDevolucao:
      cfg?.enableCarrinhoDevolucao !== undefined
        ? Boolean(cfg.enableCarrinhoDevolucao)
        : Boolean(base.enableCarrinhoDevolucao)
  };
}

export function applyExecutionMode(cfg, nextMode) {
  const base = normalizeServiceConfig(cfg);
  if (nextMode === 'all_at_once') {
    return {
      ...base,
      enableCalibracao: true,
      enablePreventiva: true,
      enableSeguranca: true,
      executionMode: 'all_at_once'
    };
  }
  return {
    ...base,
    executionMode: 'separated'
  };
}

export function togglePlanService(cfg, key) {
  const base = normalizeServiceConfig(cfg);
  const next = {
    ...base,
    enableCalibracao: key === 'calibracao' ? !base.enableCalibracao : base.enableCalibracao,
    enablePreventiva: key === 'preventiva' ? !base.enablePreventiva : base.enablePreventiva,
    enableSeguranca: key === 'seguranca' ? !base.enableSeguranca : base.enableSeguranca
  };
  const count = [next.enableCalibracao, next.enablePreventiva, next.enableSeguranca].filter(Boolean).length;
  if (count === 0) return base;
  if (count === 1) {
    next.executionMode = 'separated';
  }
  return next;
}
