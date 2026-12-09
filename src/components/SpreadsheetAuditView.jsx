import React, { useState, useMemo, useEffect } from 'react';
import { 
  ShieldCheck, 
  Search, 
  Filter, 
  Download, 
  Printer, 
  Layers, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Building2, 
  User, 
  Calendar, 
  ArrowRight,
  FileSpreadsheet,
  CheckCheck,
  RefreshCw,
  Sparkles,
  Maximize2,
  Settings,
  Users,
  Target,
  Wrench,
  Zap,
  MapPin,
  Clock3,
  Palette,
  GitMerge,
  Radio,
  ExternalLink,
  FileText,
  Database,
  Check
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { getSectorColor, getEffectiveSector, getSectorBadgeStyles } from '../utils/sectorColors';
import { exportStyledEquipmentsExcel, exportStyledPontoExcel } from '../utils/excelExporter';
import { detectEquipmentCategory, getCategoryBreakdown } from '../utils/equipmentCategory';
import { syncLocalPlanWithArkmeds } from '../utils/arkmedsPlanSync';

export default function SpreadsheetAuditView({
  equipments = [],
  hospitalName = '',
  hospitalId = '',
  hospitalUnitTag = '',
  planTitle = '',
  activePlan = null,
  arkmedsPlans = [],
  onRefresh,
  isRefreshing = false,
  serviceConfig = null,
  onOpenServiceConfig = null,
  sectorColors = {},
  onOpenSectorColors = null,
  onOpenMergeModal = null,
  onToggleCheck = null,
  initialViewMode = 'equipments'
}) {
  const [viewMode, setViewMode] = useState(initialViewMode || 'equipments'); // 'equipments' | 'ponto' | 'arkmeds_live'
  const [searchQuery, setSearchQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [technicianFilter, setTechnicianFilter] = useState('ALL');

  // Estado da Comparação ao Vivo com O.S. do Arkmeds
  const [compareArkPlanId, setCompareArkPlanId] = useState(() => activePlan?.arkmedsPlanId || '');
  const [liveCompareData, setLiveCompareData] = useState(null);
  const [isLoadingLiveCompare, setIsLoadingLiveCompare] = useState(false);
  const [liveCompareError, setLiveCompareError] = useState('');
  const [liveAutoRefresh, setLiveAutoRefresh] = useState(true);
  const [liveFilter, setLiveFilter] = useState('ALL'); // 'ALL' | 'synced_done' | 'bipado_falta_os' | 'os_fechada_falta_bipar' | 'os_aberta_pendente' | 'externas' | 'pendente_ambos'
  const [liveServiceFilter, setLiveServiceFilter] = useState('ALL'); // 'ALL' | 'calibracao' | 'preventiva' | 'seguranca'
  const [compareMode, setCompareMode] = useState('padrao'); // 'padrao' | 'total'
  const [liveSearch, setLiveSearch] = useState('');
  const [isSyncingNewItems, setIsSyncingNewItems] = useState(false);
  const [liveSyncNotice, setLiveSyncNotice] = useState(null);

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);

  useEffect(() => {
    setCompareArkPlanId(activePlan?.arkmedsPlanId || '');
  }, [activePlan?.id, activePlan?.arkmedsPlanId, hospitalId]);

  const activeHospitalUnitTag = useMemo(() => {
    if (hospitalUnitTag === 'NONE') return '';
    if (hospitalUnitTag) return hospitalUnitTag;
    const n = String(hospitalName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
    if (!n) return '';
    if (n.includes('LUIZ BUAIZ') || n.includes('HGLB') || /\bHL\b/.test(n) || n.includes('GERAL')) return 'HGLB';
    if (n.includes('AQUIDABAN') || n.includes('AQUIDABA') || /\bHA\b/.test(n)) return 'HA';
    if (n.includes('MATERNIDADE') || n.includes('SUMARE') || /\bHM\b/.test(n)) return 'HM';
    if (n.includes('GUARAPARI') || /\bHG\b/.test(n)) return 'HG';
    return '';
  }, [hospitalName, hospitalUnitTag]);

  const hospitalArkmedsPlans = useMemo(() => {
    if (!Array.isArray(arkmedsPlans) || arkmedsPlans.length === 0) return [];
    if (!activeHospitalUnitTag) return arkmedsPlans;
    const matched = arkmedsPlans.filter(p => p.unitTag === activeHospitalUnitTag || p.unitTag === 'GERAL');
    return matched.length > 0 ? matched : arkmedsPlans;
  }, [arkmedsPlans, activeHospitalUnitTag]);

  const fetchLiveComparison = async (force = true) => {
    setIsLoadingLiveCompare(true);
    setLiveCompareError('');
    try {
      const res = await fetch('/api/arkmeds/plans/compare-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId,
          hospitalName,
          planId: activePlan?.id || '',
          arkmedsPlanId: compareArkPlanId || activePlan?.arkmedsPlanId || '',
          equipments: activePlan?.id ? undefined : equipments,
          forceRefresh: force,
          compareMode
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLiveCompareData(data);
      } else {
        setLiveCompareError(data.message || 'Erro ao comparar com o Arkmeds.');
      }
    } catch (err) {
      setLiveCompareError('Falha de conexão com o Arkmeds: ' + err.message);
    } finally {
      setIsLoadingLiveCompare(false);
    }
  };

  useEffect(() => {
    if (viewMode === 'arkmeds_live') {
      fetchLiveComparison(true);
      if (liveAutoRefresh) {
        const timer = setInterval(() => {
          fetchLiveComparison(true);
        }, 20000);
        return () => clearInterval(timer);
      }
    }
  }, [viewMode, compareArkPlanId, compareMode, hospitalId, activePlan?.id, liveAutoRefresh, equipments.length]);

  const handleSyncNewFromArkmedsPlan = async () => {
    const targetArkId = compareArkPlanId || activePlan?.arkmedsPlanId;
    if (!targetArkId || isSyncingNewItems) return;
    setIsSyncingNewItems(true);
    setLiveSyncNotice(null);
    setLiveCompareError('');
    try {
      const data = await syncLocalPlanWithArkmeds({
        hospitalId,
        localPlanId: activePlan?.id,
        arkmedsPlanId: targetArkId,
        removeMissing: true
      });
      setLiveSyncNotice({
        type: 'success',
        text: data.message || `Espelho sincronizado (+${data.addedCount || 0}, -${data.removedCount || 0}).`
      });
      if (onRefresh) await onRefresh();
      await fetchLiveComparison(true);
    } catch (err) {
      setLiveCompareError('Erro ao sincronizar plano com Arkmeds: ' + err.message);
    } finally {
      setIsSyncingNewItems(false);
    }
  };

  const isExternaWithClosedCal = (it) => Boolean(
    it?.isExterna && (it?.arkModalities?.calibracao?.arkStatus === 'fechada' || it?.effComparisonStatus === 'externa_fechada')
  );

  // Índice ao vivo dos equipamentos da planilha atual para refletir bipagens instantaneamente na comparação
  const localEquipmentsById = useMemo(() => {
    const map = new Map();
    equipments.forEach(eq => {
      if (eq?.id) map.set(eq.id, eq);
    });
    return map;
  }, [equipments]);

  // Lista e resumo dinâmicos da comparação ao vivo conforme o Tipo de O.S. selecionado + estado ao vivo da planilha
  const liveEffectiveItems = useMemo(() => {
    const rawItems = liveCompareData?.items || [];
    const mapped = rawItems.map(it => {
      const liveEq = localEquipmentsById.get(it.equipmentId);
      const liveLocalChecks = liveEq ? {
        calibracao: Boolean(liveEq.check_calibracao || liveEq.checado),
        preventiva: Boolean(liveEq.check_preventiva),
        seguranca: Boolean(liveEq.check_seguranca),
        externa: Boolean(liveEq.check_externa)
      } : (it.localChecks || {});
      const liveIsExterna = liveEq ? Boolean(liveEq.check_externa) : Boolean(it.isExterna);
      const liveIsBipado = liveEq
        ? Boolean(liveEq.checado || liveEq.check_calibracao || liveEq.check_preventiva || liveEq.check_seguranca || liveEq.check_externa)
        : Boolean(it.isBipado);

      const liveArkModalities = liveEq && it.arkModalities ? {
        calibracao: { ...it.arkModalities.calibracao, localChecked: liveLocalChecks.calibracao },
        preventiva: { ...it.arkModalities.preventiva, localChecked: liveLocalChecks.preventiva },
        seguranca: { ...it.arkModalities.seguranca, localChecked: liveLocalChecks.seguranca }
      } : it.arkModalities;

      if (liveServiceFilter === 'ALL') {
        let effComparisonStatus = 'pendente_ambos';
        if (liveIsExterna) {
          if (it.hasArkExternalState) effComparisonStatus = 'externa_confirmada';
          else if (it.osStatus === 'fechada') effComparisonStatus = 'externa_fechada';
          else effComparisonStatus = 'externa_sem_estado';
        } else if (it.hasArkExternalState) {
          effComparisonStatus = 'externa_no_arkmeds';
        } else if (liveIsBipado && it.osStatus === 'fechada') {
          effComparisonStatus = 'synced_done';
        } else if (liveIsBipado && it.osStatus !== 'fechada') {
          effComparisonStatus = 'bipado_falta_os';
        } else if (!liveIsBipado && it.osStatus === 'fechada') {
          effComparisonStatus = 'os_fechada_falta_bipar';
        } else if (!liveIsBipado && it.osStatus === 'aberta') {
          effComparisonStatus = 'os_aberta_pendente';
        }

        return {
          ...it,
          isBipado: liveIsBipado,
          isExterna: liveIsExterna,
          localChecks: liveLocalChecks,
          arkModalities: liveArkModalities,
          effBipado: liveIsBipado,
          effOsStatus: it.osStatus,
          effComparisonStatus,
          effOs: it.latestOs || it.openOs || it.closedOs
        };
      }

      const modData = liveArkModalities?.[liveServiceFilter] || {};
      const effBipado = Boolean(modData.localChecked);
      const effOsStatus = modData.arkStatus || 'sem_os';
      let effComparisonStatus = 'pendente_ambos';
      if (liveIsExterna) {
        if (effOsStatus === 'externa') effComparisonStatus = 'externa_confirmada';
        else if (effOsStatus === 'fechada') effComparisonStatus = 'externa_fechada';
        else effComparisonStatus = 'externa_sem_estado';
      } else if (effOsStatus === 'externa') {
        effComparisonStatus = 'externa_no_arkmeds';
      } else if (effBipado && effOsStatus === 'fechada') effComparisonStatus = 'synced_done';
      else if (effBipado && effOsStatus !== 'fechada') effComparisonStatus = 'bipado_falta_os';
      else if (!effBipado && effOsStatus === 'fechada') effComparisonStatus = 'os_fechada_falta_bipar';
      else if (!effBipado && effOsStatus === 'aberta') effComparisonStatus = 'os_aberta_pendente';
      return {
        ...it,
        isBipado: liveIsBipado,
        isExterna: liveIsExterna,
        localChecks: liveLocalChecks,
        arkModalities: liveArkModalities,
        effBipado,
        effOsStatus,
        effComparisonStatus,
        effOs: modData.os || null
      };
    });

    if (liveServiceFilter === 'ALL') return mapped;
    return mapped.filter(it => {
      const modData = it.arkModalities?.[liveServiceFilter];
      return Boolean(modData?.os || modData?.localChecked || modData?.arkStatus !== 'sem_os');
    });
  }, [liveCompareData, liveServiceFilter, localEquipmentsById]);

  const liveEffectiveSummary = useMemo(() => {
    const base = liveCompareData?.summary;
    if (!base) return null;
    return {
      ...base,
      total: liveEffectiveItems.length,
      bipados: liveEffectiveItems.filter(i => i.effBipado).length,
      osFechadas: liveEffectiveItems.filter(i => i.effOsStatus === 'fechada').length,
      osAbertas: liveEffectiveItems.filter(i => i.effOsStatus === 'aberta').length,
      externas: liveEffectiveItems.filter(i => i.isExterna || i.hasArkExternalState || i.effOsStatus === 'externa').length,
      externasFechadas: liveEffectiveItems.filter(isExternaWithClosedCal).length,
      syncedDone: liveEffectiveItems.filter(i => i.effComparisonStatus === 'synced_done').length,
      bipadoFaltaOs: liveEffectiveItems.filter(i => i.effComparisonStatus === 'bipado_falta_os').length,
      osFechadaFaltaBipar: liveEffectiveItems.filter(i => i.effComparisonStatus === 'os_fechada_falta_bipar').length,
      osAbertaPendente: liveEffectiveItems.filter(i => i.effComparisonStatus === 'os_aberta_pendente').length,
      pendenteAmbos: liveEffectiveItems.filter(i => i.effComparisonStatus === 'pendente_ambos').length
    };
  }, [liveCompareData, liveEffectiveItems]);

  // Setores disponíveis (tanto cadastrados quanto de retirada)
  const sectors = useMemo(() => {
    const list = new Set();
    equipments.forEach(e => {
      if (e.setor_retirada && e.setor_retirada.trim()) list.add(e.setor_retirada.trim());
      if (e.setor && e.setor.trim()) list.add(e.setor.trim());
    });
    return Array.from(list).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [equipments]);

  // Técnicos disponíveis a partir das checagens
  const technicians = useMemo(() => {
    const list = new Set();
    equipments.forEach(e => {
      if (e.usuario_calibracao) list.add(e.usuario_calibracao);
      if (e.usuario_preventiva) list.add(e.usuario_preventiva);
      if (e.usuario_seguranca) list.add(e.usuario_seguranca);
      if (e.conferidoPor) list.add(e.conferidoPor);
    });
    return Array.from(list).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [equipments]);

  // Cálculos de Estatísticas Globais
  const stats = useMemo(() => {
    const total = equipments.length;
    let calOk = 0;
    let prevOk = 0;
    let segOk = 0;
    let externaOk = 0;
    let complete100 = 0;
    let withSectorDiff = 0;

    equipments.forEach(e => {
      if (e.check_calibracao) calOk++;
      if (e.check_preventiva) prevOk++;
      if (e.check_seguranca) segOk++;
      if (e.check_externa) externaOk++;

      const isComplete = Boolean(
        e.check_externa ||
        (
          (!serviceConfig || !serviceConfig.enableCalibracao || e.check_calibracao) &&
          (!serviceConfig || !serviceConfig.enablePreventiva || e.check_preventiva) &&
          (!serviceConfig || !serviceConfig.enableSeguranca || e.check_seguranca)
        )
      );

      if (isComplete) {
        complete100++;
      }

      if (e.setor_retirada && e.setor && e.setor_retirada.trim().toLowerCase() !== e.setor.trim().toLowerCase()) {
        withSectorDiff++;
      }
    });

    return {
      total,
      calOk,
      calPct: total > 0 ? Math.round((calOk / total) * 100) : 0,
      prevOk,
      prevPct: total > 0 ? Math.round((prevOk / total) * 100) : 0,
      segOk,
      segPct: total > 0 ? Math.round((segOk / total) * 100) : 0,
      externaOk,
      externaPct: total > 0 ? Math.round((externaOk / total) * 100) : 0,
      complete100,
      complete100Pct: total > 0 ? Math.round((complete100 / total) * 100) : 0,
      pendingTotal: total - complete100,
      withSectorDiff
    };
  }, [equipments, serviceConfig]);

  // ---------------- ENTRADAS DO ESPELHO DE PONTO & TRABALHOS ---------------- //
  const pontoEntries = useMemo(() => {
    const list = [];

    equipments.forEach(eq => {
      // 1. Calibração
      if (eq.check_calibracao) {
        list.push({
          id: `${eq.id}-cal`,
          equipmentName: eq.equipamento || eq.nome || 'Equipamento Médico',
          tag: eq.tag || 'N/A',
          serie: eq.serie || 'N/A',
          modality: 'calibracao',
          modalityLabel: 'Calibração',
          user: eq.usuario_calibracao || eq.conferidoPor || 'Técnico',
          date: eq.data_calibracao || eq.dataCheck || null,
          setorOriginal: eq.setor || 'Geral',
          setorRetirada: eq.setor_retirada || eq.setor || 'Geral',
          obs: eq.observacao || ''
        });
      }

      // 2. Preventiva
      if (eq.check_preventiva) {
        list.push({
          id: `${eq.id}-prev`,
          equipmentName: eq.equipamento || eq.nome || 'Equipamento Médico',
          tag: eq.tag || 'N/A',
          serie: eq.serie || 'N/A',
          modality: 'preventiva',
          modalityLabel: 'Preventiva',
          user: eq.usuario_preventiva || eq.conferidoPor || 'Técnico',
          date: eq.data_preventiva || eq.dataCheck || null,
          setorOriginal: eq.setor || 'Geral',
          setorRetirada: eq.setor_retirada || eq.setor || 'Geral',
          obs: eq.observacao || ''
        });
      }

      // 3. Segurança Elétrica
      if (eq.check_seguranca) {
        list.push({
          id: `${eq.id}-seg`,
          equipmentName: eq.equipamento || eq.nome || 'Equipamento Médico',
          tag: eq.tag || 'N/A',
          serie: eq.serie || 'N/A',
          modality: 'seguranca',
          modalityLabel: 'Segurança Elétrica',
          user: eq.usuario_seguranca || eq.conferidoPor || 'Técnico',
          date: eq.data_seguranca || eq.dataCheck || null,
          setorOriginal: eq.setor || 'Geral',
          setorRetirada: eq.setor_retirada || eq.setor || 'Geral',
          obs: eq.observacao || ''
        });
      }
    });

    // Ordena do mais recente para o mais antigo
    return list.sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    });
  }, [equipments]);

  // Estatísticas agrupadas por técnico (Resumo do Espelho de Ponto)
  const technicianPontoStats = useMemo(() => {
    const statsMap = {};

    pontoEntries.forEach(entry => {
      const user = entry.user || 'Técnico';
      if (!statsMap[user]) {
        statsMap[user] = {
          name: user,
          total: 0,
          calibracao: 0,
          preventiva: 0,
          seguranca: 0,
          sectors: new Set(),
          firstAction: entry.date,
          lastAction: entry.date
        };
      }

      statsMap[user].total += 1;
      if (entry.modality === 'calibracao') statsMap[user].calibracao += 1;
      if (entry.modality === 'preventiva') statsMap[user].preventiva += 1;
      if (entry.modality === 'seguranca') statsMap[user].seguranca += 1;
      if (entry.setorRetirada) statsMap[user].sectors.add(entry.setorRetirada);

      // Atualiza primeira e última data
      if (entry.date) {
        const time = new Date(entry.date).getTime();
        if (!statsMap[user].firstAction || time < new Date(statsMap[user].firstAction).getTime()) {
          statsMap[user].firstAction = entry.date;
        }
        if (!statsMap[user].lastAction || time > new Date(statsMap[user].lastAction).getTime()) {
          statsMap[user].lastAction = entry.date;
        }
      }
    });

    return Object.values(statsMap).sort((a, b) => b.total - a.total);
  }, [pontoEntries]);

  // Filtragem da Lista de Equipamentos
  const filteredEquipments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return equipments.filter(item => {
      if (query) {
        const tag = String(item.tag || '').toLowerCase();
        const serie = String(item.serie || '').toLowerCase();
        const nome = String(item.nome || item.equipamento || '').toLowerCase();
        const setor = String(item.setor || '').toLowerCase();
        const setorRet = String(item.setor_retirada || '').toLowerCase();
        const obs = String(item.observacao || '').toLowerCase();
        const uCal = String(item.usuario_calibracao || '').toLowerCase();
        const uPrev = String(item.usuario_preventiva || '').toLowerCase();
        const uSeg = String(item.usuario_seguranca || '').toLowerCase();

        const match = tag.includes(query) ||
          serie.includes(query) ||
          nome.includes(query) ||
          setor.includes(query) ||
          setorRet.includes(query) ||
          obs.includes(query) ||
          uCal.includes(query) ||
          uPrev.includes(query) ||
          uSeg.includes(query);

        if (!match) return false;
      }

      if (sectorFilter !== 'ALL') {
        const s1 = String(item.setor || '').trim().toLowerCase();
        const s2 = String(item.setor_retirada || '').trim().toLowerCase();
        const target = sectorFilter.trim().toLowerCase();
        if (s1 !== target && s2 !== target) return false;
      }

      if (categoryFilter !== 'ALL') {
        if (detectEquipmentCategory(item).id !== categoryFilter) return false;
      }

      if (technicianFilter !== 'ALL') {
        const t1 = item.usuario_calibracao;
        const t2 = item.usuario_preventiva;
        const t3 = item.usuario_seguranca;
        const t4 = item.conferidoPor;
        if (t1 !== technicianFilter && t2 !== technicianFilter && t3 !== technicianFilter && t4 !== technicianFilter) {
          return false;
        }
      }

      const isCompleteItem = (
        (!serviceConfig || !serviceConfig.enableCalibracao || item.check_calibracao) &&
        (!serviceConfig || !serviceConfig.enablePreventiva || item.check_preventiva) &&
        (!serviceConfig || !serviceConfig.enableSeguranca || item.check_seguranca)
      );

      if (statusFilter === '100_COMPLETE') return isCompleteItem;
      if (statusFilter === 'ANY_PENDING') return !isCompleteItem;
      if (statusFilter === 'PENDING_CAL') return !item.check_calibracao;
      if (statusFilter === 'PENDING_PREV') return !item.check_preventiva;
      if (statusFilter === 'PENDING_SEG') return !item.check_seguranca;
      if (statusFilter === 'EXTERNA') return Boolean(item.check_externa);
      if (statusFilter === 'SECTOR_DIFF') {
        return item.setor_retirada && item.setor && 
          item.setor_retirada.trim().toLowerCase() !== item.setor.trim().toLowerCase();
      }

      return true;
    });
  }, [equipments, searchQuery, sectorFilter, categoryFilter, statusFilter, technicianFilter, serviceConfig]);

  const categoryBreakdown = useMemo(() => getCategoryBreakdown(equipments), [equipments]);

  // Filtragem da Lista de Ponto
  const filteredPontoEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return pontoEntries.filter(entry => {
      if (technicianFilter !== 'ALL' && entry.user !== technicianFilter) return false;
      if (sectorFilter !== 'ALL' && entry.setorRetirada !== sectorFilter && entry.setorOriginal !== sectorFilter) return false;
      if (query) {
        const name = entry.equipmentName.toLowerCase();
        const tag = entry.tag.toLowerCase();
        const serie = entry.serie.toLowerCase();
        const user = entry.user.toLowerCase();
        const mod = entry.modalityLabel.toLowerCase();
        const sec = entry.setorRetirada.toLowerCase();
        return name.includes(query) || tag.includes(query) || serie.includes(query) || user.includes(query) || mod.includes(query) || sec.includes(query);
      }
      return true;
    });
  }, [pontoEntries, searchQuery, technicianFilter, sectorFilter]);

  // Exportação 1: Espelho da Planilha Completa de Equipamentos com Cores
  const handleExportAuditExcel = () => {
    if (equipments.length === 0) return;
    const cleanHosp = (hospitalName || 'Auditoria').replace(/[^a-zA-Z0-9]/g, '_');
    const dateStr = new Date().toISOString().split('T')[0];
    const fileName = `Espelho_Planilha_${cleanHosp}_${dateStr}.xlsx`;

    exportStyledEquipmentsExcel(equipments, {
      hospitalName,
      planTitle: planTitle || 'Espelho da Planilha',
      fileName,
      sectorColors
    });
  };

  // Exportação 2: Espelho de Ponto & Trabalhos dos Técnicos com Cores e Resumo
  const handleExportPontoExcel = () => {
    if (pontoEntries.length === 0) return;
    const cleanHosp = (hospitalName || 'Auditoria').replace(/[^a-zA-Z0-9]/g, '_');
    const dateStr = new Date().toISOString().split('T')[0];
    const fileName = `Espelho_de_Ponto_Tecnicos_${cleanHosp}_${dateStr}.xlsx`;

    exportStyledPontoExcel(filteredPontoEntries, {
      hospitalName,
      fileName,
      sectorColors
    });
  };

  const formatDate = (isoString) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return '';
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
      
      {/* Banner de Segurança & Modo Somente Leitura */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 text-white p-4 sm:p-5 rounded-3xl shadow-lg border border-emerald-500/30 flex flex-col xl:flex-row xl:items-center justify-between gap-4 overflow-hidden">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0 shadow-inner">
            <ShieldCheck className="w-6 h-6 text-emerald-300 stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-extrabold text-base sm:text-xl tracking-tight leading-snug">
                Comparar Arkmeds & Espelho da Planilha
              </h2>
              <span className="bg-emerald-400/20 text-emerald-200 text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-emerald-300/30 whitespace-nowrap shrink-0">
                100% Protegido
              </span>
            </div>
            <p className="text-xs sm:text-sm text-emerald-100/80 mt-1">
              Comparação ao vivo com O.S. do Arkmeds (Calibração, Preventiva e Seg. Elétrica), espelho da planilha e ponto dos técnicos.
            </p>
          </div>
        </div>

        {/* Botões de Exportação e Atualização */}
        <div className="flex items-center gap-2 flex-wrap xl:justify-end min-w-0 max-w-full">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="py-2 px-3 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition border border-white/15 whitespace-nowrap shrink-0"
              title="Atualizar dados em tempo real"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
          )}

          {onOpenMergeModal && (
            <button
              onClick={onOpenMergeModal}
              className="py-2 px-3.5 bg-indigo-500/25 hover:bg-indigo-500/40 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition border border-indigo-400/40 shadow-sm whitespace-nowrap shrink-0"
              title="Mesclar e unir calibrações de outra planilha ou PDF ao plano atual sem apagar nem duplicar equipamentos"
            >
              <GitMerge className="w-3.5 h-3.5 text-indigo-300" />
              <span>Mesclar Calibrações (XLS/PDF)</span>
            </button>
          )}

          {viewMode === 'ponto' ? (
            <button
              onClick={handleExportPontoExcel}
              className="py-2 px-3.5 bg-white text-slate-900 hover:bg-blue-50 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-md active:scale-95 whitespace-nowrap shrink-0"
              title="Exportar espelho de ponto dos técnicos para Excel"
            >
              <Download className="w-4 h-4 text-blue-600" />
              <span>Baixar Espelho de Ponto (Excel)</span>
            </button>
          ) : (
            <button
              onClick={handleExportAuditExcel}
              className="py-2 px-3.5 bg-white text-slate-900 hover:bg-emerald-50 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-md active:scale-95 whitespace-nowrap shrink-0"
              title="Exportar espelho completo da planilha para Excel"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Baixar Espelho Excel</span>
            </button>
          )}

          <button
            onClick={() => window.print()}
            className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition border border-white/15 hidden sm:flex items-center justify-center shrink-0"
            title="Imprimir relatório"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-Aba Seletora: Espelho de Equipamentos vs Comparação Ao Vivo O.S. vs Espelho de Ponto */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 bg-surface-container-low p-1.5 rounded-2xl border border-outline-variant">
        <button
          type="button"
          onClick={() => setViewMode('equipments')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
            viewMode === 'equipments'
              ? 'bg-surface-container text-on-surface shadow-sm ring-1 ring-primary/40'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Layers className="w-4 h-4 text-primary shrink-0" />
          <span>📋 Espelho da Planilha ({equipments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('arkmeds_live')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
            viewMode === 'arkmeds_live'
              ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-md ring-1 ring-cyan-400/50'
              : 'bg-cyan-600/15 hover:bg-cyan-600/25 text-cyan-800 dark:text-cyan-200 border border-cyan-500/40'
          }`}
        >
          <Radio className={`w-4 h-4 shrink-0 ${viewMode === 'arkmeds_live' ? 'animate-pulse text-white' : 'text-cyan-600 dark:text-cyan-400'}`} />
          <span>📡 Comparar Arkmeds</span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode('ponto')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
            viewMode === 'ponto'
              ? 'bg-surface-container text-on-surface shadow-sm ring-1 ring-primary/40'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Clock3 className="w-4 h-4 text-primary shrink-0" />
          <span>⏱️ Espelho de Ponto ({pontoEntries.length})</span>
        </button>
      </div>

      {viewMode !== 'arkmeds_live' && (
      <>
      {/* Cards de Métricas e Desempenho Global */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {/* Total Equipamentos */}
        <div className="bg-surface-container p-3.5 sm:p-4 rounded-2xl border border-outline-variant shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-wider">
            Total Equipamentos
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-on-surface font-mono tabular-nums">
              {stats.total}
            </span>
            <span className="text-xs text-on-surface-variant font-medium">100% da base</span>
          </div>
        </div>

        {/* 🎯 Calibração */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-blue-200/80 dark:border-blue-900/50 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1">
              <span>🎯 Calibração</span>
            </span>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400 font-mono">
              {stats.calPct}%
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-blue-700 dark:text-blue-300 font-mono">
              {stats.calOk}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ {stats.total}</span>
          </div>
          <div className="mt-2 w-full bg-blue-100 dark:bg-blue-950/60 rounded-full h-1.5 overflow-hidden">
            <div className="bg-blue-600 h-full rounded-full transition-all duration-500" style={{ width: `${stats.calPct}%` }} />
          </div>
        </div>

        {/* 🔧 Preventiva */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-amber-200/80 dark:border-amber-900/50 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1">
              <span>🔧 Preventiva</span>
            </span>
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 font-mono">
              {stats.prevPct}%
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 font-mono">
              {stats.prevOk}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ {stats.total}</span>
          </div>
          <div className="mt-2 w-full bg-amber-100 dark:bg-amber-950/60 rounded-full h-1.5 overflow-hidden">
            <div className="bg-amber-500 h-full rounded-full transition-all duration-500" style={{ width: `${stats.prevPct}%` }} />
          </div>
        </div>

        {/* ⚡ Segurança Elétrica */}
        <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-purple-200/80 dark:border-purple-900/50 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider flex items-center gap-1">
              <span>⚡ Seg. Elétrica</span>
            </span>
            <span className="text-xs font-bold text-purple-600 dark:text-purple-400 font-mono">
              {stats.segPct}%
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-purple-600 dark:text-purple-400 font-mono">
              {stats.segOk}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ {stats.total}</span>
          </div>
          <div className="mt-2 w-full bg-purple-100 dark:bg-purple-950/60 rounded-full h-1.5 overflow-hidden">
            <div className="bg-purple-600 h-full rounded-full transition-all duration-500" style={{ width: `${stats.segPct}%` }} />
          </div>
        </div>

        {/* 🏆 100% Concluídos */}
        <div className="col-span-2 lg:col-span-1 bg-gradient-to-br from-emerald-500/10 to-teal-500/10 dark:from-emerald-950/30 dark:to-teal-950/30 p-3.5 sm:p-4 rounded-2xl border border-emerald-500/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-1">
              <span>🏆 100% Geral</span>
            </span>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
              {stats.complete100Pct}%
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
              {stats.complete100}
            </span>
            <span className="text-xs text-slate-400 font-mono">concluídos</span>
          </div>
          <div className="mt-2 w-full bg-emerald-100 dark:bg-emerald-950/60 rounded-full h-1.5 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${stats.complete100Pct}%` }} />
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Busca Rápida */}
      <div className="bg-surface-container p-3 sm:p-4 rounded-2xl border border-outline-variant shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={viewMode === 'equipments' ? "Buscar por tag, número de série, equipamento, setor ou técnico..." : "Buscar técnico, tag, serviço ou setor de retirada..."}
              className="w-full pl-10 pr-4 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-xs sm:text-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Filtro Setor */}
            <select
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">🏢 Setores: Todos</option>
              {sectors.map(sec => (
                <option key={sec} value={sec}>📍 {sec}</option>
              ))}
            </select>

            {/* Filtro Categoria */}
            {categoryBreakdown.length > 1 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">🏷️ Categorias: Todas</option>
                {categoryBreakdown.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.label} ({cat.count})</option>
                ))}
              </select>
            )}

            {/* Filtro Técnico */}
            {technicians.length > 0 && (
              <select
                value={technicianFilter}
                onChange={(e) => setTechnicianFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">👤 Técnico: Todos</option>
                {technicians.map(tech => (
                  <option key={tech} value={tech}>👤 {tech}</option>
                ))}
              </select>
            )}

            {/* Filtro Status (somente no modo equipamentos) */}
            {viewMode === 'equipments' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">📋 Status: Todos</option>
                <option value="100_COMPLETE">🏆 100% Concluídos</option>
                <option value="ANY_PENDING">⏳ Pendência em alguma modalidade</option>
                <option value="PENDING_CAL">🎯 Pendente em Calibração</option>
                <option value="PENDING_PREV">🔧 Pendente em Preventiva</option>
                <option value="PENDING_SEG">⚡ Pendente em Seg. Elétrica</option>
                <option value="SECTOR_DIFF">📦 Divergência de Setor</option>
              </select>
            )}

            {/* Botão de Cores dos Setores */}
            {onOpenSectorColors && (
              <button
                type="button"
                onClick={onOpenSectorColors}
                className="px-3 py-2 bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/40 dark:hover:bg-orange-950/70 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800/60 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shrink-0"
                title="Personalizar cores de cada setor na planilha"
              >
                <Palette className="w-3.5 h-3.5 text-orange-500" />
                <span className="hidden sm:inline">Cores dos Setores</span>
                <span className="sm:hidden">Cores</span>
              </button>
            )}
          </div>
        </div>
      </div>
      </>
      )}

      {/* ================= VIEW 3: COMPARAÇÃO AO VIVO COM PLANO & O.S. DO ARKMEDS ================= */}
      {viewMode === 'arkmeds_live' && (
        <div className="space-y-4">
          {/* Painel de Controle da Comparação Ao Vivo */}
          <div className="bg-surface-container border border-outline-variant rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-success-container text-on-success-container border border-success/30">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    Ao Vivo • Somente Leitura Arkmeds
                  </span>
                  {hospitalName && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-container text-on-primary-container border border-primary/30">
                      <Building2 className="w-3 h-3" />
                      Somente {hospitalName}
                    </span>
                  )}
                  {liveCompareData?.checkedAt && (
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      Atualizado às {new Date(liveCompareData.checkedAt).toLocaleTimeString('pt-BR')}
                      {typeof liveCompareData.osWindowFetched === 'number' && ` (${liveCompareData.osWindowFetched} O.S. desta unidade)`}
                    </span>
                  )}
                </div>
                <h3 className="font-headline text-base sm:text-lg font-extrabold text-on-surface mt-1">
                  Comparar Arkmeds • {compareMode === 'padrao' ? 'Busca Padrão (Inteligente)' : 'Busca Total'}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {compareMode === 'padrao'
                    ? 'Puxa apenas o hospital do plano e respeita o bip de cada aparelho: 3 frentes (Cal/Prev/TSE), Calibração pontual ou estado de Manutenção Externa.'
                    : 'Exibe todas as O.S. recentes do hospital no Arkmeds para cada aparelho (incluindo corretivas, empréstimos e demais serviços).'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Alternador: Busca Padrão vs Busca Total */}
                <div className="inline-flex items-center p-1 rounded-xl bg-surface-container-low border border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setCompareMode('padrao')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                      compareMode === 'padrao'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                    title="Regras inteligentes: somente o hospital do plano, tipos bipados e estado de manutenção externa"
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span>Busca Padrão</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareMode('total')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                      compareMode === 'total'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                    title="Busca completa com todas as O.S. do equipamento (inclusive corretivas e demais serviços)"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Busca Total</span>
                  </button>
                </div>

                {hospitalArkmedsPlans.length > 0 && (
                  <select
                    value={compareArkPlanId}
                    onChange={(e) => setCompareArkPlanId(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-xs font-bold text-on-surface focus:outline-none focus:border-primary max-w-xs truncate"
                    title="Escolha qual Plano Ativo do Arkmeds deseja comparar com esta planilha"
                  >
                    <option value="">Comparar O.S. de {hospitalName || 'Unidade'}</option>
                    {hospitalArkmedsPlans.map(p => (
                      <option key={p.id} value={p.id}>
                        📋 {p.title}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setLiveAutoRefresh(!liveAutoRefresh)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                    liveAutoRefresh
                      ? 'bg-success-container text-on-success-container border-success/40'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{liveAutoRefresh ? 'Auto 20s: ON' : 'Auto 20s: OFF'}</span>
                </button>

                {(compareArkPlanId || activePlan?.arkmedsPlanId) && activePlan?.id && (
                  <button
                    type="button"
                    onClick={handleSyncNewFromArkmedsPlan}
                    disabled={isSyncingNewItems}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                    title="Espelhar 100% com a lista atual do Arkmeds (entra novos, sai excluídos, preserva bipes)"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNewItems ? 'animate-spin' : ''}`} />
                    <span>{isSyncingNewItems ? 'Espelhando...' : 'Espelhar Lista 100%'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fetchLiveComparison(true)}
                  disabled={isLoadingLiveCompare}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-primary hover:opacity-90 text-on-primary transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLiveCompare ? 'animate-spin' : ''}`} />
                  <span>{isLoadingLiveCompare ? 'Consultando O.S...' : 'Atualizar Agora'}</span>
                </button>
              </div>
            </div>

            {liveSyncNotice && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-between gap-2">
                <span>✅ {liveSyncNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setLiveSyncNotice(null)}
                  className="text-emerald-200 hover:text-white"
                >
                  ✕
                </button>
              </div>
            )}

            {liveCompareError && (
              <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{liveCompareError}</span>
              </div>
            )}

            {/* Aviso caso existam aparelhos adicionados ou excluídos no Plano do Arkmeds */}
            {(liveCompareData?.newInArkmeds?.length > 0 || liveCompareData?.removedFromArkmeds?.length > 0) && (
              <div className="p-3.5 rounded-2xl bg-primary-container/50 border border-primary/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs text-on-surface space-y-0.5">
                  <div className="font-bold">
                    🔄 Diferença detectada no plano do Arkmeds:
                    {liveCompareData?.newInArkmeds?.length > 0 && (
                      <span className="ml-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-extrabold">
                        +{liveCompareData.newInArkmeds.length} adicionado(s)
                      </span>
                    )}
                    {liveCompareData?.removedFromArkmeds?.length > 0 && (
                      <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-extrabold">
                        -{liveCompareData.removedFromArkmeds.length} excluído(s)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Clique ao lado para deixar esta planilha 100% igual ao Arkmeds preservando todos os bipes já feitos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncNewFromArkmedsPlan}
                  disabled={isSyncingNewItems}
                  className="px-3.5 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNewItems ? 'animate-spin' : ''}`} />
                  <span>{isSyncingNewItems ? 'Sincronizando...' : 'Sincronizar 100% com Arkmeds'}</span>
                </button>
              </div>
            )}

            {/* Cards Resumo da Comparação ao Vivo */}
            {liveEffectiveSummary && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setLiveFilter('synced_done')}
                    className={`p-3 rounded-2xl border text-left transition ${
                      liveFilter === 'synced_done' ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/10' : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase text-emerald-500 block">✅ Tudo Fechado (2/2)</span>
                    <span className="font-display text-2xl font-black text-on-surface font-mono tabular-nums">
                      {liveEffectiveSummary.syncedDone}
                    </span>
                    <span className="text-[10px] text-on-surface-variant block">Bipado + O.S. Fechada</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveFilter('bipado_falta_os')}
                    className={`p-3 rounded-2xl border text-left transition ${
                      liveFilter === 'bipado_falta_os' ? 'border-amber-500 ring-2 ring-amber-500/30 bg-amber-500/10' : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase text-amber-500 block">🟡 Falta Fechar O.S.</span>
                    <span className="font-display text-2xl font-black text-on-surface font-mono tabular-nums">
                      {liveEffectiveSummary.bipadoFaltaOs}
                    </span>
                    <span className="text-[10px] text-on-surface-variant block">Já bipado, fechar lá</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveFilter('os_fechada_falta_bipar')}
                    className={`p-3 rounded-2xl border text-left transition ${
                      liveFilter === 'os_fechada_falta_bipar' ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-500/10' : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase text-blue-400 block">🔵 O.S. Fechada lá</span>
                    <span className="font-display text-2xl font-black text-on-surface font-mono tabular-nums">
                      {liveEffectiveSummary.osFechadaFaltaBipar}
                    </span>
                    <span className="text-[10px] text-on-surface-variant block">Falta bipar na planilha</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveFilter('os_aberta_pendente')}
                    className={`p-3 rounded-2xl border text-left transition ${
                      liveFilter === 'os_aberta_pendente' ? 'border-orange-500 ring-2 ring-orange-500/30 bg-orange-500/10' : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase text-orange-400 block">🔓 O.S. Aberta</span>
                    <span className="font-display text-2xl font-black text-on-surface font-mono tabular-nums">
                      {liveEffectiveSummary.osAbertas}
                    </span>
                    <span className="text-[10px] text-on-surface-variant block">Aguardando execução</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveFilter('externas')}
                    className={`p-3 rounded-2xl border text-left transition ${
                      liveFilter === 'externas' ? 'border-fuchsia-500 ring-2 ring-fuchsia-500/30 bg-fuchsia-500/15' : 'bg-fuchsia-500/[0.06] border-fuchsia-500/30'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase text-fuchsia-400 block">🟣 Manut. Externa</span>
                    <span className="font-display text-2xl font-black text-on-surface font-mono tabular-nums">
                      {liveEffectiveSummary.externas || 0}
                    </span>
                    <span className="text-[10px] text-on-surface-variant block">Estado externo / envio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLiveFilter('ALL')}
                    className={`p-3 rounded-2xl border text-left transition ${
                      liveFilter === 'ALL' ? 'border-primary ring-2 ring-primary/30 bg-primary-container/30' : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase text-primary block">📊 Progresso O.S.</span>
                    <span className="font-display text-2xl font-black text-on-surface font-mono tabular-nums">
                      {liveEffectiveSummary.total > 0
                        ? Math.round((liveEffectiveSummary.osFechadas / liveEffectiveSummary.total) * 100)
                        : 0}%
                    </span>
                    <span className="text-[10px] text-on-surface-variant block">
                      {liveEffectiveSummary.osFechadas}/{liveEffectiveSummary.total} O.S. fechadas
                    </span>
                  </button>
                </div>

                {/* Filtros Rápidos por Modalidade / Tipo de Ordem no Arkmeds */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[11px] font-bold text-on-surface-variant mr-1">Tipo de O.S.:</span>
                  {[
                    { id: 'ALL', label: 'Todos os Tipos', stats: null, activeClass: 'bg-primary text-on-primary border-primary' },
                    { id: 'calibracao', label: '🎯 Calibração', stats: liveCompareData.summary.byServiceType?.calibracao, activeClass: 'bg-blue-600 text-white border-blue-500' },
                    { id: 'preventiva', label: '🔧 Preventiva', stats: liveCompareData.summary.byServiceType?.preventiva, activeClass: 'bg-amber-600 text-white border-amber-500' },
                    { id: 'seguranca', label: '⚡ Seg. Elétrica', stats: liveCompareData.summary.byServiceType?.seguranca, activeClass: 'bg-purple-600 text-white border-purple-500' }
                  ].map(mod => {
                    const isSelected = liveServiceFilter === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setLiveServiceFilter(mod.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                          isSelected
                            ? `${mod.activeClass} shadow-sm`
                            : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container-high'
                        }`}
                      >
                        <span>{mod.label}</span>
                        {mod.stats && (
                          <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-white/25 text-white' : 'bg-surface-container-high text-on-surface-variant'}`}>
                            {mod.stats.fechadas}🔒{mod.stats.abertas > 0 ? ` • ${mod.stats.abertas}🔓` : ''}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Barra de Filtro e Busca na Comparação */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={liveSearch}
                      onChange={(e) => setLiveSearch(e.target.value)}
                      placeholder="Buscar por Tag/IDEC, Série, Equipamento, Setor, Tipo ou Nº da O.S...."
                      className="w-full pl-10 pr-4 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-xs text-on-surface placeholder-on-surface-variant focus:outline-none focus:border-primary"
                    />
                  </div>
                  <select
                    value={liveFilter}
                    onChange={(e) => setLiveFilter(e.target.value)}
                    className="px-3 py-2 bg-surface-container-low border border-outline-variant rounded-xl text-xs font-bold text-on-surface focus:outline-none focus:border-primary"
                  >
                    <option value="ALL">Todos ({liveEffectiveSummary.total})</option>
                    <option value="synced_done">✅ Tudo Fechado ({liveEffectiveSummary.syncedDone})</option>
                    <option value="bipado_falta_os">🟡 Bipado • Falta Fechar O.S. ({liveEffectiveSummary.bipadoFaltaOs})</option>
                    <option value="os_fechada_falta_bipar">🔵 O.S. Fechada • Falta Bipar ({liveEffectiveSummary.osFechadaFaltaBipar})</option>
                    <option value="os_aberta_pendente">🔓 O.S. Aberta ({liveEffectiveSummary.osAbertaPendente})</option>
                    <option value="externas">🟣 Manutenção Externa ({liveEffectiveSummary.externas || 0})</option>
                    <option value="externa_fechada">🔄 Externas c/ Calibração Fechada ({liveEffectiveSummary.externasFechadas || 0})</option>
                    <option value="pendente_ambos">⏳ Pendente nos Dois ({liveEffectiveSummary.pendenteAmbos})</option>
                  </select>
                </div>

                {(liveEffectiveSummary.externasFechadas || 0) > 0 && (
                  <div className="p-3 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs text-on-surface">
                      🟣 <strong className="font-extrabold">{liveEffectiveSummary.externasFechadas} equipamento(s) em Manutenção Externa</strong> já constam com O.S. de Calibração fechada no Arkmeds. Você pode converter para Calibrado direto na planilha.
                    </div>
                    <button
                      type="button"
                      onClick={() => setLiveFilter(liveFilter === 'externa_fechada' ? 'ALL' : 'externa_fechada')}
                      className="px-3 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-bold shrink-0 transition"
                    >
                      {liveFilter === 'externa_fechada' ? 'Mostrar Todos' : 'Filtrar para Converter'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Tabela Comparativa Lado a Lado */}
          <div className="bg-surface-container rounded-2xl border border-outline-variant shadow-sm overflow-hidden">
            {isLoadingLiveCompare && !liveCompareData ? (
              <div className="py-16 text-center space-y-3">
                <RefreshCw className="w-8 h-8 text-primary animate-spin mx-auto" />
                <p className="text-xs sm:text-sm font-bold text-on-surface">
                  Consultando O.S. e comparando ao vivo com o Arkmeds...
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[68vh]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-20 bg-surface-container-high text-on-surface font-extrabold uppercase text-[10px] tracking-wider border-b border-outline-variant">
                    <tr>
                      <th className="py-3 px-3">Equipamento / Tag / Setor</th>
                      <th className="py-3 px-3 text-center">Bipagem (Aqui)</th>
                      <th className="py-3 px-3 text-center">O.S. por Serviço (Arkmeds)</th>
                      <th className="py-3 px-3">Tipo, Nº O.S. & Datas</th>
                      <th className="py-3 px-3 text-center">Comparação</th>
                      <th className="py-3 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {liveEffectiveItems
                      .filter(it => {
                        if (liveFilter === 'ALL') return true;
                        if (liveFilter === 'externas') return Boolean(it.isExterna || it.hasArkExternalState);
                        if (liveFilter === 'externa_fechada') return isExternaWithClosedCal(it);
                        return it.effComparisonStatus === liveFilter;
                      })
                      .filter(it => {
                        const q = liveSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          it.tag.toLowerCase().includes(q) ||
                          it.serie.toLowerCase().includes(q) ||
                          it.equipamento.toLowerCase().includes(q) ||
                          it.setor.toLowerCase().includes(q) ||
                          (it.effOs?.numero || '').toLowerCase().includes(q) ||
                          (it.effOs?.tipoServico || '').toLowerCase().includes(q) ||
                          (it.externalOs?.estado || '').toLowerCase().includes(q)
                        );
                      })
                      .map((it, idx) => {
                        const os = it.effOs;
                        const mods = it.arkModalities || {};
                        const isExtHighlight = Boolean(it.isExterna || it.hasArkExternalState);
                        const serviceBadgeClass = (catKey) => {
                          if (catKey === 'calibracao') return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
                          if (catKey === 'preventiva') return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
                          if (catKey === 'seguranca') return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
                          return 'bg-surface-container-high text-on-surface-variant border-outline-variant';
                        };

                        return (
                          <tr
                            key={it.equipmentId || idx}
                            className={`transition-colors ${
                              isExtHighlight
                                ? 'bg-fuchsia-500/[0.09] hover:bg-fuchsia-500/[0.15] border-l-4 border-fuchsia-500'
                                : 'hover:bg-surface-container-low'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-on-surface truncate max-w-[220px]">{it.equipamento}</span>
                                {isExtHighlight && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded-full bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                                    🟣 Externa
                                  </span>
                                )}
                                {it.missingInArkmeds && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40" title="Este equipamento não consta mais neste plano do Arkmeds">
                                    Excluído no Arkmeds
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono text-on-surface-variant flex-wrap">
                                <span className="px-1.5 py-0.2 rounded bg-primary-container text-on-primary-container font-bold">
                                  {it.tag || 'N/A'}
                                </span>
                                {it.serie && <span>NS: {it.serie}</span>}
                                <span className="font-sans">• {it.setor}</span>
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <div className="flex flex-col items-center gap-1">
                                {it.isExterna ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                                    🟣 Manut. Externa
                                  </span>
                                ) : it.effBipado ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-success-container text-on-success-container">
                                    <Check className="w-3 h-3" />
                                    <span>Bipado OK</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-container-high text-on-surface-variant">
                                    <Clock className="w-3 h-3" />
                                    Pendente
                                  </span>
                                )}
                                {it.localChecks && liveServiceFilter === 'ALL' && !it.isExterna && (
                                  <div className="flex items-center gap-1 text-[9px] font-bold">
                                    <span className={`px-1 rounded ${it.localChecks.calibracao ? 'bg-blue-500/20 text-blue-400' : 'text-on-surface-variant/40'}`}>Cal</span>
                                    <span className={`px-1 rounded ${it.localChecks.preventiva ? 'bg-amber-500/20 text-amber-400' : 'text-on-surface-variant/40'}`}>Prev</span>
                                    <span className={`px-1 rounded ${it.localChecks.seguranca ? 'bg-purple-500/20 text-purple-400' : 'text-on-surface-variant/40'}`}>TSE</span>
                                  </div>
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-center">
                              <div className="flex flex-wrap items-center justify-center gap-1">
                                {it.hasArkExternalState && it.externalOs && (
                                  <a
                                    href={it.externalOs.visualUrl || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40"
                                    title={`Estado Externo no Arkmeds: ${it.externalOs.estado} (O.S. #${it.externalOs.numero})`}
                                  >
                                    <span>🟣 {it.externalOs.estado}</span>
                                    <span className="font-mono">#{it.externalOs.numero}</span>
                                  </a>
                                )}

                                {[
                                  { key: 'calibracao', short: 'Cal', icon: '🎯' },
                                  { key: 'preventiva', short: 'Prev', icon: '🔧' },
                                  { key: 'seguranca', short: 'TSE', icon: '⚡' }
                                ].map(m => {
                                  const mInfo = mods[m.key];
                                  if (!mInfo || mInfo.hiddenByPadrao || (mInfo.arkStatus === 'sem_os' && !mInfo.os)) return null;
                                  const isClosedMod = mInfo.arkStatus === 'fechada';
                                  const isExtMod = mInfo.arkStatus === 'externa';
                                  const isOpenMod = mInfo.arkStatus === 'aberta';
                                  return (
                                    <a
                                      key={m.key}
                                      href={mInfo.os?.visualUrl || '#'}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black border whitespace-nowrap ${
                                        isExtMod
                                          ? 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40'
                                          : isClosedMod
                                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                            : isOpenMod
                                              ? 'bg-orange-500/15 text-orange-400 border-orange-500/30'
                                              : 'bg-surface-container-high text-on-surface-variant border-outline-variant'
                                      }`}
                                      title={`${m.short}: O.S. #${mInfo.os?.numero || '-'} (${mInfo.os?.estado || mInfo.arkStatus})`}
                                    >
                                      <span>{m.icon} {m.short}</span>
                                      {mInfo.os?.numero && <span className="font-mono">#{mInfo.os.numero}</span>}
                                      <span>{isExtMod ? '🟣' : isClosedMod ? '🔒' : isOpenMod ? '🔓' : ''}</span>
                                    </a>
                                  );
                                })}

                                {!it.hasArkExternalState && !mods.calibracao?.os && !mods.preventiva?.os && !mods.seguranca?.os && (
                                  it.effOsStatus === 'fechada' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                      🔒 Fechada
                                    </span>
                                  ) : it.effOsStatus === 'aberta' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-orange-500/20 text-orange-400 border border-orange-500/30">
                                      🔓 {os?.estado || 'Aberta'}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-container-high text-on-surface-variant">
                                      Sem O.S. no filtro
                                    </span>
                                  )
                                )}
                              </div>
                            </td>

                            <td className="py-2.5 px-3 text-[11px]">
                              {os ? (
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-bold text-on-surface">
                                      O.S. #{os.numero}
                                    </span>
                                    <span className={`px-1.5 py-0.2 rounded border text-[10px] font-bold ${serviceBadgeClass(os.osCategory)}`}>
                                      {os.osCategoryLabel || os.tipoServico}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-on-surface-variant">
                                    {os.dataConclusao ? `Concluída: ${os.dataConclusao}` : `Aberta: ${os.dataCriacao}`}
                                    {os.responsavel ? ` • ${os.responsavel}` : ''}
                                  </div>
                                  {it.corretivaOpenOs && (
                                    <div className="text-[9px] text-amber-400 font-semibold">
                                      ⚠️ Corretiva aberta #{it.corretivaOpenOs.numero}
                                    </div>
                                  )}
                                </div>
                              ) : it.arkPlanState?.ultimaData ? (
                                <div className="text-[10px] text-on-surface-variant">
                                  Plano Arkmeds: <strong className="text-on-surface">{it.arkPlanState.estado}</strong> (Última: {it.arkPlanState.ultimaData})
                                </div>
                              ) : (
                                <span className="text-on-surface-variant">—</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              {it.effComparisonStatus === 'externa_confirmada' && (
                                <span className="text-[10px] font-black text-fuchsia-400">🟣 Externa Confirmada (2/2)</span>
                              )}
                              {it.effComparisonStatus === 'externa_fechada' && (
                                <span className="text-[10px] font-black text-fuchsia-300">🟣 Externa • O.S. Fechada lá</span>
                              )}
                              {it.effComparisonStatus === 'externa_sem_estado' && (
                                <span className="text-[10px] font-bold text-fuchsia-300">🟣 Externa aqui • Ver no Arkmeds</span>
                              )}
                              {it.effComparisonStatus === 'externa_no_arkmeds' && (
                                <span className="text-[10px] font-black text-fuchsia-400">🟣 Estado Externo lá</span>
                              )}
                              {it.effComparisonStatus === 'synced_done' && (
                                <span className="text-[10px] font-black text-emerald-400">✅ Sincronizado (2/2)</span>
                              )}
                              {it.effComparisonStatus === 'bipado_falta_os' && (
                                <span className="text-[10px] font-black text-amber-400">🟡 Fechar O.S. lá</span>
                              )}
                              {it.effComparisonStatus === 'os_fechada_falta_bipar' && (
                                <span className="text-[10px] font-black text-blue-400">🔵 Falta bipar aqui</span>
                              )}
                              {it.effComparisonStatus === 'os_aberta_pendente' && (
                                <span className="text-[10px] font-bold text-orange-400">🟠 Em andamento</span>
                              )}
                              {it.effComparisonStatus === 'pendente_ambos' && (
                                <span className="text-[10px] font-medium text-on-surface-variant">⏳ Pendente</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {isExternaWithClosedCal(it) && onToggleCheck && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const closedMods = ['calibracao', 'preventiva', 'seguranca'].filter(
                                        m => it.arkModalities?.[m]?.arkStatus === 'fechada'
                                      );
                                      await onToggleCheck(
                                        it.equipmentId,
                                        closedMods.length > 0 ? closedMods : 'calibracao_only',
                                        true
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border border-emerald-400/40 text-[10px] font-extrabold transition shadow-xs inline-flex items-center gap-1"
                                    title="A O.S. de calibração já consta fechada no Arkmeds: remove de Manutenção Externa e marca como Calibrado na planilha"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>Converter p/ Calibrado</span>
                                  </button>
                                )}
                                {!it.effBipado && !it.isExterna && onToggleCheck && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const targetMod = liveServiceFilter !== 'ALL'
                                        ? liveServiceFilter
                                        : (serviceConfig?.executionMode === 'all_at_once'
                                            ? 'all'
                                            : (os?.osCategory && ['calibracao', 'preventiva', 'seguranca'].includes(os.osCategory)
                                                ? os.osCategory
                                                : undefined));
                                      await onToggleCheck(it.equipmentId, targetMod, true);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold transition shadow-xs inline-flex items-center gap-1"
                                    title="Dar baixa e bipar este aparelho dentro da planilha"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Dar Baixa</span>
                                  </button>
                                )}
                                {os?.pdfUrl && (
                                  <a
                                    href={os.pdfUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded-lg bg-surface-container-high hover:bg-primary-container text-on-surface border border-outline-variant transition"
                                    title="Abrir PDF da O.S."
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {os?.visualUrl && (
                                  <a
                                    href={os.visualUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 rounded-lg bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white border border-cyan-400/40 text-[10px] font-bold inline-flex items-center gap-1 shadow-xs transition"
                                    title="Ver O.S. no Arkmeds"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Arkmeds</span>
                                  </a>
                                )}
                              </div>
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

      {/* ================= VIEW 1: ESPELHO DA PLANILHA (EQUIPAMENTOS) ================= */}
      {viewMode === 'equipments' && (
        <div className="bg-surface-container rounded-2xl border border-outline-variant shadow-sm overflow-hidden">
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-surface-container-high text-on-surface font-extrabold uppercase text-[10px] tracking-wider border-b border-outline-variant shadow-xs">
                <tr>
                  <th className="py-3 px-3 w-12 text-center">#</th>
                  <th className="py-3 px-3 min-w-[120px]">Tag / Patrimônio</th>
                  <th className="py-3 px-3 min-w-[130px]">Nº de Série</th>
                  <th className="py-3 px-3 min-w-[200px]">Equipamento</th>
                  <th className="py-3 px-3 min-w-[140px]">Setor Cadastrado</th>
                  <th className="py-3 px-3 min-w-[140px]">Setor Retirada</th>
                  <th className="py-3 px-3 min-w-[160px] text-center bg-blue-500/10 dark:bg-blue-950/40">Calibração</th>
                  <th className="py-3 px-3 min-w-[160px] text-center bg-amber-500/10 dark:bg-amber-950/40">Preventiva</th>
                  <th className="py-3 px-3 min-w-[160px] text-center bg-purple-500/10 dark:bg-purple-950/40">Seg. Elétrica</th>
                  <th className="py-3 px-3 min-w-[110px] text-center">Status Geral</th>
                  <th className="py-3 px-3 min-w-[180px]">Observações</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-normal">
                {filteredEquipments.length === 0 ? (
                  <tr>
                    <td colSpan="11" className="py-12 text-center text-slate-400">
                      Nenhum equipamento corresponde aos filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  filteredEquipments.map((item, idx) => {
                    const isComplete = item.check_calibracao && item.check_preventiva && item.check_seguranca;
                    const isDiffSector = item.setor_retirada && item.setor && 
                      item.setor_retirada.trim().toLowerCase() !== item.setor.trim().toLowerCase();

                    const effectiveSector = getEffectiveSector(item);
                    const effectiveColor = getSectorColor(effectiveSector, sectorColors);
                    const originalColor = getSectorColor(item.setor, sectorColors);

                    return (
                      <tr 
                        key={item.id || item.tag || idx}
                        style={{ borderLeft: `4px solid ${effectiveColor.hex}` }}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          isComplete ? 'bg-emerald-500/[0.02]' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white font-mono text-[11px]">{item.tag || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 text-[11px]">{item.serie || '—'}</td>
                        <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 font-medium">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{item.nome || item.equipamento || '—'}</span>
                            <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${detectEquipmentCategory(item).badgeClass}`}>
                              {detectEquipmentCategory(item).shortLabel}
                            </span>
                            {item.check_externa && (
                              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300">
                                📦 Manut. Externa
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                          <span 
                            style={getSectorBadgeStyles(originalColor)}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-semibold text-[11px] border"
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: originalColor.hex }} />
                            <span>{item.setor || 'Geral'}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {item.setor_retirada ? (
                            <span 
                              style={getSectorBadgeStyles(effectiveColor)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md font-bold text-[11px] border shadow-xs"
                              title={`Setor de Coleta: ${item.setor_retirada}${isDiffSector ? ` (Origem: ${item.setor})` : ''}`}
                            >
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: effectiveColor.hex }} />
                              {isDiffSector && <ArrowRight className="w-3 h-3" />}
                              <span>{item.setor_retirada}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>

                        {/* Calibração */}
                        <td className="py-2 px-3 text-center bg-blue-500/[0.03] dark:bg-blue-950/10">
                          {item.check_externa ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold text-[10px] border border-purple-500/30">
                                <span>📦 Terceirizada</span>
                              </span>
                              {item.usuario_externa && (
                                <span className="text-[9px] text-slate-400 truncate max-w-[110px] mt-0.5">
                                  {item.usuario_externa}
                                </span>
                              )}
                            </div>
                          ) : item.check_calibracao ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                <span>OK</span>
                              </span>
                              {item.usuario_calibracao && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[130px] mt-0.5 font-medium">
                                  {item.usuario_calibracao}
                                </span>
                              )}
                              {item.data_calibracao && (
                                <span className="text-[9px] text-slate-400 font-mono">
                                  {formatDate(item.data_calibracao)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-semibold">
                              <Clock className="w-3 h-3" />
                              <span>Pendente</span>
                            </span>
                          )}
                        </td>

                        {/* Preventiva */}
                        <td className="py-2 px-3 text-center bg-amber-500/[0.03] dark:bg-amber-950/10">
                          {item.check_preventiva ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                <span>OK</span>
                              </span>
                              {item.usuario_preventiva && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[130px] mt-0.5 font-medium">
                                  {item.usuario_preventiva}
                                </span>
                              )}
                              {item.data_preventiva && (
                                <span className="text-[9px] text-slate-400 font-mono">
                                  {formatDate(item.data_preventiva)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-semibold">
                              <Clock className="w-3 h-3" />
                              <span>Pendente</span>
                            </span>
                          )}
                        </td>

                        {/* Seg. Elétrica */}
                        <td className="py-2 px-3 text-center bg-purple-500/[0.03] dark:bg-purple-950/10">
                          {item.check_seguranca ? (
                            <div className="inline-flex flex-col items-center">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                <span>OK</span>
                              </span>
                              {item.usuario_seguranca && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[130px] mt-0.5 font-medium">
                                  {item.usuario_seguranca}
                                </span>
                              )}
                              {item.data_seguranca && (
                                <span className="text-[9px] text-slate-400 font-mono">
                                  {formatDate(item.data_seguranca)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-semibold">
                              <Clock className="w-3 h-3" />
                              <span>Pendente</span>
                            </span>
                          )}
                        </td>

                        {/* Status Geral */}
                        <td className="py-2.5 px-3 text-center">
                          {isComplete ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-[10px] uppercase tracking-wide border border-emerald-500/40">
                              <Sparkles className="w-3 h-3 text-emerald-500" />
                              <span>100% OK</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-bold text-[10px]">
                              Parcial
                            </span>
                          )}
                        </td>

                        {/* Observações */}
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px] truncate max-w-[200px]" title={item.observacao || ''}>
                          {item.observacao || '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================= VIEW 2: ESPELHO DE PONTO & JORNADA DA EQUIPE ================= */}
      {viewMode === 'ponto' && (
        <div className="space-y-4">
          
          {/* Cards de Produtividade & Horários por Técnico */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {technicianPontoStats.map((tech) => (
              <div 
                key={tech.name}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold text-xs">
                      {tech.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm">{tech.name}</h4>
                      <p className="text-[11px] text-slate-500">Técnico em Campo</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-extrabold text-xs font-mono">
                    {tech.total} {tech.total === 1 ? 'Ação' : 'Ações'}
                  </span>
                </div>

                {/* Métricas por Modalidade */}
                <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                  <div className="p-1.5 rounded-lg bg-blue-50/50 dark:bg-blue-950/30">
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold block">🎯 Calibração</span>
                    <span className="font-extrabold text-slate-900 dark:text-white font-mono">{tech.calibracao}</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/30">
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold block">🔧 Preventiva</span>
                    <span className="font-extrabold text-slate-900 dark:text-white font-mono">{tech.preventiva}</span>
                  </div>
                  <div className="p-1.5 rounded-lg bg-purple-50/50 dark:bg-purple-950/30">
                    <span className="text-[10px] text-purple-600 dark:text-purple-400 font-bold block">⚡ Seg. Elétr.</span>
                    <span className="font-extrabold text-slate-900 dark:text-white font-mono">{tech.seguranca}</span>
                  </div>
                </div>

                {/* Horários de Início e Fim da Jornada (Registro de Ponto) */}
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between">
                    <span>🟢 Início da Jornada:</span>
                    <strong className="text-slate-700 dark:text-slate-300 font-mono">{formatDate(tech.firstAction) || 'N/A'}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>🔴 Último Registro:</span>
                    <strong className="text-slate-700 dark:text-slate-300 font-mono">{formatDate(tech.lastAction) || 'N/A'}</strong>
                  </div>
                  {tech.sectors.size > 0 && (
                    <div className="pt-1.5 flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 mr-0.5">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        Setores:
                      </span>
                      {Array.from(tech.sectors).map(sec => {
                        const sColor = getSectorColor(sec, sectorColors);
                        return (
                          <span
                            key={sec}
                            style={getSectorBadgeStyles(sColor)}
                            className="text-[10px] font-bold px-1.5 py-0.2 rounded border shadow-2xs"
                          >
                            {sec}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Tabela Cronológica de Ações (O Espelho de Ponto Detalhado) */}
          <div className="bg-surface-container rounded-2xl border border-outline-variant shadow-sm overflow-hidden">
            <div className="p-3.5 border-b border-outline-variant flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock3 className="w-4 h-4 text-primary" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  Registro Cronológico de Atividades ({filteredPontoEntries.length})
                </h4>
              </div>
              <span className="text-[11px] text-on-surface-variant">Ordenado por horário mais recente</span>
            </div>

            <div className="overflow-x-auto max-h-[60vh]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-surface-container-high text-on-surface font-extrabold uppercase text-[10px] tracking-wider border-b border-outline-variant shadow-xs">
                  <tr>
                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                    <th className="py-2.5 px-3 min-w-[140px]">⏰ Data & Hora</th>
                    <th className="py-2.5 px-3 min-w-[150px]">👤 Técnico</th>
                    <th className="py-2.5 px-3 min-w-[130px]">🛠️ Serviço</th>
                    <th className="py-2.5 px-3 min-w-[180px]">📦 Equipamento</th>
                    <th className="py-2.5 px-3 min-w-[110px]">Tag / IDEC</th>
                    <th className="py-2.5 px-3 min-w-[120px]">Nº de Série</th>
                    <th className="py-2.5 px-3 min-w-[140px]">📍 Setor Coleta</th>
                    <th className="py-2.5 px-3 min-w-[140px]">🏢 Setor Cadastro</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-normal">
                  {filteredPontoEntries.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="py-10 text-center text-slate-400">
                        Nenhuma ação de conferência registrada para os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    filteredPontoEntries.map((entry, idx) => (
                      <tr key={entry.id || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                        <td className="py-2 px-3 font-mono font-medium text-slate-700 dark:text-slate-300 text-[11px]">
                          {formatDate(entry.date) || '—'}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">{entry.user}</td>
                        <td className="py-2 px-3">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            entry.modality === 'calibracao' 
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' 
                              : entry.modality === 'preventiva'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                          }`}>
                            {entry.modalityLabel}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-800 dark:text-slate-200 font-medium truncate max-w-[200px]">{entry.equipmentName}</td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-white">{entry.tag}</td>
                        <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">{entry.serie}</td>
                        <td className="py-2 px-3">
                          {(() => {
                            const pColor = getSectorColor(entry.setorRetirada, sectorColors);
                            return (
                              <span 
                                style={getSectorBadgeStyles(pColor)}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold border shadow-xs"
                              >
                                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: pColor.hex }} />
                                <span>📍 {entry.setorRetirada}</span>
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2 px-3 text-slate-500 text-[11px]">{entry.setorOriginal}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
