import React, { useState, useRef, useEffect } from 'react';
import { 
  Camera, 
  Download, 
  Volume2, 
  VolumeX, 
  CheckCircle, 
  LogOut, 
  Users,
  Smartphone,
  Building2,
  Sparkles,
  Folder,
  Calendar,
  CalendarDays,
  FileCheck,
  ShieldCheck,
  PlusCircle,
  MoreVertical,
  ChevronDown,
  GitMerge,
  RotateCcw,
  User,
  Link2,
  Trash2,
  Truck,
  FileSpreadsheet,
  UserPlus,
  Database,
  Search,
  Lock,
  Palette,
  Check
} from 'lucide-react';
import { THEME_LIST, THEMES } from '../utils/themes';

export default function Navbar({ 
  onOpenFilePicker, 
  onOpenGoogleModal, 
  onOpenScanner, 
  onExportExcel, 
  onOpenMergeModal,
  hasData,
  soundEnabled,
  setSoundEnabled,
  currentUser,
  onLogout,
  onOpenMasterPanel,
  onOpenInstall,
  hospitals = [],
  activeHospitalId,
  onSwitchHospital,
  onOpenTeamModal,
  onOpenHospitalModal,
  activeMainTab = 'conferencia',
  onChangeMainTab,
  monthlyPlans = [],
  activePlanId,
  onSwitchPlan,
  activeModality = 'calibracao',
  onChangeModality,
  undoCheckpoint = null,
  onUndo = null,
  onResetData = null,
  googleSheetUrl = '',
  googleSheetWebhookUrl = '',
  serviceConfig = null,
  onOpenAddEquipment = null,
  stagedBadgeCount = 0,
  cartBadgeCount = 0,
  onOpenArkmedsSync = null,
  onOpenArkmedsPlans = null,
  onCloseActivePlan = null,
  activeTheme = 'dark-navy',
  onChangeTheme = null
}) {
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [openMenuFolder, setOpenMenuFolder] = useState('gerenciamento');
  const moreMenuRef = useRef(null);
  const themeMenuRef = useRef(null);
  const mobileNavRef = useRef(null);

  const isMaster = currentUser?.role === 'master' || currentUser?.email?.toLowerCase() === 'digiclintec@gmail.com';
  const activeHospital = hospitals.find(h => h.id === activeHospitalId) || hospitals[0];

  // Auto-scroll da aba ativa para o centro no mobile/tablet
  useEffect(() => {
    if (mobileNavRef.current) {
      const activeEl = mobileNavRef.current.querySelector('[data-active="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [activeMainTab]);

  // Fecha menus ao clicar fora
  useEffect(() => {
    function handleClickOutside(event) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setShowMoreMenu(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target)) {
        setShowThemeMenu(false);
      }
    }
    if (showMoreMenu || showThemeMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside, { passive: true });
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
        document.removeEventListener('touchstart', handleClickOutside);
      };
    }
  }, [showMoreMenu, showThemeMenu]);

  const currentThemeObj = THEMES[activeTheme] || THEMES['dark-navy'];

  const renderHospitalSelector = (wrapperClass = '') => (
    <div
      className={`relative flex items-center gap-1.5 bg-surface-container-low hover:bg-surface-container-high px-2.5 py-1.5 rounded-xl border border-outline-variant transition shadow-xs min-w-0 ${wrapperClass}`}
    >
      <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
      <select
        value={activeHospitalId || ''}
        onChange={(e) => {
          const val = e.target.value;
          if (val === '__NEW_HOSPITAL__') {
            if (onOpenHospitalModal) onOpenHospitalModal('create');
          } else if (val === '__MANAGE_HOSPITALS__') {
            if (onOpenHospitalModal) onOpenHospitalModal('list');
          } else if (onSwitchHospital) {
            onSwitchHospital(val);
          }
        }}
        className="appearance-none bg-transparent text-xs font-bold text-on-surface focus:outline-none cursor-pointer truncate w-full pr-4"
        title={`Hospital ativo: ${activeHospital?.name || 'Selecione'}`}
      >
        {hospitals.map(h => (
          <option key={h.id} value={h.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
            {h.name}
          </option>
        ))}
        <option disabled className="bg-slate-200 dark:bg-slate-800 text-slate-500">──────────</option>
        <option value="__NEW_HOSPITAL__" className="bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold">
          + Cadastrar Novo Hospital...
        </option>
        <option value="__MANAGE_HOSPITALS__" className="bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 font-bold">
          Gerenciar / Trocar Unidades...
        </option>
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant shrink-0 pointer-events-none absolute right-2" />
    </div>
  );

  const renderPlanSelector = (wrapperClass = '') => (
    Array.isArray(monthlyPlans) && monthlyPlans.length > 0 ? (
      <div
        className={`relative flex items-center gap-1.5 bg-primary-container/50 hover:bg-primary-container/80 px-2.5 py-1.5 rounded-xl border border-primary/30 transition shadow-xs min-w-0 ${wrapperClass}`}
        title={`Plano de Calibração Ativo: ${monthlyPlans.find(p => p.id === activePlanId)?.title || 'Selecione'}`}
      >
        <CalendarDays className="w-3.5 h-3.5 text-primary shrink-0" />
        <select
          value={activePlanId || ''}
          onChange={(e) => {
            const val = e.target.value;
            if (val === '__ARKMEDS_PLANS__') {
              if (onOpenArkmedsPlans) onOpenArkmedsPlans();
              else if (onChangeMainTab) onChangeMainTab('planejamento');
            } else if (val === '__MANAGE_PLANS__') {
              if (onChangeMainTab) onChangeMainTab('planejamento');
            } else if (onSwitchPlan) {
              onSwitchPlan(val);
            }
          }}
          className="appearance-none bg-transparent text-xs font-bold text-on-primary-container focus:outline-none cursor-pointer truncate w-full pr-4"
        >
          {monthlyPlans.map(p => (
            <option key={p.id} value={p.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold">
              {p.status === 'encerrado' ? '[Encerrado] ' : ''}{p.title || `Plano ${p.ano || ''}`} ({p.percent || 0}%)
            </option>
          ))}
          <option disabled className="bg-slate-200 dark:bg-slate-800 text-slate-500">──────────</option>
          <option value="__ARKMEDS_PLANS__" className="bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 font-bold">
            Copiar Plano Ativo do Arkmeds...
          </option>
          <option value="__MANAGE_PLANS__" className="bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold">
            Gerenciar Todos os Planos...
          </option>
        </select>
        <ChevronDown className="w-3.5 h-3.5 text-primary shrink-0 pointer-events-none absolute right-2" />
      </div>
    ) : (
      <button
        type="button"
        onClick={() => onChangeMainTab && onChangeMainTab('planejamento')}
        className={`flex items-center justify-center gap-1.5 bg-primary-container/50 hover:bg-primary-container/80 px-2.5 py-1.5 rounded-xl border border-primary/30 text-on-primary-container text-xs font-bold transition min-w-0 ${wrapperClass}`}
        title="Acessar Área de Planos de Calibração"
      >
        <CalendarDays className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="truncate">Planos</span>
      </button>
    )
  );

  return (
    <header className="sticky top-0 z-40 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline-variant w-full select-none shadow-xs transition-colors duration-200">
      
      {/* ============================================================
          LINHA PRINCIPAL (Row 1): Logo, Ações e (em Desktop/Tablet) Seletores
          Mobile (<640px): Marca à esquerda + Botões alinhados à direita, sem aperto
      ============================================================ */}
      <div className="w-full px-2.5 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-12 sm:h-16 gap-1.5 sm:gap-3">
          
          {/* LADO ESQUERDO: Logo + (em sm+) Seletores de Hospital & Plano */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 overflow-hidden">
            
            {/* Logo da Marca */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-primary text-on-primary flex items-center justify-center shadow-md shrink-0">
                <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0 hidden min-[360px]:block">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-headline text-[13px] sm:text-base font-black text-on-surface tracking-tight leading-none truncate">
                    Calibra<span className="text-primary">Check</span>
                  </h1>
                </div>
                <p className="text-[10px] text-on-surface-variant font-semibold tracking-wide hidden sm:block">
                  Digiclintec
                </p>
              </div>
            </div>

            {/* Separador vertical sutil (Tablet/Desktop) */}
            <div className="h-5 w-px bg-outline-variant hidden sm:block shrink-0" />

            {/* Seletores de Hospital e Plano em linha (Tablet e Desktop >= 640px) */}
            <div className="hidden sm:flex items-center gap-2 min-w-0 flex-1">
              {renderHospitalSelector('flex-1 min-w-0 max-w-[230px] h-9')}
              {renderPlanSelector('flex-1 min-w-0 max-w-[200px] h-9')}
            </div>
          </div>

          {/* CENTRO: Abas de Navegação (Visível em linha única apenas em Desktop 2xl+ >= 1536px para evitar colisão em tablet paisagem) */}
          {onChangeMainTab && (
            <nav className="hidden 2xl:flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-inner shrink-0 mx-2">
              <button
                onClick={() => onChangeMainTab('conferencia')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  activeMainTab === 'conferencia'
                    ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-500'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Conferência de Equipamentos e Bipagem"
              >
                <FileCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Conferência</span>
              </button>

              <button
                onClick={() => onChangeMainTab('consulta')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  activeMainTab === 'consulta'
                    ? 'bg-cyan-600 text-white shadow-sm ring-1 ring-cyan-500'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Consulta Rápida de Aparelho & QR Code Arkmeds"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>Consulta</span>
              </button>

              <button
                onClick={() => onChangeMainTab('auditoria')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  activeMainTab === 'auditoria'
                    ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Comparar Arkmeds, Espelho da Planilha e Espelho de Ponto da Equipe"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Comparar Arkmeds</span>
              </button>

              <button
                onClick={() => onChangeMainTab('planejamento')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  activeMainTab === 'planejamento'
                    ? 'bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-500'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Planejamento de Cronogramas e Metas Mensais"
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>Planejamento</span>
                {monthlyPlans.length > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                    activeMainTab === 'planejamento' 
                      ? 'bg-white/25 text-white' 
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}>
                    {monthlyPlans.length}
                  </span>
                )}
              </button>

              {serviceConfig?.enableCarrinhoDevolucao && (
                <button
                  onClick={() => onChangeMainTab('devolucao')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                    activeMainTab === 'devolucao'
                      ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Carrinho & Devolução de Equipamentos aos Setores"
                >
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>Carrinho & Devolução</span>
                  {cartBadgeCount > 0 && (
                    <span className="ml-1 text-[10px] font-black px-1.5 py-0.2 rounded-full bg-emerald-500 text-white shadow-xs animate-pulse">
                      {cartBadgeCount}
                    </span>
                  )}
                </button>
              )}

              {onOpenArkmedsSync && (
                <button
                  type="button"
                  onClick={onOpenArkmedsSync}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 active:scale-95 whitespace-nowrap"
                  title="Sincronizar e Consultar Equipamentos no Arkmeds (Somente Leitura)"
                >
                  <Database className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                  <span>Arkmeds</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-teal-500/20 text-teal-300 font-bold">
                    Sync
                  </span>
                </button>
              )}

              <button
                onClick={() => onChangeMainTab('perfil')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  activeMainTab === 'perfil'
                    ? 'bg-purple-600 text-white shadow-sm ring-1 ring-purple-500'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Perfil do Técnico: Dados da Conta, Frente de Trabalho e Opções"
              >
                {currentUser?.avatar ? (
                  <img src={currentUser.avatar} alt={currentUser.name || 'Perfil'} className="w-4 h-4 rounded-full object-cover shrink-0 border border-white/40" />
                ) : (
                  <User className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Perfil do Técnico</span>
              </button>
            </nav>
          )}

          {/* LADO DIREITO: Seletor de 3 Temas, Câmera, Som & Menu */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-auto">
            
            {/* Seletor de 3 Temas Stitch (Escuro Naval | Laboratório Claro | Verde Clínico) */}
            {onChangeTheme && (
              <div className="relative" ref={themeMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowThemeMenu(!showThemeMenu)}
                  className="h-8 sm:h-9 flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 rounded-xl text-xs font-bold bg-surface-container-low hover:bg-surface-container-high text-on-surface border border-outline-variant transition active:scale-95 shrink-0"
                  title={`Tema ativo: ${currentThemeObj.name}. Clique para trocar entre os 3 temas`}
                  aria-label="Selecionar tema"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/40 shadow-xs shrink-0"
                    style={{ backgroundColor: currentThemeObj.preview.primary }}
                  />
                  <Palette className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="hidden md:inline">{currentThemeObj.shortName}</span>
                </button>

                {showThemeMenu && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-surface-container shadow-2xl border border-outline-variant p-2 z-50 text-on-surface animate-in fade-in zoom-in-95 duration-100 space-y-1">
                    <div className="px-2.5 py-1.5 border-b border-outline-variant flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-on-surface-variant">
                        Temas do Sistema (3)
                      </span>
                      <Palette className="w-3.5 h-3.5 text-primary" />
                    </div>
                    {THEME_LIST.map((t) => {
                      const isActive = activeTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onChangeTheme(t.id);
                            setShowThemeMenu(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition ${
                            isActive
                              ? 'bg-primary-container text-on-primary-container border border-primary/40 font-bold'
                              : 'hover:bg-surface-container-high text-on-surface'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-7 h-7 rounded-lg border border-outline-variant flex items-center justify-center shrink-0 shadow-xs"
                              style={{ backgroundColor: t.preview.bg }}
                            >
                              <span
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: t.preview.primary }}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{t.name}</div>
                              <div className="text-[10px] text-on-surface-variant truncate">{t.description}</div>
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Botão Primário: Bipar na Câmera (Sempre visível em todos os tamanhos!) */}
            <button
              onClick={onOpenScanner}
              className="relative h-8 sm:h-9 flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 rounded-xl text-xs font-bold bg-primary hover:opacity-90 text-on-primary shadow-md transition active:scale-95 shrink-0"
              title="Abrir câmera para ler QR Code ou código de barras"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Ler Código</span>
              <span className="sm:hidden">Bipar</span>
              {stagedBadgeCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 bg-amber-400 text-slate-950 font-black text-[10px] rounded-full animate-pulse shadow-xs">
                  {stagedBadgeCount}
                </span>
              )}
            </button>

            {/* Alternador de Sons Hospitalares */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center rounded-xl bg-surface-container-low hover:bg-surface-container-high border border-outline-variant text-on-surface transition shrink-0 active:scale-95"
              title={soundEnabled ? "Desativar sons de bipagem" : "Ativar sons de bipagem"}
              aria-label={soundEnabled ? "Desativar sons" : "Ativar sons"}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <VolumeX className="w-4 h-4 text-on-surface-variant" />
              )}
            </button>

            {/* Botão Rápido Desfazer Alteração Recente / em Massa */}
            {undoCheckpoint && onUndo && (
              <button
                onClick={onUndo}
                className="h-8 sm:h-9 flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 shadow-md shadow-amber-500/25 transition active:scale-95 shrink-0 border border-amber-400"
                title={`Desfazer última alteração: ${undoCheckpoint.actionDesc}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Desfazer</span>
              </button>
            )}

            {/* Menu "Mais Opções" (Dropdown unificado para ferramentas secundárias) */}
            <div className="relative" ref={moreMenuRef}>
              <button
                onClick={() => setShowMoreMenu(!showMoreMenu)}
                className="h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center rounded-xl bg-surface-container-low hover:bg-surface-container-high border border-outline-variant text-on-surface transition shrink-0 active:scale-95"
                title="Mais ferramentas e opções"
                aria-label="Mais opções"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showMoreMenu && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-surface-container shadow-2xl border border-outline-variant py-1.5 z-50 text-on-surface divide-y divide-outline-variant animate-in fade-in zoom-in-95 duration-100 max-h-[85vh] overflow-y-auto">
                  
                  {/* Cabeçalho do Menu com Usuário */}
                  {currentUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        if (onChangeMainTab) onChangeMainTab('perfil');
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-surface-container-high transition block border-b border-outline-variant"
                      title="Abrir Perfil e Configurações"
                    >
                      <div className="flex items-center gap-2.5">
                        {currentUser.avatar && (
                          <img src={currentUser.avatar} alt={currentUser.name || 'Avatar'} className="w-8 h-8 rounded-xl object-cover border border-outline-variant shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-on-surface truncate text-xs">
                              {currentUser.name || 'Operador'}
                            </span>
                            <span className="text-[10px] font-bold text-primary shrink-0">
                              Configurações →
                            </span>
                          </div>
                          <p className="text-[11px] text-on-surface-variant truncate mt-0.5">
                            {currentUser.email || ''}
                          </p>
                        </div>
                      </div>
                    </button>
                  )}

                  {/* Seletor Rápido dos 3 Temas no Menu */}
                  {onChangeTheme && (
                    <div className="px-3 py-2 space-y-1.5">
                      <span className="text-[10px] font-black uppercase tracking-wider text-on-surface-variant block">
                        Tema do Sistema (3 opções)
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {THEME_LIST.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onChangeTheme(t.id)}
                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border transition flex items-center justify-center gap-1 ${
                              activeTheme === t.id
                                ? 'bg-primary text-on-primary border-primary shadow-xs'
                                : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0 border border-white/40"
                              style={{ backgroundColor: t.preview.primary }}
                            />
                            <span className="truncate">{t.shortName}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* PASTAS CATEGORIZADAS DE FERRAMENTAS */}
                  <div className="p-1.5 space-y-1.5">
                    
                    {/* PASTA 1: GERENCIAMENTO */}
                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-slate-50/60 dark:bg-slate-850/60">
                      <button
                        type="button"
                        onClick={() => setOpenMenuFolder(openMenuFolder === 'gerenciamento' ? null : 'gerenciamento')}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition"
                      >
                        <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
                          <Folder className="w-4 h-4 fill-blue-500/20 text-blue-500 shrink-0" />
                          <span>Gerenciamento</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {isMaster ? '5' : '4'}
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openMenuFolder === 'gerenciamento' ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {openMenuFolder === 'gerenciamento' && (
                        <div className="p-1 space-y-0.5 border-t border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-900">
                          {onOpenAddEquipment && (
                            <button
                              onClick={() => {
                                setShowMoreMenu(false);
                                onOpenAddEquipment();
                              }}
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold hover:bg-blue-50 dark:hover:bg-blue-900/30 transition text-blue-600 dark:text-blue-400 rounded-lg text-left"
                            >
                              <PlusCircle className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                              <span>+ Adicionar ao Plano</span>
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setShowMoreMenu(false);
                              if (onOpenTeamModal) onOpenTeamModal('create_user');
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition text-emerald-600 dark:text-emerald-400 rounded-lg text-left"
                          >
                            <UserPlus className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>Criar Novo Login / Usuário</span>
                          </button>

                          <button
                            onClick={() => {
                              setShowMoreMenu(false);
                              if (onOpenTeamModal) onOpenTeamModal('users');
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-700 dark:text-slate-200 rounded-lg text-left"
                          >
                            <Users className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            <span>Gerenciar Equipe</span>
                          </button>

                          <button
                            onClick={() => {
                              setShowMoreMenu(false);
                              if (onOpenHospitalModal) onOpenHospitalModal('list');
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-700 dark:text-slate-200 rounded-lg text-left"
                          >
                            <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span>Gerenciar Hospitais</span>
                          </button>

                          {onCloseActivePlan && (
                            <button
                              onClick={() => {
                                setShowMoreMenu(false);
                                onCloseActivePlan();
                              }}
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 transition text-rose-600 dark:text-rose-400 rounded-lg text-left"
                            >
                              <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span>Encerrar Plano Atual</span>
                            </button>
                          )}

                          {isMaster && (
                            <button
                              onClick={() => {
                                setShowMoreMenu(false);
                                if (onOpenMasterPanel) onOpenMasterPanel();
                              }}
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-amber-600 dark:text-amber-400 rounded-lg text-left"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              <span>Painel Master</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* PASTA 2: ANÁLISES & PLANILHAS */}
                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-slate-50/60 dark:bg-slate-850/60">
                      <button
                        type="button"
                        onClick={() => setOpenMenuFolder(openMenuFolder === 'analises' ? null : 'analises')}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition"
                      >
                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                          <Folder className="w-4 h-4 fill-emerald-500/20 text-emerald-500 shrink-0" />
                          <span>Análises & Planilhas</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {hasData ? '4' : '1'}
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openMenuFolder === 'analises' ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {openMenuFolder === 'analises' && (
                        <div className="p-1 space-y-0.5 border-t border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-900">
                          {onOpenGoogleModal && (
                            <button
                              onClick={() => {
                                setShowMoreMenu(false);
                                onOpenGoogleModal();
                              }}
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-emerald-600 dark:text-emerald-400 rounded-lg text-left"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>Importar Planilha (Arquivo / Colar)</span>
                            </button>
                          )}

                          {hasData && (
                            <>
                              <button
                                onClick={() => {
                                  setShowMoreMenu(false);
                                  if (onOpenMergeModal) onOpenMergeModal();
                                }}
                                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-indigo-600 dark:text-indigo-400 rounded-lg text-left"
                              >
                                <GitMerge className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span>Mesclar Calibrações (XLS/PDF)</span>
                              </button>

                              <button
                                onClick={() => {
                                  setShowMoreMenu(false);
                                  if (onExportExcel) onExportExcel();
                                }}
                                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-700 dark:text-slate-200 rounded-lg text-left"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                <span>Exportar Planilha Excel</span>
                              </button>

                              {onResetData && (
                                <button
                                  onClick={() => {
                                    setShowMoreMenu(false);
                                    onResetData();
                                  }}
                                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition rounded-lg text-left"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                  <span>Limpar / Trocar Planilha</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* PASTA 3: CONFIGURAÇÕES & SISTEMA */}
                    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden bg-slate-50/60 dark:bg-slate-850/60">
                      <button
                        type="button"
                        onClick={() => setOpenMenuFolder(openMenuFolder === 'configuracoes' ? null : 'configuracoes')}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition"
                      >
                        <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
                          <Folder className="w-4 h-4 fill-purple-500/20 text-purple-500 shrink-0" />
                          <span>Configurações & Sistema</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            2
                          </span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${openMenuFolder === 'configuracoes' ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {openMenuFolder === 'configuracoes' && (
                        <div className="p-1 space-y-0.5 border-t border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-900">
                          {onOpenArkmedsSync && (
                            <button
                              onClick={() => {
                                setShowMoreMenu(false);
                                onOpenArkmedsSync();
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40 transition text-teal-600 dark:text-teal-400 rounded-lg text-left"
                            >
                              <div className="flex items-center gap-2">
                                <Database className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                                <span>Sincronizar Arkmeds</span>
                              </div>
                              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-teal-500/20 text-teal-400 border border-teal-500/30">
                                Leitura
                              </span>
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setShowMoreMenu(false);
                              if (onOpenInstall) onOpenInstall();
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition text-emerald-600 dark:text-emerald-400 rounded-lg text-left"
                          >
                            <Smartphone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>Baixar APK Android</span>
                          </button>
                        </div>
                      )}
                    </div>

                  </div>

                  {/* Sair da Conta */}
                  <div className="p-1.5">
                    <button
                      onClick={() => {
                        setShowMoreMenu(false);
                        if (onLogout) onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition text-left"
                    >
                      <LogOut className="w-4 h-4 text-red-500 shrink-0" />
                      <span>Sair da Conta</span>
                    </button>
                  </div>

                </div>
              )}
            </div>



          </div>

        </div>

        {/* ============================================================
            SELETORES DE HOSPITAL E PLANO NO CELULAR (< 640px)
            Grade 50/50 dedicada para não espremer nem sobrepor botões no topo
        ============================================================ */}
        <div className="sm:hidden pb-2.5 pt-0.5 grid grid-cols-2 gap-2">
          {renderHospitalSelector('w-full h-9')}
          {renderPlanSelector('w-full h-9')}
        </div>
      </div>

      {/* ============================================================
          LINHA SECUNDÁRIA (Row 2): Abas no Tablet (Retrato/Paisagem) & Mobile (< 2xl / < 1536px)
          Segmented Bar de Alta Performance sem espremer os seletores acima
      ============================================================ */}
      {onChangeMainTab && (
        <div className="2xl:hidden w-full bg-surface-container-lowest/95 border-t border-outline-variant px-2 sm:px-4 py-1.5">
          <nav 
            ref={mobileNavRef}
            className="w-fit max-w-full mx-auto flex items-center gap-1.5 bg-surface-container-low p-1.5 rounded-2xl border border-outline-variant shadow-xs overflow-x-auto no-scrollbar scroll-smooth touch-pan-x"
          >
            <button
              type="button"
              data-active={activeMainTab === 'conferencia'}
              onClick={() => onChangeMainTab('conferencia')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none active:scale-95 ${
                activeMainTab === 'conferencia'
                  ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-500'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750'
              }`}
              title="Conferência de Bombas e Equipamentos"
            >
              <FileCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Conferência</span>
            </button>

            <button
              type="button"
              data-active={activeMainTab === 'consulta'}
              onClick={() => onChangeMainTab('consulta')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none active:scale-95 ${
                activeMainTab === 'consulta'
                  ? 'bg-cyan-600 text-white shadow-sm ring-1 ring-cyan-500'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750'
              }`}
              title="Consulta de Aparelhos & QR Code Arkmeds"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>Consulta</span>
            </button>

            <button
              type="button"
              data-active={activeMainTab === 'auditoria'}
              onClick={() => onChangeMainTab('auditoria')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none active:scale-95 ${
                activeMainTab === 'auditoria'
                  ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750'
              }`}
              title="Comparar Arkmeds e Espelho da Planilha"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Comparar Arkmeds</span>
            </button>

            <button
              type="button"
              data-active={activeMainTab === 'planejamento'}
              onClick={() => onChangeMainTab('planejamento')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none active:scale-95 ${
                activeMainTab === 'planejamento'
                  ? 'bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-500'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750'
              }`}
              title="Planejamento de Cronogramas e Metas Mensais"
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Planejamento</span>
              {monthlyPlans.length > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black leading-none shrink-0 ${
                  activeMainTab === 'planejamento' 
                    ? 'bg-white/30 text-white' 
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {monthlyPlans.length}
                </span>
              )}
            </button>

            {serviceConfig?.enableCarrinhoDevolucao && (
              <button
                type="button"
                data-active={activeMainTab === 'devolucao'}
                onClick={() => onChangeMainTab('devolucao')}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none active:scale-95 ${
                  activeMainTab === 'devolucao'
                    ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750'
                }`}
                title="Carrinho & Devolução de Equipamentos aos Setores"
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span>Carrinho & Devolução</span>
                {cartBadgeCount > 0 && (
                  <span className="inline-flex items-center justify-center text-[10px] font-black px-1.5 py-0.2 rounded-full bg-emerald-500 text-white shadow-xs shrink-0 animate-pulse">
                    {cartBadgeCount}
                  </span>
                )}
              </button>
            )}

            {onOpenArkmedsSync && (
              <button
                type="button"
                onClick={onOpenArkmedsSync}
                className="py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 active:scale-95"
                title="Sincronizar e Consultar Equipamentos no Arkmeds"
              >
                <Database className="w-3.5 h-3.5 shrink-0 text-teal-500" />
                <span>Arkmeds</span>
                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded-full bg-teal-500/20 text-teal-400 font-bold leading-none shrink-0 border border-teal-500/30">
                  Sync
                </span>
              </button>
            )}

            <button
              type="button"
              data-active={activeMainTab === 'perfil'}
              onClick={() => onChangeMainTab('perfil')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap select-none active:scale-95 ${
                activeMainTab === 'perfil'
                  ? 'bg-purple-600 text-white shadow-sm ring-1 ring-purple-500'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-750'
              }`}
              title="Perfil do Técnico: Dados da Conta e Configurações"
            >
              {currentUser?.avatar ? (
                <img src={currentUser.avatar} alt={currentUser.name || 'Perfil'} className="w-4 h-4 rounded-full object-cover shrink-0 border border-white/40" />
              ) : (
                <User className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Perfil</span>
            </button>
          </nav>
        </div>
      )}

    </header>
  );
}
