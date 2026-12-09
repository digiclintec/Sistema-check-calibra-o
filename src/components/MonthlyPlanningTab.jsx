import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Calendar, 
  FileSpreadsheet, 
  Upload, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Download, 
  Trash2, 
  ArrowRight, 
  Sparkles, 
  Building2, 
  Layers, 
  Check, 
  Filter, 
  X,
  FileText,
  CalendarDays,
  AlertCircle,
  Tag,
  Cpu,
  ChevronRight,
  TrendingUp,
  ShieldAlert,
  Search,
  Pencil,
  Zap,
  Database,
  RefreshCw,
  Lock,
  Unlock,
  Trophy,
  CheckCheck,
  RotateCcw,
  ShieldCheck,
  Copy,
  Eye,
  Radio
} from 'lucide-react';
import { parseEquipmentFile } from '../utils/fileEquipmentParser.js';
import { detectEquipmentCategory } from '../utils/equipmentCategory.js';
import { syncLocalPlanWithArkmeds } from '../utils/arkmedsPlanSync.js';
import { DEFAULT_SERVICE_CONFIG, normalizeServiceConfig, applyExecutionMode } from '../utils/serviceConfig.js';
import PlanModeSelector from './PlanModeSelector.jsx';

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const normalizeSearchText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const ARKMEDS_UNIT_BADGE_MAP = {
  HGLB: 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800',
  HA: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  HM: 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800',
  HG: 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  GERAL: 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-800',
  CME: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
  IPEM: 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border-cyan-300 dark:border-cyan-800',
  NEFRO: 'bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-300 border-violet-300 dark:border-violet-800'
};

export default function MonthlyPlanningTab({
  plans = [],
  activePlanId,
  onSwitchPlan,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onOpenClosePlanModal,
  hospitalName,
  onNavigateToScanner,
  onOpenAddEquipment,
  onEditEquipment,
  onNavigateToConferencia,
  onNavigateToAuditoria,
  onNavigateToLiveCompare,
  onRefreshData,
  activeHospitalId,
  hospitalUnitTag = '',
  isMaster = false,
  serviceConfig = DEFAULT_SERVICE_CONFIG,
  initialSubTab = 'planos',
  externalArkmedsPlans = null,
  onSyncArkmedsPlans = null
}) {
  // Sub-abas de visualização: 'planos' (Cards de Planos), 'cronograma' (Previsão Anual) ou 'arkmeds' (Planos Ativos Arkmeds)
  const [activeSubTab, setActiveSubTab] = useState(initialSubTab || 'planos');

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  // Planos Ativos do Arkmeds (Sincronização Automática Somente Leitura)
  const [arkmedsPlans, setArkmedsPlans] = useState(() => Array.isArray(externalArkmedsPlans) ? externalArkmedsPlans : []);
  const [isLoadingArkmedsPlans, setIsLoadingArkmedsPlans] = useState(false);
  const [arkmedsLoadError, setArkmedsLoadError] = useState('');
  const [arkmedsLastSynced, setArkmedsLastSynced] = useState(null);
  const [enablingPlanId, setEnablingPlanId] = useState(null);

  // Clona qualquer plano local ativo dentro do sistema para uma nova planilha independente
  const [cloningLocalPlanId, setCloningLocalPlanId] = useState(null);
  const [syncingArkPlanId, setSyncingArkPlanId] = useState(null);
  const [planSyncToast, setPlanSyncToast] = useState(null);

  const handleSyncLocalPlanWithArkmeds = async (plan) => {
    if (!plan?.id || !plan?.arkmedsPlanId || syncingArkPlanId) return;
    setSyncingArkPlanId(plan.id);
    setPlanSyncToast(null);
    try {
      const data = await syncLocalPlanWithArkmeds({
        hospitalId: activeHospitalId,
        localPlanId: plan.id,
        arkmedsPlanId: plan.arkmedsPlanId,
        removeMissing: true
      });
      setPlanSyncToast({ type: 'success', text: data.message });
      if (onRefreshData) await onRefreshData();
      if (onSwitchPlan) onSwitchPlan(plan.id);
    } catch (err) {
      setPlanSyncToast({ type: 'error', text: err.message || 'Erro ao sincronizar plano com Arkmeds.' });
    } finally {
      setSyncingArkPlanId(null);
    }
  };
  const handleCloneLocalPlan = async (plan, serviceConfigOverride = null) => {
    if (!plan?.id) return;
    setCloningLocalPlanId(plan.id);
    try {
      const res = await fetch('/api/plans/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId: activeHospitalId,
          planId: plan.id,
          resetChecks: true,
          ...(serviceConfigOverride ? { serviceConfig: serviceConfigOverride } : {})
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.message || 'Falha ao clonar plano.');
        return;
      }
      if (onRefreshData) await onRefreshData();
      if (onSwitchPlan && data.plan) await onSwitchPlan(data.plan.id, data.serviceConfig || serviceConfigOverride);
    } catch (err) {
      alert('Erro ao clonar plano: ' + err.message);
    } finally {
      setCloningLocalPlanId(null);
    }
  };

  // Modal de configuração (Bipe Conjunto/Separado + Com/Sem Carrinho) na hora da ativação
  const [pendingActivation, setPendingActivation] = useState(null);
  const [isConfirmingActivation, setIsConfirmingActivation] = useState(false);

  const openActivationModal = ({ type, plan, mode = 'sync', afterAction = 'conferencia', localPlanId = null }) => {
    if (!plan) return;
    setPendingActivation({
      type,
      plan,
      mode,
      afterAction,
      localPlanId,
      config: normalizeServiceConfig(plan?.serviceConfig, serviceConfig)
    });
  };

  // Modal de Pré-visualização dos Aparelhos dentro de um Plano Arkmeds
  const [previewArkPlan, setPreviewArkPlan] = useState(null);
  const [previewArkEquipments, setPreviewArkEquipments] = useState([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    if (Array.isArray(externalArkmedsPlans) && externalArkmedsPlans.length > 0) {
      setArkmedsPlans(externalArkmedsPlans);
    }
  }, [externalArkmedsPlans]);

  // Detecta a unidade correspondente ao hospital ativo da equipe (sem forçar HGLB como padrão)
  const activeHospitalUnitTag = useMemo(() => {
    if (hospitalUnitTag === 'NONE') return '';
    if (hospitalUnitTag) return hospitalUnitTag;
    const name = String(hospitalName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
    if (!name) return '';
    if (name.includes('LUIZ BUAIZ') || name.includes('HGLB') || /\bHL\b/.test(name) || name.includes('GERAL')) return 'HGLB';
    if (name.includes('AQUIDABAN') || name.includes('AQUIDABA') || /\bHA\b/.test(name)) return 'HA';
    if (name.includes('MATERNIDADE') || name.includes('SUMARE') || /\bHM\b/.test(name)) return 'HM';
    if (name.includes('GUARAPARI') || /\bHG\b/.test(name)) return 'HG';
    return '';
  }, [hospitalName, hospitalUnitTag]);

  const currentMonthIndex = new Date().getMonth();
  const currentMonthName = MONTH_NAMES[currentMonthIndex];
  const normalizedCurrentMonth = normalizeSearchText(currentMonthName);

  const isCurrentMonthArkmedsPlan = (plan) => {
    if (!plan) return false;
    return (
      normalizeSearchText(plan.period) === normalizedCurrentMonth ||
      normalizeSearchText(plan.title).includes(normalizedCurrentMonth)
    );
  };

  const [arkmedsUnitFilter, setArkmedsUnitFilter] = useState('todos');
  const [arkmedsMonthFilter, setArkmedsMonthFilter] = useState('todos'); // 'todos' | 'current_month'
  const [arkmedsSearch, setArkmedsSearch] = useState('');
  const [arkmedsSearchInput, setArkmedsSearchInput] = useState('');
  const arkmedsResultsRef = useRef(null);

  // Contagem de planos por unidade hospitalar
  const arkmedsUnitCounts = useMemo(() => {
    const counts = { todos: arkmedsPlans.length, HGLB: 0, HA: 0, HM: 0, HG: 0, outros: 0 };
    arkmedsPlans.forEach(p => {
      if (['HGLB', 'HA', 'HM', 'HG'].includes(p.unitTag)) {
        counts[p.unitTag] = (counts[p.unitTag] || 0) + 1;
      } else {
        counts.outros = (counts.outros || 0) + 1;
      }
    });
    return counts;
  }, [arkmedsPlans]);

  // Planos Arkmeds filtrados por unidade + busca textual e ordenados (hospital da equipe primeiro)
  const sortedFilteredArkmedsPlans = useMemo(() => {
    const q = normalizeSearchText(arkmedsSearch);
    return arkmedsPlans
      .filter(p => {
        if (arkmedsUnitFilter === 'outros') {
          if (['HGLB', 'HA', 'HM', 'HG'].includes(p.unitTag)) return false;
        } else if (arkmedsUnitFilter !== 'todos' && p.unitTag !== arkmedsUnitFilter) {
          return false;
        }

        if (q) {
          return (
            normalizeSearchText(p.title).includes(q) ||
            normalizeSearchText(p.unitName).includes(q) ||
            normalizeSearchText(p.period).includes(q) ||
            normalizeSearchText(p.unitTag).includes(q) ||
            String(p.id).includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aSame = a.unitTag === activeHospitalUnitTag ? 1 : 0;
        const bSame = b.unitTag === activeHospitalUnitTag ? 1 : 0;
        if (aSame !== bSame) return bSame - aSame;
        return (b.numericId || Number(b.id) || 0) - (a.numericId || Number(a.id) || 0);
      });
  }, [arkmedsPlans, arkmedsUnitFilter, arkmedsSearch, activeHospitalUnitTag]);

  // Somente os planos do mês atual (respeitando filtro de unidade/busca)
  const currentMonthArkmedsPlans = useMemo(() => {
    return sortedFilteredArkmedsPlans.filter(isCurrentMonthArkmedsPlan);
  }, [sortedFilteredArkmedsPlans, normalizedCurrentMonth]);

  const totalCurrentMonthArkmedsCount = useMemo(() => {
    return arkmedsPlans.filter(isCurrentMonthArkmedsPlan).length;
  }, [arkmedsPlans, normalizedCurrentMonth]);

  const handleArkmedsSearchSubmit = (e) => {
    if (e) e.preventDefault();
    setArkmedsSearch(arkmedsSearchInput);
    if (arkmedsResultsRef.current) {
      arkmedsResultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleClearArkmedsSearch = () => {
    setArkmedsSearchInput('');
    setArkmedsSearch('');
  };

  // Carrega lista de planos ativos do Arkmeds (com auto-refresh opcional)
  const loadArkmedsPlans = async (force = false) => {
    setIsLoadingArkmedsPlans(true);
    setArkmedsLoadError('');
    try {
      const res = await fetch(`/api/arkmeds/plans${force ? '?refresh=true' : ''}`);
      const data = await res.json();
      if (data.success && data.plans) {
        setArkmedsPlans(data.plans);
        setArkmedsLastSynced(data.syncedAt || new Date().toISOString());
        if (onSyncArkmedsPlans) onSyncArkmedsPlans(data.plans);
      } else {
        setArkmedsLoadError(data.message || 'Erro ao carregar planos do Arkmeds.');
      }
    } catch (err) {
      setArkmedsLoadError('Erro de conexão ao carregar planos: ' + err.message);
    } finally {
      setIsLoadingArkmedsPlans(false);
    }
  };

  // Carrega automaticamente ao abrir Planejamento / aba Arkmeds + auto-sync a cada 45s
  useEffect(() => {
    loadArkmedsPlans(false);
    const interval = setInterval(() => {
      loadArkmedsPlans(true);
    }, 45000);
    return () => clearInterval(interval);
  }, []);

  // Visualiza todos os equipamentos dentro de um Plano Ativo do Arkmeds ANTES de duplicar
  const handlePreviewArkmedsPlan = async (plan) => {
    if (!plan || !plan.id) return;
    setPreviewArkPlan(plan);
    setPreviewArkEquipments([]);
    setPreviewSearch('');
    setPreviewError('');
    setIsLoadingPreview(true);
    try {
      const res = await fetch(`/api/arkmeds/plans/${encodeURIComponent(plan.id)}/equipments`);
      const data = await res.json();
      if (res.ok && data.success) {
        setPreviewArkEquipments(data.equipments || []);
      } else {
        setPreviewError(data.message || 'Não foi possível carregar os aparelhos deste plano.');
      }
    } catch (err) {
      setPreviewError('Erro ao buscar aparelhos do plano: ' + err.message);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // Habilita/ativa um plano ativo do Arkmeds na planilha e mantém sincronizado com o Arkmeds
  const handleEnableArkmedsPlan = async (plan, mode = 'sync', afterAction = 'conferencia', serviceConfigOverride = null, localPlanId = null) => {
    if (!plan || !plan.id) return;
    setEnablingPlanId(plan.id);
    try {
      const endpoint = mode === 'duplicate' ? '/api/arkmeds/plans/duplicate' : '/api/arkmeds/plans/enable';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.id,
          planTitle: plan.title,
          hospitalId: activeHospitalId,
          mode,
          ...(localPlanId ? { localPlanId } : {}),
          ...(serviceConfigOverride ? { serviceConfig: serviceConfigOverride } : {})
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.message || 'Falha ao ativar plano do Arkmeds.');
        return;
      }

      setPreviewArkPlan(null);

      if (onRefreshData) {
        await onRefreshData();
      }

      if (onSwitchPlan && data.plan) {
        await onSwitchPlan(data.plan.id, data.serviceConfig || serviceConfigOverride);
      }

      if (afterAction === 'auditoria' && onNavigateToAuditoria) {
        onNavigateToAuditoria();
      } else if (onNavigateToConferencia) {
        onNavigateToConferencia();
      }
    } catch (err) {
      alert('Erro ao ativar plano do Arkmeds: ' + err.message);
    } finally {
      setEnablingPlanId(null);
    }
  };

  const handleConfirmActivation = async () => {
    if (!pendingActivation || isConfirmingActivation) return;
    setIsConfirmingActivation(true);
    try {
      const { type, plan, mode, afterAction, config, localPlanId } = pendingActivation;
      if (type === 'local_switch') {
        setPendingActivation(null);
        if (onSwitchPlan) await onSwitchPlan(plan.id, config);
        if (afterAction === 'auditoria' && onNavigateToAuditoria) {
          onNavigateToAuditoria();
        } else if (onNavigateToConferencia) {
          onNavigateToConferencia();
        }
      } else if (type === 'local_clone') {
        setPendingActivation(null);
        await handleCloneLocalPlan(plan, config);
      } else if (type === 'arkmeds') {
        setPendingActivation(null);
        await handleEnableArkmedsPlan(plan, mode || 'sync', afterAction, config, localPlanId || null);
      }
    } finally {
      setIsConfirmingActivation(false);
    }
  };

  // Filtros de Planos Locais
  const [typeFilter, setTypeFilter] = useState('todos'); // 'todos', 'mes_atual', 'anual', 'mensal'
  const [yearFilter, setYearFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState('todos'); // 'todos', 'em_andamento', 'encerrados'
  const [searchPlan, setSearchPlan] = useState('');
  const [searchPlanInput, setSearchPlanInput] = useState('');

  const handleLocalPlanSearchSubmit = (e) => {
    if (e) e.preventDefault();
    setSearchPlan(searchPlanInput);
  };

  // Filtros da Visão de Cronograma / Previsão
  const [selectedCronogramaYear, setSelectedCronogramaYear] = useState(() => String(new Date().getFullYear()));
  const [selectedCronogramaMonth, setSelectedCronogramaMonth] = useState('todos'); // 'todos' ou 0-11
  const [cronogramaStatusFilter, setCronogramaStatusFilter] = useState('todos'); // 'todos', 'vencidos', 'a_vencer', 'em_dia'
  const [cronogramaSearch, setCronogramaSearch] = useState('');

  // Modais de Criação e Edição de Plano
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createMode, setCreateMode] = useState('manual'); // 'manual' ou 'excel'

  // Form de Novo Plano
  const [newTitle, setNewTitle] = useState('');
  const [newTipo, setNewTipo] = useState('anual');
  const [newAno, setNewAno] = useState(() => String(new Date().getFullYear()));
  const [newMes, setNewMes] = useState(() => `Ano Todo / ${new Date().getFullYear()}`);
  const [newDataInicio, setNewDataInicio] = useState(() => `${new Date().getFullYear()}-01-01`);
  const [newDataFim, setNewDataFim] = useState(() => `${new Date().getFullYear()}-12-31`);
  const [newDescricao, setNewDescricao] = useState('');
  const [newGoogleSheetUrl, setNewGoogleSheetUrl] = useState('');
  const [newPlanServiceConfig, setNewPlanServiceConfig] = useState(() => normalizeServiceConfig(serviceConfig));

  // Importação de arquivo Excel
  const [parsedFileResult, setParsedFileResult] = useState(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [parseError, setParseError] = useState('');
  const fileInputRef = useRef(null);

  // Modal de Edição de Metadados de Plano Existente
  const [editingPlan, setEditingPlan] = useState(null);

  // Lista única de anos disponíveis nos planos
  const availableYears = useMemo(() => {
    const set = new Set();
    plans.forEach(p => {
      if (p.ano) set.add(String(p.ano));
      else if (p.mes) {
        const match = p.mes.match(/\d{4}/);
        if (match) set.add(match[0]);
      }
    });
    set.add(String(new Date().getFullYear()));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [plans]);

  // Filtra os planos
  const filteredPlans = useMemo(() => {
    return plans.filter(p => {
      // Tipo ou Planos do Mês Atual
      if (typeFilter === 'mes_atual') {
        const matchesMonthName =
          normalizeSearchText(p.mes).includes(normalizedCurrentMonth) ||
          normalizeSearchText(p.title).includes(normalizedCurrentMonth);
        const matchesStartMonth =
          typeof p.dataInicio === 'string' &&
          Number(p.dataInicio.split('-')[1]) === currentMonthIndex + 1;
        if (!matchesMonthName && !matchesStartMonth) return false;
      } else if (typeFilter !== 'todos') {
        const pTipo = p.tipo || (p.ano ? 'anual' : 'mensal');
        if (pTipo !== typeFilter) return false;
      }
      // Ano
      if (yearFilter !== 'todos') {
        const pAno = p.ano || (p.mes && p.mes.match(/\d{4}/) ? p.mes.match(/\d{4}/)[0] : '');
        if (pAno !== yearFilter) return false;
      }
      // Status de Encerramento
      if (statusFilter === 'em_andamento' && p.status === 'encerrado') return false;
      if (statusFilter === 'encerrados' && p.status !== 'encerrado') return false;
      // Busca
      if (searchPlan.trim()) {
        const q = normalizeSearchText(searchPlan);
        const titleMatch = normalizeSearchText(p.title).includes(q);
        const descMatch = normalizeSearchText(p.descricao).includes(q);
        const fileMatch = normalizeSearchText(p.fileName).includes(q);
        if (!titleMatch && !descMatch && !fileMatch) return false;
      }
      return true;
    });
  }, [plans, typeFilter, yearFilter, statusFilter, searchPlan, normalizedCurrentMonth, currentMonthIndex]);

  // Estatísticas gerais agregadas
  const overallStats = useMemo(() => {
    let totalItems = 0;
    let checkedItems = 0;
    let totalVencidos = 0;
    let totalAVencer = 0;
    let totalEmDia = 0;
    let plansEncerrados = 0;
    let plansEmAndamento = 0;

    plans.forEach(p => {
      if (p.status === 'encerrado') {
        plansEncerrados++;
      } else {
        plansEmAndamento++;
      }
      totalItems += p.total || 0;
      checkedItems += p.checked || 0;
      totalVencidos += p.vencidos || 0;
      totalAVencer += p.aVencer || 0;
      totalEmDia += p.emDia || 0;
    });

    const percent = totalItems > 0 ? Math.round((checkedItems / totalItems) * 100) : 0;
    return { 
      totalPlans: plans.length, 
      plansEncerrados,
      plansEmAndamento,
      totalItems, 
      checkedItems, 
      percent,
      vencidos: totalVencidos,
      aVencer: totalAVencer,
      emDia: totalEmDia
    };
  }, [plans]);

  // Todos os equipamentos consolidados dos planos para a visualização de Cronograma
  const allEquipmentsWithPlan = useMemo(() => {
    const list = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    plans.forEach(plan => {
      const eqs = Array.isArray(plan.equipments) ? plan.equipments : [];
      eqs.forEach(eq => {
        const valDateStr = eq.validadeCalibracao || eq.proximaCalibracao;
        let diffDays = null;
        let calculatedStatus = eq.statusCalibracao || 'Válido';
        let mesVencimento = null;
        let anoVencimento = null;

        if (valDateStr) {
          const d = new Date(valDateStr + 'T00:00:00');
          if (!isNaN(d.getTime())) {
            diffDays = Math.ceil((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
            mesVencimento = d.getMonth();
            anoVencimento = String(d.getFullYear());

            if (diffDays < 0) calculatedStatus = 'Vencido';
            else if (diffDays <= 30) calculatedStatus = 'A Vencer';
            else calculatedStatus = 'Válido';
          }
        }

        list.push({
          ...eq,
          planId: plan.id,
          planTitle: plan.title,
          planAno: plan.ano,
          diffDays,
          calculatedStatus,
          mesVencimento,
          anoVencimento
        });
      });
    });

    return list;
  }, [plans]);

  // Filtra equipamentos do Cronograma
  const filteredCronogramaEquipments = useMemo(() => {
    return allEquipmentsWithPlan.filter(item => {
      // Filtro de ano
      if (selectedCronogramaYear !== 'todos') {
        const matchAno = item.anoVencimento === selectedCronogramaYear || item.planAno === selectedCronogramaYear;
        if (!matchAno) return false;
      }
      // Filtro de mês
      if (selectedCronogramaMonth !== 'todos') {
        if (item.mesVencimento !== parseInt(selectedCronogramaMonth, 10)) return false;
      }
      // Filtro de status
      if (cronogramaStatusFilter === 'vencidos' && item.calculatedStatus !== 'Vencido') return false;
      if (cronogramaStatusFilter === 'a_vencer' && item.calculatedStatus !== 'A Vencer') return false;
      if (cronogramaStatusFilter === 'em_dia' && item.calculatedStatus !== 'Válido') return false;

      // Busca por texto
      if (cronogramaSearch.trim()) {
        const q = cronogramaSearch.toLowerCase();
        const nomeMatch = (item.equipamento || '').toLowerCase().includes(q);
        const tagMatch = (item.tag || '').toLowerCase().includes(q);
        const serieMatch = (item.serie || '').toLowerCase().includes(q);
        const setorMatch = (item.setor || '').toLowerCase().includes(q);
        if (!nomeMatch && !tagMatch && !serieMatch && !setorMatch) return false;
      }

      return true;
    }).sort((a, b) => {
      // Ordena por data de próxima calibração (mais urgentes primeiro)
      const dateA = a.validadeCalibracao || a.proximaCalibracao || '9999-99-99';
      const dateB = b.validadeCalibracao || b.proximaCalibracao || '9999-99-99';
      return dateA.localeCompare(dateB);
    });
  }, [allEquipmentsWithPlan, selectedCronogramaYear, selectedCronogramaMonth, cronogramaStatusFilter, cronogramaSearch]);

  // Contagem mensal do cronograma para o ano selecionado (12 meses)
  const cronogramaMonthlyCounts = useMemo(() => {
    const counts = Array(12).fill(0).map(() => ({ total: 0, vencidos: 0, aVencer: 0, validos: 0 }));
    allEquipmentsWithPlan.forEach(eq => {
      if (selectedCronogramaYear === 'todos' || eq.anoVencimento === selectedCronogramaYear || eq.planAno === selectedCronogramaYear) {
        if (eq.mesVencimento !== null && eq.mesVencimento >= 0 && eq.mesVencimento < 12) {
          counts[eq.mesVencimento].total++;
          if (eq.calculatedStatus === 'Vencido') counts[eq.mesVencimento].vencidos++;
          else if (eq.calculatedStatus === 'A Vencer') counts[eq.mesVencimento].aVencer++;
          else counts[eq.mesVencimento].validos++;
        }
      }
    });
    return counts;
  }, [allEquipmentsWithPlan, selectedCronogramaYear]);

  // Upload de arquivo (CSV, PDF, XLS ou XLSX)
  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsingFile(true);
    setParseError('');
    try {
      const result = await parseEquipmentFile(file);
      setParsedFileResult(result);
      if (!newTitle) {
        setNewTitle(result.fileName.replace(/\.[^/.]+$/, ""));
      }
    } catch (err) {
      setParseError(err.message || 'Erro ao ler arquivo selecionado (CSV, PDF, XLS ou XLSX).');
      setParsedFileResult(null);
    } finally {
      setIsParsingFile(false);
      e.target.value = '';
    }
  };

  // Submissão do novo plano
  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      alert('Informe um título para o plano.');
      return;
    }

    if (createMode === 'excel') {
      if (!parsedFileResult || !parsedFileResult.equipments || parsedFileResult.equipments.length === 0) {
        alert('Selecione uma planilha válida com equipamentos.');
        return;
      }
    }

    onCreatePlan({
      title: newTitle.trim(),
      tipo: newTipo,
      ano: newAno,
      mes: newMes.trim() || `Ano Todo / ${newAno}`,
      dataInicio: newDataInicio,
      dataFim: newDataFim,
      descricao: newDescricao.trim(),
      googleSheetUrl: newGoogleSheetUrl.trim(),
      fileName: createMode === 'excel' && parsedFileResult ? parsedFileResult.fileName : 'Cadastro_Manual.xlsx',
      equipments: createMode === 'excel' && parsedFileResult ? parsedFileResult.equipments : [],
      serviceConfig: newPlanServiceConfig
    });

    setIsCreateModalOpen(false);
    setNewTitle('');
    setNewDescricao('');
    setNewGoogleSheetUrl('');
    setNewPlanServiceConfig(normalizeServiceConfig(serviceConfig));
    setParsedFileResult(null);
    setParseError('');
  };

  // Submissão de edição de metadados do plano
  const handleUpdateSubmit = (e) => {
    e.preventDefault();
    if (!editingPlan) return;
    if (onUpdatePlan) {
      onUpdatePlan({
        planId: editingPlan.id,
        title: editingPlan.title,
        tipo: editingPlan.tipo,
        ano: editingPlan.ano,
        mes: editingPlan.mes,
        dataInicio: editingPlan.dataInicio,
        dataFim: editingPlan.dataFim,
        descricao: editingPlan.descricao,
        serviceConfig: editingPlan.serviceConfig
      });
    }
    setEditingPlan(null);
  };

  return (
    <div className="space-y-4 sm:space-y-6 w-full max-w-full overflow-hidden animate-in fade-in duration-200">
      
      {/* ============================================================
          TOP HERO BANNER: Gestão Integrada de Planos & Cronograma
      ============================================================ */}
      <div className="bg-gradient-to-r from-blue-900/70 via-slate-900 to-indigo-950/80 border border-blue-500/20 rounded-2xl sm:rounded-3xl p-4 sm:p-7 shadow-xl relative overflow-hidden w-full">
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Gestão de Metrologia & Cronograma Anual
              </span>
              <span className="text-xs text-slate-400 font-semibold">• {hospitalName}</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Planos & Cronograma de Calibrações
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Crie planos anuais ou campanhas mensais, cadastre novos equipamentos e acompanhe a <strong>previsão e validade das próximas calibrações</strong> de toda a rede.
            </p>
          </div>

          {/* Botões de Ação Principais */}
          <div className="shrink-0 flex items-center gap-2 flex-wrap">
            <button
              onClick={() => {
                setActiveSubTab('arkmeds');
                loadArkmedsPlans(true);
              }}
              className="py-2.5 sm:py-3 px-4 sm:px-5 bg-gradient-to-r from-cyan-600 via-teal-600 to-emerald-600 hover:from-cyan-500 hover:via-teal-500 hover:to-emerald-500 text-white border border-cyan-300/40 rounded-2xl text-xs sm:text-sm font-extrabold shadow-lg shadow-cyan-900/25 transition active:scale-95 flex items-center gap-1.5"
              title="Escolher um plano ativo do Arkmeds para ativar na planilha e bipar os aparelhos"
            >
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span>Ativar Plano do Arkmeds</span>
            </button>

            {onOpenAddEquipment && (
              <button
                onClick={() => onOpenAddEquipment(activePlanId)}
                className="py-2.5 sm:py-3 px-4 sm:px-5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-2xl text-xs sm:text-sm font-bold shadow-lg shadow-emerald-500/25 transition active:scale-95 flex items-center gap-1.5"
                title="Cadastrar um novo equipamento e adicionar ao plano"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>+ Cadastrar Equipamento</span>
              </button>
            )}

            <button
              onClick={() => {
                setCreateMode('manual');
                setIsCreateModalOpen(true);
              }}
              className="py-2.5 sm:py-3 px-4 sm:px-5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl text-xs sm:text-sm font-bold shadow-lg shadow-blue-500/25 transition active:scale-95 flex items-center gap-1.5"
            >
              <CalendarDays className="w-4 h-4" />
              <span>Novo Plano / Campanha</span>
            </button>
          </div>
        </div>

        {/* Resumo Rápido de Progresso e Validades */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 pt-5 border-t border-slate-800/80">
          <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] text-slate-400 font-medium">Planos Cadastrados</span>
            <p className="text-lg sm:text-xl font-extrabold text-white mt-0.5">{overallStats.totalPlans}</p>
          </div>
          <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] text-slate-400 font-medium">Total de Instrumentos</span>
            <p className="text-lg sm:text-xl font-extrabold text-white mt-0.5">{overallStats.totalItems}</p>
          </div>
          <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] text-emerald-400 font-medium">Calibrações em Dia</span>
            <p className="text-lg sm:text-xl font-extrabold text-emerald-400 mt-0.5">{overallStats.emDia}</p>
          </div>
          <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
            <span className="text-[11px] text-amber-400 font-medium">A Vencer (Próx. 30d)</span>
            <p className="text-lg sm:text-xl font-extrabold text-amber-400 mt-0.5">{overallStats.aVencer}</p>
          </div>
          <div className="bg-slate-900/60 p-3 rounded-2xl border border-slate-800 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-rose-400 font-medium">Vencidos / Atrasados</span>
            <p className="text-lg sm:text-xl font-extrabold text-rose-400 mt-0.5">{overallStats.vencidos}</p>
          </div>
        </div>
      </div>

      {/* ============================================================
          ABAS DE VISUALIZAÇÃO: "Planos Cadastrados" vs "Cronograma & Previsão Anual"
      ============================================================ */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab('planos')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
              activeSubTab === 'planos'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Planos & Campanhas ({plans.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('cronograma')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-2 ${
              activeSubTab === 'cronograma'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Cronograma & Previsão Anual</span>
            {overallStats.aVencer > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                {overallStats.aVencer}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSubTab('arkmeds')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition flex items-center gap-2 ${
              activeSubTab === 'arkmeds'
                ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-md ring-1 ring-cyan-400/50'
                : 'bg-cyan-600/15 hover:bg-cyan-600/25 text-cyan-800 dark:text-cyan-200 border border-cyan-500/40'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            <span>Planos Ativos Arkmeds{arkmedsPlans.length > 0 ? ` (${arkmedsPlans.length})` : ''}</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              activeSubTab === 'arkmeds'
                ? 'bg-white/20 text-white border border-white/30'
                : 'bg-cyan-600 text-white'
            }`}>
              Sync Auto
            </span>
          </button>
        </div>
      </div>

      {/* ============================================================
          SUB-ABA 1: VISUALIZAÇÃO DE PLANOS & CAMPANHAS
      ============================================================ */}
      {activeSubTab === 'planos' && (
        <div className="space-y-4">
          
          {/* Barra de Filtros e Busca */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Filtro por Tipo */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs">
                <button
                  onClick={() => setTypeFilter('todos')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    typeFilter === 'todos' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Todos os Tipos
                </button>
                <button
                  onClick={() => setTypeFilter('mes_atual')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition flex items-center gap-1 ${
                    typeFilter === 'mes_atual' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  <span>Planos do Mês ({currentMonthName})</span>
                </button>
                <button
                  onClick={() => setTypeFilter('anual')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    typeFilter === 'anual' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Planos Anuais
                </button>
                <button
                  onClick={() => setTypeFilter('mensal')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    typeFilter === 'mensal' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Mensais / Campanhas
                </button>
              </div>

              {/* Filtro por Status (Em Andamento vs Encerrados) */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs">
                <button
                  type="button"
                  onClick={() => setStatusFilter('todos')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    statusFilter === 'todos' ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Todos ({plans.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('em_andamento')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    statusFilter === 'em_andamento' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Em Andamento ({overallStats.plansEmAndamento})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('encerrados')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition ${
                    statusFilter === 'encerrados' ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Encerrados ({overallStats.plansEncerrados})
                </button>
              </div>

              {/* Filtro por Ano */}
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500"
              >
                <option value="todos">Todos os Anos</option>
                {availableYears.map(ano => (
                  <option key={ano} value={ano}>Ano {ano}</option>
                ))}
              </select>
            </div>

            {/* Busca rápida com botão Pesquisar */}
            <form onSubmit={handleLocalPlanSearchSubmit} className="flex items-center gap-1.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Pesquisar plano..."
                  value={searchPlanInput}
                  onChange={(e) => {
                    setSearchPlanInput(e.target.value);
                    setSearchPlan(e.target.value);
                  }}
                  className="w-full pl-8 pr-7 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                />
                {searchPlanInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchPlanInput('');
                      setSearchPlan('');
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    title="Limpar pesquisa"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 active:scale-95"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Pesquisar</span>
              </button>
            </form>
          </div>

          {/* Grid de Planos */}
          {planSyncToast && (
            <div className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
              planSyncToast.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
            }`}>
              <span>{planSyncToast.type === 'success' ? '✅ ' : '⚠️ '}{planSyncToast.text}</span>
              <button
                type="button"
                onClick={() => setPlanSyncToast(null)}
                className="opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {filteredPlans.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center flex flex-col items-center justify-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Nenhum plano encontrado</h3>
              <p className="text-xs text-slate-500 max-w-sm">
                Ajuste os filtros ou clique em "Novo Plano / Campanha" acima para criar um plano anual ou subir uma planilha.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {filteredPlans.map(plan => {
                const isActive = plan.id === activePlanId;
                const percent = plan.percent || 0;
                const isAnual = plan.tipo === 'anual';

                return (
                  <div
                    key={plan.id}
                    className={`rounded-3xl p-5 border transition shadow-xs flex flex-col justify-between gap-4 ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 border-blue-500/80 dark:border-blue-500/80 ring-2 ring-blue-500/20'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div>
                      {/* Header do Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                              isAnual 
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/50' 
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}>
                              {isAnual ? `Plano Anual ${plan.ano || ''}` : (plan.mes || 'Campanha')}
                            </span>

                            {plan.status === 'encerrado' ? (
                              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 flex items-center gap-1">
                                <Lock className="w-3 h-3 text-slate-500" />
                                <span>Encerrado</span>
                              </span>
                            ) : isActive ? (
                              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/80 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                Ativo para Conferência
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                                Em espera
                              </span>
                            )}
                          </div>

                          <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white truncate">
                            {plan.title || 'Planejamento de Calibração'}
                          </h3>

                          {plan.status === 'encerrado' && plan.dataEncerramento && (
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold pt-0.5">
                              <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Encerrado em {new Date(plan.dataEncerramento).toLocaleDateString('pt-BR')}{plan.encerradoPor ? ` por ${plan.encerradoPor}` : ''}</span>
                            </p>
                          )}
                          {plan.notasEncerramento && (
                            <p className="text-[11px] italic text-slate-500 dark:text-slate-400 line-clamp-1">
                              "{plan.notasEncerramento}"
                            </p>
                          )}

                          {plan.descricao && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                              {plan.descricao}
                            </p>
                          )}

                          <p className="text-[11px] text-slate-400 truncate flex items-center gap-1 pt-0.5">
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span>Origem: {plan.fileName || 'Cadastro Direto'}</span>
                            {plan.dataInicio && plan.dataFim && (
                              <span className="ml-1 text-slate-500">• Vigência: {plan.dataInicio} a {plan.dataFim}</span>
                            )}
                          </p>
                        </div>

                        {/* Botões de Ações de Topo do Card */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => setEditingPlan({
                              ...plan,
                              serviceConfig: normalizeServiceConfig(plan.serviceConfig, serviceConfig)
                            })}
                            className="p-1.5 text-slate-400 hover:text-blue-500 rounded-xl hover:bg-blue-50 dark:hover:bg-blue-950/30 transition"
                            title="Editar detalhes e modo do plano"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          {(isMaster || plans.length > 1) && (
                            <button
                              onClick={() => onDeletePlan(plan.id, plan.title)}
                              className="p-1.5 text-slate-400 hover:text-red-500 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/30 transition"
                              title="Excluir este plano"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Barra de Progresso e Métricas */}
                      <div className="mt-4 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-700 dark:text-slate-300">Progresso da Conferência</span>
                          <span className="text-blue-600 dark:text-blue-400 font-extrabold">{percent}%</span>
                        </div>

                        <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all duration-500 ${
                              percent === 100 
                                ? 'bg-emerald-500' 
                                : percent > 50 
                                ? 'bg-blue-600' 
                                : 'bg-indigo-500'
                            }`}
                            style={{ width: `${percent}%` }}
                          ></div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                          <span>Total: <strong className="text-slate-700 dark:text-slate-200">{plan.total}</strong> itens</span>
                          <span>Checados: <strong className="text-emerald-600 dark:text-emerald-400">{plan.checked}</strong></span>
                          <span>Pendentes: <strong className="text-amber-600 dark:text-amber-400">{plan.pending}</strong></span>
                        </div>

                        {/* Indicadores de Validade de Calibração */}
                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            Em dia: {plan.emDia || 0}
                          </span>
                          <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                            A Vencer (30d): {plan.aVencer || 0}
                          </span>
                          <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                            Vencidos: {plan.vencidos || 0}
                          </span>
                        </div>

                        {/* Modo do Plano (alteração direta com 1 clique: Bipe Conjunto/Separado & Com/Sem Carrinho) */}
                        {(() => {
                          const planCfg = normalizeServiceConfig(plan.serviceConfig, isActive ? serviceConfig : DEFAULT_SERVICE_CONFIG);
                          const isLocked = plan.status === 'encerrado';
                          return (
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Modo do Plano:
                              </span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => {
                                    const nextMode = planCfg.executionMode === 'all_at_once' ? 'separated' : 'all_at_once';
                                    onUpdatePlan && onUpdatePlan({
                                      planId: plan.id,
                                      serviceConfig: applyExecutionMode(planCfg, nextMode)
                                    });
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition flex items-center gap-1 disabled:opacity-60 ${
                                    planCfg.executionMode === 'all_at_once'
                                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
                                      : 'bg-blue-500/15 border-blue-500/40 text-blue-700 dark:text-blue-300 hover:bg-blue-500/25'
                                  }`}
                                  title="Clique para alternar entre Bipe Conjunto (tudo de uma vez) e Bipe Separado"
                                >
                                  <span>{planCfg.executionMode === 'all_at_once' ? '⚡ Bipe Conjunto' : '🎯 Bipe Separado'}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => {
                                    onUpdatePlan && onUpdatePlan({
                                      planId: plan.id,
                                      serviceConfig: {
                                        ...planCfg,
                                        enableCarrinhoDevolucao: !planCfg.enableCarrinhoDevolucao
                                      }
                                    });
                                  }}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition flex items-center gap-1 disabled:opacity-60 ${
                                    planCfg.enableCarrinhoDevolucao
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                                      : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                                  }`}
                                  title="Clique para ativar ou desativar o Carrinho de Devolução neste plano"
                                >
                                  <span>{planCfg.enableCarrinhoDevolucao ? '🚚 Com Carrinho' : '🚫 Sem Carrinho'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Botões do Rodapé do Card */}
                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {plan.status === 'encerrado' ? (
                          <>
                            <span className="py-2 px-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs">
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                              <span>Planejamento Encerrado</span>
                            </span>
                            {onOpenClosePlanModal && (
                              <button
                                type="button"
                                onClick={() => onOpenClosePlanModal(plan, 'reopen')}
                                className="py-2 px-3.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/80 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
                                title="Reabrir este planejamento com código de segurança"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reabrir Plano</span>
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {isActive ? (
                              <>
                                <span className="py-1.5 px-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs">
                                  <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                                  <span>Plano Ativo</span>
                                </span>
                                <button
                                  onClick={onNavigateToScanner}
                                  className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95"
                                >
                                  <span>Bipar neste Plano</span>
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => openActivationModal({ type: 'local_switch', plan, afterAction: 'conferencia' })}
                                className="py-2 px-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md shadow-blue-500/20 active:scale-95"
                                title="Escolher modo (carrinho e bipe conjunto/separado) e ativar este plano"
                              >
                                <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                                <span>⚡ Ativar Plano</span>
                              </button>
                            )}

                            {/* Botão Encerrar Plano com Confirmação e Código Aleatório */}
                            {onOpenClosePlanModal && (
                              <button
                                type="button"
                                onClick={() => onOpenClosePlanModal(plan, 'close')}
                                className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs active:scale-95 ${
                                  percent === 100
                                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-500/20 ring-2 ring-emerald-400/40'
                                    : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80'
                                }`}
                                title="Encerrar este planejamento com código de segurança"
                              >
                                {percent === 100 ? (
                                  <>
                                    <Trophy className="w-3.5 h-3.5 text-amber-300" />
                                    <span>Encerrar Plano (100%)</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5 text-rose-500" />
                                    <span>Encerrar Plano</span>
                                  </>
                                )}
                              </button>
                            )}

                            {onOpenAddEquipment && (
                              <button
                                onClick={() => onOpenAddEquipment(plan.id)}
                                className="py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1"
                                title="Cadastrar equipamento diretamente neste plano"
                              >
                                <Plus className="w-3.5 h-3.5 text-emerald-500" />
                                <span>+ Equipamento</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openActivationModal({ type: 'local_clone', plan })}
                              disabled={cloningLocalPlanId === plan.id}
                              className="py-2 px-3 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/80 rounded-xl text-xs font-bold transition flex items-center gap-1 disabled:opacity-50"
                              title="Clonar este plano ativo em uma nova planilha limpa escolhendo o modo"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>{cloningLocalPlanId === plan.id ? 'Clonando...' : 'Clonar Planilha'}</span>
                            </button>

                            {plan.arkmedsPlanId && (
                              <button
                                type="button"
                                onClick={() => handleSyncLocalPlanWithArkmeds(plan)}
                                disabled={syncingArkPlanId === plan.id}
                                className="py-2 px-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white border border-cyan-400/40 rounded-xl text-xs font-extrabold transition flex items-center gap-1 shadow-xs disabled:opacity-50"
                                title="Espelhar 100% com a lista ao vivo do Arkmeds (entra novos e remove excluídos, mantendo bipes)"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 text-white ${syncingArkPlanId === plan.id ? 'animate-spin' : ''}`} />
                                <span>{syncingArkPlanId === plan.id ? 'Sincronizando...' : 'Atualizar Arkmeds'}</span>
                              </button>
                            )}

                            {onNavigateToLiveCompare && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onSwitchPlan) onSwitchPlan(plan.id);
                                  onNavigateToLiveCompare();
                                }}
                                className="py-2 px-3 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white border border-teal-400/40 rounded-xl text-xs font-extrabold transition flex items-center gap-1 shadow-xs"
                                title="Comparar ao vivo quais O.S. já foram fechadas no Arkmeds para este plano"
                              >
                                <Radio className="w-3.5 h-3.5 text-white" />
                                <span>Comparar Arkmeds</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      <span className="text-[10px] text-slate-400 font-mono">
                        ID: {plan.id.substring(0, 8)}
                      </span>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

        </div>
      )}

      {/* ============================================================
          SUB-ABA 3: PLANOS MENSAIS SINCRONIZADOS DO ARKMEDS (SOMENTE LEITURA)
      ============================================================ */}
      {activeSubTab === 'arkmeds' && (
        <div className="space-y-5">
          
          {/* HEADER DO ARKMEDS COM STATUS */}
          <div className="bg-gradient-to-r from-purple-900/90 via-indigo-900/90 to-slate-900 rounded-3xl p-5 sm:p-7 text-white shadow-xl border border-purple-500/20 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-500/30 text-purple-200 border border-purple-400/30 flex items-center gap-1.5">
                    <Database className="w-3 h-3 text-cyan-300" />
                    Arkmeds Gestão Clínica
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Modo Leitura Seguro (Read-Only)
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                  Planos Mensais Sincronizados do Arkmeds
                </h3>
                <p className="text-xs sm:text-sm text-purple-200/90 mt-1 max-w-2xl">
                  Selecione o plano desejado e clique em <strong>Ativar Plano</strong> para copiar todos os aparelhos para a planilha, bipar em campo e manter a lista sincronizada com o Arkmeds.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={() => loadArkmedsPlans(true)}
                  disabled={isLoadingArkmedsPlans}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-white/10 hover:bg-white/20 text-white transition flex items-center gap-2 border border-white/20 active:scale-95 disabled:opacity-50"
                  title="Atualizar lista de planos do Arkmeds"
                >
                  <RefreshCw className={`w-4 h-4 text-purple-300 ${isLoadingArkmedsPlans ? 'animate-spin' : ''}`} />
                  <span>{isLoadingArkmedsPlans ? 'Carregando...' : 'Atualizar'}</span>
                </button>
              </div>
            </div>

            {/* INFORMAÇÃO DA UNIDADE / EQUIPE ATIVA */}
            <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-xs border border-white/20 text-xs">
              <Building2 className="w-4 h-4 text-cyan-300" />
              <span>Sua equipe está alocada em: <strong className="text-white underline">{hospitalName || 'Hospital Geral Dr. Luiz Buaiz'}</strong></span>
            </div>

            {/* BARRA DE PESQUISA COM BOTÃO E FILTROS POR MÊS / HOSPITAL */}
            <div className="mt-5 pt-4 border-t border-purple-500/20 space-y-3">
              {/* Linha 1: Barra de Pesquisa ampla + Botão Pesquisar + Filtro Rápido Planos do Mês */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <form onSubmit={handleArkmedsSearchSubmit} className="flex items-center gap-2 flex-1 max-w-2xl">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-purple-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={arkmedsSearchInput}
                      onChange={(e) => {
                        setArkmedsSearchInput(e.target.value);
                        setArkmedsSearch(e.target.value);
                      }}
                      placeholder={`Pesquisar plano (ex: ${currentMonthName}, HGLB, Semestral, #31)...`}
                      className="w-full pl-10 pr-8 py-2.5 text-xs sm:text-sm rounded-xl bg-purple-950/70 border border-purple-400/30 text-white placeholder-purple-300/70 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400"
                    />
                    {arkmedsSearchInput && (
                      <button
                        type="button"
                        onClick={handleClearArkmedsSearch}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-purple-300 hover:text-white hover:bg-white/10 transition"
                        title="Limpar pesquisa"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/20 transition flex items-center gap-1.5 shrink-0 active:scale-95"
                  >
                    <Search className="w-4 h-4" />
                    <span>Pesquisar</span>
                  </button>
                </form>

                {/* Alternador rápido: Planos do Mês vs Todos os Meses */}
                <div className="flex items-center gap-1.5 bg-black/25 p-1 rounded-xl border border-white/15 self-start lg:self-auto">
                  <button
                    type="button"
                    onClick={() => setArkmedsMonthFilter(prev => (prev === 'current_month' ? 'todos' : 'current_month'))}
                    className={`px-3 py-2 rounded-lg text-xs font-black transition flex items-center gap-1.5 ${
                      arkmedsMonthFilter === 'current_month'
                        ? 'bg-emerald-500 text-white shadow-md ring-2 ring-emerald-300'
                        : 'text-emerald-200 hover:bg-white/10'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>Planos do Mês ({currentMonthName})</span>
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-black/25 text-white">
                      {totalCurrentMonthArkmedsCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setArkmedsMonthFilter('todos')}
                    className={`px-3 py-2 rounded-lg text-xs font-bold transition ${
                      arkmedsMonthFilter === 'todos'
                        ? 'bg-white/20 text-white shadow-xs'
                        : 'text-purple-200 hover:bg-white/10'
                    }`}
                  >
                    Todos os Planos
                  </button>
                </div>
              </div>

              {/* Linha 2: Filtro por Unidade Hospitalar (quebra de linha limpa sem cortar texto) */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'todos', label: 'Todos os Planos Ativos', count: arkmedsUnitCounts.todos, color: 'bg-primary', ring: 'ring-primary' },
                  { id: 'HGLB', label: 'HGLB - Dr. Luiz Buaiz', count: arkmedsUnitCounts.HGLB, color: 'bg-blue-600', ring: 'ring-blue-400' },
                  { id: 'HA', label: 'HA - Aquidaban', count: arkmedsUnitCounts.HA, color: 'bg-emerald-600', ring: 'ring-emerald-400' },
                  { id: 'HM', label: 'HM - Maternidade (Sumaré)', count: arkmedsUnitCounts.HM, color: 'bg-rose-600', ring: 'ring-rose-400' },
                  { id: 'HG', label: 'HG - Guarapari', count: arkmedsUnitCounts.HG, color: 'bg-amber-600', ring: 'ring-amber-400' },
                  { id: 'outros', label: 'Especialidades / Geral', count: arkmedsUnitCounts.outros, color: 'bg-purple-600', ring: 'ring-purple-400' }
                ].map(tab => {
                  const isSelected = arkmedsUnitFilter === tab.id;
                  const isTeamHospital = activeHospitalUnitTag === tab.id;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setArkmedsUnitFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                        isSelected
                          ? `${tab.color} text-white shadow-lg ring-2 ${tab.ring}`
                          : 'bg-white/10 text-purple-200 hover:bg-white/20'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${isSelected ? 'bg-white/30 text-white' : 'bg-black/20 text-purple-200'}`}>
                        {tab.count}
                      </span>
                      {isTeamHospital && (
                        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" title="Hospital da sua equipe" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ESTADO DE ERRO OU CARREGAMENTO */}
          {isLoadingArkmedsPlans && arkmedsPlans.length === 0 && (
            <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
              <RefreshCw className="w-8 h-8 text-purple-600 animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                Consultando planos mensais cadastrados no Arkmeds...
              </p>
            </div>
          )}

          {arkmedsLoadError && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300 font-medium">
                {arkmedsLoadError}
              </p>
            </div>
          )}

          {/* LISTA DEDICADA: PLANOS DO MÊS (SOMENTE OS PLANOS DO MÊS ATUAL) */}
          {arkmedsPlans.length > 0 && (!arkmedsSearch.trim() || currentMonthArkmedsPlans.length > 0) && (
            <div ref={arkmedsResultsRef} className="rounded-3xl border-2 border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20 overflow-hidden shadow-sm">
              <div className="px-4 sm:px-6 py-3.5 bg-emerald-600/10 dark:bg-emerald-900/30 border-b border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <CalendarDays className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                        Planos do Mês
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase bg-emerald-600 text-white">
                        {currentMonthName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/80 dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        {currentMonthArkmedsPlans.length} {currentMonthArkmedsPlans.length === 1 ? 'plano' : 'planos'}
                      </span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
                      Lista exclusiva com somente os planos referentes ao mês atual ({currentMonthName}).
                    </p>
                  </div>
                </div>

                {arkmedsMonthFilter === 'current_month' && (
                  <button
                    type="button"
                    onClick={() => setArkmedsMonthFilter('todos')}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition self-start sm:self-auto"
                  >
                    Ver todos os planos ({sortedFilteredArkmedsPlans.length})
                  </button>
                )}
              </div>

              {currentMonthArkmedsPlans.length > 0 ? (
                <div className="divide-y divide-emerald-500/15 bg-white/80 dark:bg-slate-900/70">
                  {currentMonthArkmedsPlans.map(plan => {
                    const localPlan = plans.find(p => p.arkmedsPlanId === String(plan.id) || p.id === `plan_arkmeds_${plan.id}`);
                    const isCurrentlyActive = localPlan && localPlan.id === activePlanId;
                    const isEnabling = enablingPlanId === plan.id;
                    const isSameHospital = plan.unitTag === activeHospitalUnitTag;
                    const unitColorBadge = ARKMEDS_UNIT_BADGE_MAP[plan.unitTag] || 'bg-slate-100 text-slate-800 border-slate-300';

                    return (
                      <div
                        key={`month-list-${plan.id}`}
                        className={`px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition ${
                          isCurrentlyActive ? 'bg-purple-50/70 dark:bg-purple-950/30' : 'hover:bg-emerald-50/40 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-black inline-flex items-center gap-1 ${unitColorBadge}`}>
                              <Building2 className="w-3 h-3 shrink-0" />
                              <span>{plan.unitName}</span>
                            </span>
                            {isSameHospital && (
                              <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[10px] font-black">
                                Sua Unidade
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-slate-400">
                              ID #{plan.id}
                            </span>
                          </div>

                          <h5 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                            {plan.title}
                          </h5>

                          <div className="flex items-center gap-2 flex-wrap text-[11px]">
                            {isCurrentlyActive ? (
                              <span className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Planilha Ativa ({localPlan.equipments?.length || 0} aparelhos)
                              </span>
                            ) : localPlan ? (
                              <span className="font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                                <Layers className="w-3.5 h-3.5" />
                                Disponível na Planilha ({localPlan.equipments?.length || 0} aparelhos)
                              </span>
                            ) : (
                              <span className="font-bold text-cyan-600 dark:text-cyan-300 flex items-center gap-1">
                                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                                Pronto para ativar e sincronizar na planilha
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePreviewArkmedsPlan(plan)}
                            className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition flex items-center gap-1.5 active:scale-95"
                          >
                            <Eye className="w-3.5 h-3.5 text-cyan-500" />
                            <span>Ver Aparelhos</span>
                          </button>

                          {localPlan ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isCurrentlyActive) {
                                    if (onNavigateToConferencia) onNavigateToConferencia();
                                  } else {
                                    openActivationModal({
                                      type: 'arkmeds',
                                      plan,
                                      mode: 'sync',
                                      localPlanId: localPlan.id,
                                      afterAction: 'conferencia'
                                    });
                                  }
                                }}
                                className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1.5 shadow-sm active:scale-95"
                              >
                                <Zap className="w-3.5 h-3.5" />
                                <span>{isCurrentlyActive ? 'Bipar Agora' : 'Ativar Plano'}</span>
                              </button>

                              {onNavigateToAuditoria && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onSwitchPlan) onSwitchPlan(localPlan.id);
                                    onNavigateToAuditoria();
                                  }}
                                  className="px-3 py-2 rounded-xl text-xs font-bold bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:text-blue-300 border border-blue-500/30 transition flex items-center gap-1 active:scale-95"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                  <span>Planilha</span>
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openActivationModal({ type: 'arkmeds', plan, mode: 'sync', afterAction: 'conferencia' })}
                              disabled={isEnabling}
                              className="px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 text-white border border-cyan-400/40 transition flex items-center gap-1.5 shadow-md active:scale-95"
                            >
                              {isEnabling ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />}
                              <span>{isEnabling ? 'Ativando Plano...' : 'Ativar Plano'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-5 text-center text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-900/60">
                  Nenhum plano encontrado para <strong>{currentMonthName}</strong> neste filtro de unidade.
                  {arkmedsUnitFilter !== 'todos' && (
                    <button
                      type="button"
                      onClick={() => setArkmedsUnitFilter('todos')}
                      className="ml-2 text-emerald-600 dark:text-emerald-400 font-bold underline"
                    >
                      Mostrar todas as unidades
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* GRID DE CARDS DOS PLANOS ARKMEDS COM DIFERENCIAÇÃO VISUAL POR HOSPITAL */}
          {arkmedsPlans.length > 0 && arkmedsMonthFilter !== 'current_month' && (
            <div ref={!currentMonthArkmedsPlans.length || arkmedsSearch.trim() ? arkmedsResultsRef : undefined} className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap px-1">
                <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-purple-500" />
                  <span>
                    {arkmedsSearch.trim()
                      ? `Resultados da pesquisa (${sortedFilteredArkmedsPlans.length})`
                      : `Todos os Planos Ativos (${sortedFilteredArkmedsPlans.length})`}
                  </span>
                </h4>
                {arkmedsSearch.trim() && (
                  <button
                    type="button"
                    onClick={handleClearArkmedsSearch}
                    className="text-xs font-bold text-purple-600 dark:text-purple-300 hover:underline flex items-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Limpar pesquisa</span>
                  </button>
                )}
              </div>

              {sortedFilteredArkmedsPlans.length === 0 ? (
                <div className="p-8 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <Search className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Nenhum plano encontrado para "{arkmedsSearch}"
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      handleClearArkmedsSearch();
                      setArkmedsUnitFilter('todos');
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-500 transition"
                  >
                    Mostrar todos os planos
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {sortedFilteredArkmedsPlans.map(plan => {
                    const localPlan = plans.find(p => p.arkmedsPlanId === String(plan.id) || p.id === `plan_arkmeds_${plan.id}`);
                    const isCurrentlyActive = localPlan && localPlan.id === activePlanId;
                    const isEnabling = enablingPlanId === plan.id;
                    const isSameHospital = plan.unitTag === activeHospitalUnitTag;

                    const unitColorBadge = ARKMEDS_UNIT_BADGE_MAP[plan.unitTag] || 'bg-slate-100 text-slate-800 border-slate-300';

                  return (
                    <div
                      key={plan.id}
                      className={`p-4 sm:p-5 rounded-3xl border transition flex flex-col justify-between gap-4 ${
                        isCurrentlyActive
                          ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-500 shadow-md ring-1 ring-purple-500'
                          : localPlan
                          ? 'bg-blue-50/50 dark:bg-slate-800/60 border-blue-200 dark:border-slate-700'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs'
                      }`}
                    >
                      <div>
                        {/* BANNER DISTINTIVO DA UNIDADE HOSPITALAR */}
                        <div className={`px-3 py-1.5 rounded-xl border flex items-center justify-between text-xs font-black mb-3 ${unitColorBadge}`}>
                          <span className="flex items-center gap-1.5 truncate">
                            <Building2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{plan.unitName}</span>
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white/40 dark:bg-black/30 text-[10px] uppercase font-black shrink-0">
                            {plan.period}
                          </span>
                        </div>

                        {/* AVISO SE FOR PLANO DE OUTRO HOSPITAL */}
                        {!isSameHospital && arkmedsUnitFilter === 'todos' && (
                          <div className="mb-2 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Plano de outra unidade hospitalar</span>
                          </div>
                        )}

                        {/* TÍTULO DO PLANO */}
                        <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white line-clamp-2">
                          {plan.title}
                        </h4>

                        {/* STATUS DO PLANO NO SISTEMA */}
                        <div className="mt-3 flex items-center gap-2 flex-wrap">
                          {isCurrentlyActive ? (
                            <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              Planilha Ativa ({localPlan.equipments?.length || 0} aparelhos)
                            </span>
                          ) : localPlan ? (
                            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                              <Layers className="w-3.5 h-3.5 text-blue-500" />
                              Sincronizado na Planilha ({localPlan.equipments?.length || 0} aparelhos)
                            </span>
                          ) : (
                            <span className="text-[11px] font-black text-cyan-600 dark:text-cyan-300 flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                              Novo no Arkmeds • Pronto para ativar
                            </span>
                          )}
                        </div>
                      </div>

                      {/* BOTÕES DE AÇÃO: VER APARELHOS, ATIVAR PLANO E VER PLANILHA */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono text-slate-400">
                            ID Arkmeds: #{plan.id}
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePreviewArkmedsPlan(plan)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition flex items-center gap-1 active:scale-95"
                            title="Ver todos os aparelhos dentro deste plano do Arkmeds antes de ativar"
                          >
                            <Eye className="w-3.5 h-3.5 text-cyan-500" />
                            <span>Ver Aparelhos</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {localPlan ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isCurrentlyActive) {
                                    if (onNavigateToConferencia) onNavigateToConferencia();
                                  } else {
                                    openActivationModal({
                                      type: 'arkmeds',
                                      plan,
                                      mode: 'sync',
                                      localPlanId: localPlan.id,
                                      afterAction: 'conferencia'
                                    });
                                  }
                                }}
                                className="flex-1 px-3 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                              >
                                <Zap className="w-3.5 h-3.5" />
                                <span>{isCurrentlyActive ? 'Bipar Agora' : 'Ativar Plano'}</span>
                              </button>

                              {onNavigateToAuditoria && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onSwitchPlan) onSwitchPlan(localPlan.id);
                                    onNavigateToAuditoria();
                                  }}
                                  className="px-2.5 py-2 rounded-xl text-xs font-bold bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 dark:text-blue-300 border border-blue-500/30 transition flex items-center gap-1 active:scale-95"
                                  title="Visualizar como Planilha pronta"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                  <span>Planilha</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleSyncLocalPlanWithArkmeds(localPlan)}
                                disabled={syncingArkPlanId === localPlan.id}
                                className="px-2.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white border border-cyan-400/40 transition flex items-center gap-1 active:scale-95 disabled:opacity-50"
                                title="Atualizar lista de aparelhos deste plano para ficar 100% igual ao Arkmeds"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${syncingArkPlanId === localPlan.id ? 'animate-spin' : ''}`} />
                                <span>{syncingArkPlanId === localPlan.id ? 'Sincronizando...' : 'Sincronizar Arkmeds'}</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openActivationModal({ type: 'arkmeds', plan, mode: 'sync', afterAction: 'conferencia' })}
                              disabled={isEnabling}
                              className="w-full px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 disabled:opacity-50 text-white border border-cyan-400/40 transition flex items-center justify-center gap-1.5 shadow-md active:scale-95"
                              title="Ativa este plano do Arkmeds copiando para a planilha e mantendo sincronizado para bipagem"
                            >
                              {isEnabling ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                              )}
                              <span>{isEnabling ? 'Ativando Plano...' : 'Ativar Plano'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* ============================================================
          SUB-ABA 2: CRONOGRAMA & PREVISÃO DAS PRÓXIMAS CALIBRAÇÕES
      ============================================================ */}
      {activeSubTab === 'cronograma' && (
        <div className="space-y-5">
          
          {/* Seletor de Ano & Resumo de Vencimentos */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-indigo-500" />
                  <span>Cronograma Anual de Vencimentos & Calibrações</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Previsão mensal de vencimentos de certificados e re-calibração periódica
                </p>
              </div>

              {/* Seletor do Ano de Referência */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Ano:</span>
                <select
                  value={selectedCronogramaYear}
                  onChange={(e) => setSelectedCronogramaYear(e.target.value)}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="todos">Todos os Anos</option>
                  {availableYears.map(ano => (
                    <option key={ano} value={ano}>{ano}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Grid dos 12 Meses (Timeline Anual) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2">
              {MONTH_NAMES.map((mesNome, idx) => {
                const dataMes = cronogramaMonthlyCounts[idx];
                const isCurrentMonth = new Date().getMonth() === idx && (selectedCronogramaYear === 'todos' || selectedCronogramaYear === String(new Date().getFullYear()));
                const isSelected = selectedCronogramaMonth === String(idx);

                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedCronogramaMonth(isSelected ? 'todos' : String(idx))}
                    className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20'
                        : isCurrentMonth
                        ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 hover:border-blue-400'
                        : 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-800 dark:text-slate-200'}`}>
                        {mesNome}
                      </span>
                      {isCurrentMonth && (
                        <span className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded-full ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-blue-600 text-white'
                        }`}>
                          Atual
                        </span>
                      )}
                    </div>

                    <div className="mt-1">
                      <span className={`text-xl font-extrabold font-mono block ${
                        isSelected ? 'text-white' : dataMes.total > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-400'
                      }`}>
                        {dataMes.total}
                      </span>
                      <span className={`text-[10px] block ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                        {dataMes.total === 1 ? 'calibração' : 'calibrações'}
                      </span>
                    </div>

                    {dataMes.total > 0 && (
                      <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-[9px]">
                        {dataMes.vencidos > 0 && (
                          <span className={`font-bold ${isSelected ? 'text-white' : 'text-rose-500'}`}>
                            🔴 {dataMes.vencidos}
                          </span>
                        )}
                        {dataMes.aVencer > 0 && (
                          <span className={`font-bold ${isSelected ? 'text-white' : 'text-amber-500'}`}>
                            🟡 {dataMes.aVencer}
                          </span>
                        )}
                        {dataMes.validos > 0 && (
                          <span className={`font-bold ${isSelected ? 'text-white' : 'text-emerald-500'}`}>
                            🟢 {dataMes.validos}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filtros da Tabela de Previsão */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setCronogramaStatusFilter('todos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  cronogramaStatusFilter === 'todos'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Todos ({allEquipmentsWithPlan.length})
              </button>
              <button
                onClick={() => setCronogramaStatusFilter('a_vencer')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                  cronogramaStatusFilter === 'a_vencer'
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50'
                }`}
              >
                <span>🟡 A Vencer nos Próximos 30d</span>
                <span className="font-mono">({overallStats.aVencer})</span>
              </button>
              <button
                onClick={() => setCronogramaStatusFilter('vencidos')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                  cronogramaStatusFilter === 'vencidos'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50'
                }`}
              >
                <span>🔴 Vencidos</span>
                <span className="font-mono">({overallStats.vencidos})</span>
              </button>
              <button
                onClick={() => setCronogramaStatusFilter('em_dia')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                  cronogramaStatusFilter === 'em_dia'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50'
                }`}
              >
                <span>🟢 Em Dia</span>
                <span className="font-mono">({overallStats.emDia})</span>
              </button>
            </div>

            {/* Busca textual */}
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar por aparelho, tag, série..."
                value={cronogramaSearch}
                onChange={(e) => setCronogramaSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Tabela de Previsão de Calibrações */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            {filteredCronogramaEquipments.length === 0 ? (
              <div className="p-12 text-center text-slate-400 space-y-2">
                <AlertCircle className="w-8 h-8 mx-auto text-slate-400" />
                <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                  Nenhum equipamento encontrado para os filtros selecionados
                </p>
                <p className="text-xs text-slate-500">
                  Tente limpar os filtros de mês ou status.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Equipamento</th>
                      <th className="py-3 px-4">Tag / Patrimônio</th>
                      <th className="py-3 px-4">Nº de Série</th>
                      <th className="py-3 px-4">Setor</th>
                      <th className="py-3 px-4">Plano de Origem</th>
                      <th className="py-3 px-4">Data Calibração</th>
                      <th className="py-3 px-4">Periodicidade</th>
                      <th className="py-3 px-4">Previsão Próxima</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCronogramaEquipments.map((item, idx) => {
                      const isVencido = item.calculatedStatus === 'Vencido';
                      const isAVencer = item.calculatedStatus === 'A Vencer';

                      return (
                        <tr 
                          key={item.id || idx}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition ${
                            isVencido 
                              ? 'bg-rose-50/20 dark:bg-rose-950/10' 
                              : isAVencer 
                              ? 'bg-amber-50/20 dark:bg-amber-950/10' 
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <span className="font-extrabold text-slate-900 dark:text-white block">
                              {item.equipamento}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {item.fabricante} {item.modelo}
                            </span>
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                            {item.tag || item.codigoBarras || '-'}
                          </td>

                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                            {item.serie || '-'}
                          </td>

                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold">
                              {item.setor || 'Geral'}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-slate-500 text-[11px] truncate max-w-[140px]">
                            {item.planTitle}
                          </td>

                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-400">
                            {item.dataCalibracao || '-'}
                          </td>

                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                            {item.periodicidadeMeses ? `${item.periodicidadeMeses} meses` : '12 meses'}
                          </td>

                          <td className="py-3 px-4 font-mono font-extrabold">
                            <span className={isVencido ? 'text-rose-600 dark:text-rose-400' : isAVencer ? 'text-amber-600 dark:text-amber-400' : 'text-slate-800 dark:text-slate-200'}>
                              {item.validadeCalibracao || item.proximaCalibracao || '-'}
                            </span>
                          </td>

                          <td className="py-3 px-4">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                              isVencido
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                : isAVencer
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${isVencido ? 'bg-rose-500' : isAVencer ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}></span>
                              {item.calculatedStatus}
                              {item.diffDays !== null && (
                                <span className="opacity-80 font-normal">
                                  {item.diffDays < 0 ? `(${Math.abs(item.diffDays)}d atrás)` : `(em ${item.diffDays}d)`}
                                </span>
                              )}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right">
                            {onEditEquipment && (
                              <button
                                onClick={() => onEditEquipment(item)}
                                className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition"
                                title="Editar calibração e identificação"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}

      {/* ============================================================
          MODAL: NOVO PLANO DE CALIBRAÇÃO (MANUAL OU EXCEL)
      ============================================================ */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Criar Novo Plano / Campanha</h3>
                  <p className="text-xs text-slate-500">Defina cronogramas anuais ou campanhas de calibração</p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Alternador de Modo: Manual (Sem Planilha) vs Subir Planilha */}
            <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl shrink-0">
              <button
                type="button"
                onClick={() => setCreateMode('manual')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  createMode === 'manual'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Plano do Zero (Manual)</span>
              </button>

              <button
                type="button"
                onClick={() => setCreateMode('excel')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  createMode === 'excel'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importar Planilha Excel</span>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleCreateSubmit} className="space-y-4 overflow-y-auto flex-1 pr-1">
              
              {/* Título do Plano */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Plano / Campanha *
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Plano Anual 2026, Ventiladores & Monitores UTI..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              {/* Tipo e Ano de Referência */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tipo do Plano *
                  </label>
                  <select
                    value={newTipo}
                    onChange={(e) => {
                      const t = e.target.value;
                      setNewTipo(t);
                      if (t === 'anual') {
                        setNewMes(`Ano Todo / ${newAno}`);
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="anual">Plano Anual (12 Meses)</option>
                    <option value="mensal">Campanha Mensal</option>
                    <option value="semestral">Plano Semestral</option>
                    <option value="campanha">Campanha Específica</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Ano de Referência *
                  </label>
                  <input
                    type="number"
                    value={newAno}
                    onChange={(e) => {
                      const a = e.target.value;
                      setNewAno(a);
                      setNewDataInicio(`${a}-01-01`);
                      setNewDataFim(`${a}-12-31`);
                      if (newTipo === 'anual') setNewMes(`Ano Todo / ${a}`);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>
              </div>

              {/* Vigência: Início e Fim */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Data de Início
                  </label>
                  <input
                    type="date"
                    value={newDataInicio}
                    onChange={(e) => setNewDataInicio(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Data de Término
                  </label>
                  <input
                    type="date"
                    value={newDataFim}
                    onChange={(e) => setNewDataFim(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Descrição / Metas */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Descrição / Objetivo do Plano
                </label>
                <textarea
                  value={newDescricao}
                  onChange={(e) => setNewDescricao(e.target.value)}
                  placeholder="Ex: Calibração de rotina de todos os equipamentos hospitalares (ventiladores, monitores, bombas, micropipetas)..."
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              {/* Se o modo for Excel, exibe o drop zone do arquivo */}
              {createMode === 'excel' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Arquivo da Planilha Excel (.xlsx, .xls ou .csv) *
                  </label>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    accept=".xlsx, .xls, .csv, .pdf, application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel, text/csv"
                    className="hidden"
                  />

                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-2xl p-5 text-center cursor-pointer transition bg-slate-50 dark:bg-slate-800/40"
                  >
                    {isParsingFile ? (
                      <div className="flex flex-col items-center justify-center space-y-1">
                        <Clock className="w-6 h-6 text-blue-500 animate-spin" />
                        <span className="text-xs text-slate-500">Lendo e analisando arquivo...</span>
                      </div>
                    ) : parsedFileResult ? (
                      <div className="flex flex-col items-center justify-center space-y-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-7 h-7" />
                        <span className="text-xs font-bold">{parsedFileResult.fileName}</span>
                        <span className="text-[11px] text-slate-500">
                          {parsedFileResult.total} equipamentos detectados!
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center space-y-1">
                        <Upload className="w-6 h-6 text-slate-400 mb-1" />
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Clique para escolher o arquivo
                        </span>
                        <span className="text-[11px] text-slate-400">CSV, PDF, XLSX ou XLS</span>
                      </div>
                    )}
                  </div>

                  {parseError && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{parseError}</span>
                    </p>
                  )}
                </div>
              )}

              {/* Configuração do Modo do Plano na criação */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80">
                <PlanModeSelector
                  compact
                  value={newPlanServiceConfig}
                  onChange={setNewPlanServiceConfig}
                />
              </div>

              {/* Botões do Rodapé */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="py-2.5 px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createMode === 'excel' && (!parsedFileResult || isParsingFile)}
                  className="py-2.5 px-5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-md shadow-blue-500/20 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Criar Plano</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ============================================================
          MODAL: EDITAR METADADOS DO PLANO EXISTENTE
      ============================================================ */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Pencil className="w-5 h-5 text-blue-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Editar Dados do Plano</h3>
              </div>
              <button
                onClick={() => setEditingPlan(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateSubmit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Título do Plano:
                </label>
                <input
                  type="text"
                  value={editingPlan.title || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Tipo:
                  </label>
                  <select
                    value={editingPlan.tipo || 'anual'}
                    onChange={(e) => setEditingPlan({ ...editingPlan, tipo: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value="anual">Plano Anual</option>
                    <option value="mensal">Campanha Mensal</option>
                    <option value="semestral">Plano Semestral</option>
                    <option value="campanha">Específica</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Ano:
                  </label>
                  <input
                    type="number"
                    value={editingPlan.ano || ''}
                    onChange={(e) => setEditingPlan({ ...editingPlan, ano: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Data Início:
                  </label>
                  <input
                    type="date"
                    value={editingPlan.dataInicio || ''}
                    onChange={(e) => setEditingPlan({ ...editingPlan, dataInicio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Data Fim:
                  </label>
                  <input
                    type="date"
                    value={editingPlan.dataFim || ''}
                    onChange={(e) => setEditingPlan({ ...editingPlan, dataFim: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Descrição / Objetivo:
                </label>
                <textarea
                  value={editingPlan.descricao || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, descricao: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80">
                <PlanModeSelector
                  compact
                  value={editingPlan.serviceConfig}
                  onChange={(cfg) => setEditingPlan({ ...editingPlan, serviceConfig: cfg })}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="py-2 px-3.5 rounded-xl font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="py-2 px-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-xs"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* ============================================================
          MODAL PREVIEW DOS APARELHOS DO PLANO ARKMEDS ANTES DE DUPLICAR
      ============================================================ */}
      {previewArkPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setPreviewArkPlan(null)}
        >
          <div
            className="w-full max-w-3xl bg-surface-container border border-outline-variant rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-primary-container text-on-primary-container">
                    Plano Ativo no Arkmeds
                  </span>
                  <span className="text-[11px] font-mono text-on-surface-variant">
                    ID #{previewArkPlan.id}
                  </span>
                </div>
                <h3 className="font-headline text-base sm:text-lg font-black text-on-surface truncate">
                  {previewArkPlan.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewArkPlan(null)}
                className="p-2 rounded-xl text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Busca interna na lista */}
            <div className="p-3 sm:p-4 border-b border-outline-variant bg-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  placeholder="Filtrar aparelhos do plano por nome, tag, série ou setor..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-surface-container-low border border-outline-variant text-on-surface placeholder-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>
              <span className="text-xs font-bold text-on-surface-variant shrink-0 tabular-nums">
                {previewArkEquipments.length} aparelhos encontrados
              </span>
            </div>

            {/* Lista de Aparelhos */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 bg-surface-container-lowest">
              {isLoadingPreview ? (
                <div className="py-12 text-center space-y-2">
                  <RefreshCw className="w-7 h-7 text-primary animate-spin mx-auto" />
                  <p className="text-xs sm:text-sm font-bold text-on-surface">
                    Buscando aparelhos programados neste plano do Arkmeds...
                  </p>
                </div>
              ) : previewError ? (
                <div className="p-4 rounded-2xl bg-error-container text-on-error-container text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{previewError}</span>
                </div>
              ) : previewArkEquipments.length === 0 ? (
                <div className="py-10 text-center text-xs text-on-surface-variant">
                  Nenhum aparelho encontrado dentro deste plano.
                </div>
              ) : (
                previewArkEquipments
                  .filter((eq) => {
                    const q = previewSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (eq.equipamento || '').toLowerCase().includes(q) ||
                      (eq.tag || '').toLowerCase().includes(q) ||
                      (eq.serie || '').toLowerCase().includes(q) ||
                      (eq.setor || '').toLowerCase().includes(q)
                    );
                  })
                  .map((eq, i) => (
                    <div
                      key={eq.id || i}
                      className="p-3 rounded-2xl bg-surface-container border border-outline-variant flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-on-surface truncate">
                            {eq.equipamento}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${detectEquipmentCategory(eq).badgeClass}`}>
                            {detectEquipmentCategory(eq).shortLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-on-surface-variant font-mono flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-bold">
                            🏷️ {eq.tag || 'Sem Tag'}
                          </span>
                          {eq.serie && <span>NS: <strong className="text-on-surface">{eq.serie}</strong></span>}
                          <span>•</span>
                          <span className="font-sans font-semibold text-on-surface">{eq.setor}</span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-surface-container-high text-on-surface-variant shrink-0">
                        {eq.validadeCalibracao || 'Ativo'}
                      </span>
                    </div>
                  ))
              )}
            </div>

            {/* Footer com botões diretos */}
            <div className="p-4 border-t border-outline-variant bg-surface-container flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPreviewArkPlan(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-surface-container-high text-on-surface hover:opacity-80 transition"
              >
                Fechar
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                {onNavigateToAuditoria && (
                  <button
                    type="button"
                    disabled={isLoadingPreview || previewArkEquipments.length === 0 || enablingPlanId === previewArkPlan.id}
                    onClick={() => openActivationModal({ type: 'arkmeds', plan: previewArkPlan, mode: 'sync', afterAction: 'auditoria' })}
                    className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-bold bg-surface-container-high border border-primary/40 text-on-surface hover:bg-primary-container transition flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-primary" />
                    <span>Ativar e Ver Planilha</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isLoadingPreview || previewArkEquipments.length === 0 || enablingPlanId === previewArkPlan.id}
                  onClick={() => openActivationModal({ type: 'arkmeds', plan: previewArkPlan, mode: 'sync', afterAction: 'conferencia' })}
                  className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white border border-cyan-400/40 shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {enablingPlanId === previewArkPlan.id ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                  )}
                  <span>
                    {enablingPlanId === previewArkPlan.id
                      ? 'Ativando Plano...'
                      : `Ativar Plano (${previewArkEquipments.length})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL: CONFIGURAR MODO DO PLANO NA HORA DA ATIVAÇÃO
      ============================================================ */}
      {pendingActivation && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => !isConfirmingActivation && setPendingActivation(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-white/15 border border-white/25">
                    Configurar na Ativação
                  </span>
                </div>
                <h3 className="text-base font-extrabold truncate">
                  {pendingActivation.plan?.title || 'Ativar Plano'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingActivation(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Escolha como este plano vai funcionar ao ativar: se os bipes serão <strong>em conjunto ou separados</strong> e se terá <strong>carrinho de devolução</strong>.
              </p>

              <PlanModeSelector
                value={pendingActivation.config}
                onChange={(nextCfg) => setPendingActivation(prev => ({ ...prev, config: nextCfg }))}
              />
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isConfirmingActivation}
                onClick={() => setPendingActivation(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isConfirmingActivation}
                onClick={handleConfirmActivation}
                className="px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md shadow-emerald-600/25 flex items-center gap-1.5 disabled:opacity-50 active:scale-95 transition"
              >
                {isConfirmingActivation ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                )}
                <span>
                  {pendingActivation.type === 'arkmeds'
                    ? 'Ativar Plano e Sincronizar'
                    : pendingActivation.type === 'local_clone'
                    ? 'Clonar e Ativar Plano'
                    : 'Confirmar e Ativar Plano'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
