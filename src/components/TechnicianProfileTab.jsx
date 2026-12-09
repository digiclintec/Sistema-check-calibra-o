import React, { useState, useEffect, useRef } from 'react';
import ModalityBar from './ModalityBar';
import { MODALITIES } from '../utils/modalities';
import { THEME_LIST } from '../utils/themes';
import { compressProfilePhoto } from '../utils/imageResize';
import { 
  User, 
  Settings, 
  SlidersHorizontal, 
  ShieldCheck, 
  Volume2, 
  VolumeX, 
  Smartphone, 
  LogOut, 
  ArrowLeft, 
  Crown, 
  Sparkles, 
  Building2, 
  Layers, 
  CheckCircle2, 
  Zap, 
  Package, 
  Target, 
  Wrench,
  Radio,
  Check,
  Palette,
  Truck,
  Camera,
  Pencil,
  Save,
  Trash2,
  Mail,
  Phone,
  Briefcase,
  KeyRound,
  Eye,
  EyeOff,
  X,
  AlertCircle
} from 'lucide-react';

export default function TechnicianProfileTab({
  currentUser,
  activeHospital,
  equipments = [],
  activeModality = 'calibracao',
  onChangeModality,
  serviceConfig,
  onOpenServiceConfig,
  onToggleCarrinhoDevolucao = null,
  soundEnabled = true,
  setSoundEnabled,
  onNavigateToConferencia,
  onLogout,
  activeTheme = 'dark-navy',
  onChangeTheme = null,
  onProfileUpdated = null
}) {
  const isMaster = currentUser?.role === 'master';
  const isAdmin = currentUser?.role === 'admin';
  const currentMod = MODALITIES[activeModality] || MODALITIES.calibracao;

  // Estado de edição do próprio perfil (nome, foto, e-mail, telefone, cargo, senha)
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState(currentUser?.name || '');
  const [profileEmail, setProfileEmail] = useState(currentUser?.email || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [profileJobTitle, setProfileJobTitle] = useState(currentUser?.jobTitle || '');
  const [profileAvatar, setProfileAvatar] = useState(currentUser?.avatar || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState(null);
  const avatarFileInputRef = useRef(null);

  useEffect(() => {
    setProfileName(currentUser?.name || '');
    setProfileEmail(currentUser?.email || '');
    setProfilePhone(currentUser?.phone || '');
    setProfileJobTitle(currentUser?.jobTitle || '');
    setProfileAvatar(currentUser?.avatar || '');
  }, [currentUser]);

  const handleSelectPhotoFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileMessage(null);
    try {
      const dataUrl = await compressProfilePhoto(file, 256, 0.84);
      setProfileAvatar(dataUrl);
      setIsEditingProfile(true);
    } catch (err) {
      setProfileMessage({ type: 'error', text: err.message || 'Falha ao carregar imagem.' });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileName.trim()) {
      setProfileMessage({ type: 'error', text: 'Informe o seu nome.' });
      return;
    }
    if (!profileEmail.trim() || !profileEmail.includes('@')) {
      setProfileMessage({ type: 'error', text: 'Informe um e-mail válido.' });
      return;
    }
    if (newPassword.trim() && newPassword.trim().length < 4) {
      setProfileMessage({ type: 'error', text: 'A nova senha deve ter no mínimo 4 caracteres.' });
      return;
    }

    setIsSavingProfile(true);
    setProfileMessage(null);
    try {
      const res = await fetch('/api/profile/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentUser?.id,
          currentEmail: currentUser?.email,
          name: profileName.trim(),
          email: profileEmail.trim(),
          phone: profilePhone.trim(),
          jobTitle: profileJobTitle.trim(),
          avatar: profileAvatar,
          ...(newPassword.trim() ? { currentPassword: currentPassword.trim(), newPassword: newPassword.trim() } : {})
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        if (onProfileUpdated) {
          onProfileUpdated(data.user);
        }
        setCurrentPassword('');
        setNewPassword('');
        setIsEditingProfile(false);
        setProfileMessage({ type: 'success', text: 'Seus dados e foto de perfil foram salvos!' });
      } else {
        setProfileMessage({ type: 'error', text: data.message || 'Erro ao atualizar perfil.' });
      }
    } catch (err) {
      setProfileMessage({ type: 'error', text: 'Erro de conexão com o servidor ao salvar perfil.' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const total = equipments.length;
  const bipados = equipments.filter(e => Boolean(e.checado || e.check_calibracao || e.check_preventiva || e.check_seguranca || e.check_externa)).length;
  const calOk = equipments.filter(e => e.check_calibracao !== undefined ? e.check_calibracao : e.checado).length;
  const prevOk = equipments.filter(e => Boolean(e.check_preventiva)).length;
  const segOk = equipments.filter(e => Boolean(e.check_seguranca)).length;
  const extOk = equipments.filter(e => Boolean(e.check_externa)).length;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4 sm:space-y-6 pb-20 animate-in fade-in duration-200">
      
      {/* Top Header Card com Identificação do Técnico */}
      <div className="bg-surface-container border border-outline-variant rounded-3xl p-4 sm:p-6 shadow-sm relative overflow-hidden">
        {/* Glow de fundo */}
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="relative shrink-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-500 flex items-center justify-center text-white font-black text-xl sm:text-2xl shadow-lg shadow-purple-500/25 border border-white/20 overflow-hidden">
                {profileAvatar || currentUser?.avatar ? (
                  <img
                    src={profileAvatar || currentUser.avatar}
                    alt={currentUser?.name || 'Foto de perfil'}
                    className="w-full h-full object-cover"
                  />
                ) : isMaster ? (
                  <Crown className="w-8 h-8 text-amber-300" />
                ) : (
                  <span>{(currentUser?.name || currentUser?.email || 'T').charAt(0).toUpperCase()}</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => avatarFileInputRef.current?.click()}
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-xl bg-blue-600 hover:bg-blue-500 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-md transition active:scale-95"
                title="Adicionar ou trocar foto do perfil"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>

              <input
                ref={avatarFileInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectPhotoFile}
                className="hidden"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white truncate">
                  {currentUser?.name || 'Técnico de Campo'}
                </h2>
                {isMaster ? (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    Master
                  </span>
                ) : isAdmin ? (
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                    Admin
                  </span>
                ) : (
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                    Operador
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {currentUser?.email || 'digiclintec@gmail.com'}
              </p>

              {(currentUser?.jobTitle || currentUser?.phone) && (
                <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {currentUser?.jobTitle && (
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                      <Briefcase className="w-3 h-3 text-purple-500" />
                      {currentUser.jobTitle}
                    </span>
                  )}
                  {currentUser?.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3 text-emerald-500" />
                      {currentUser.phone}
                    </span>
                  )}
                </div>
              )}

              {activeHospital && (
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 mt-1 font-semibold truncate">
                  <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate">Unidade: {activeHospital.name}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setProfileMessage(null);
                setIsEditingProfile(prev => !prev);
              }}
              className={`py-2.5 px-3.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 transition border active:scale-95 ${
                isEditingProfile
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white border-slate-300 dark:border-slate-700'
                  : 'bg-surface-container-high hover:bg-primary-container text-on-surface border-outline-variant'
              }`}
            >
              {isEditingProfile ? <X className="w-4 h-4" /> : <Pencil className="w-3.5 h-3.5 text-primary" />}
              <span>{isEditingProfile ? 'Fechar Edição' : 'Editar Dados / Foto'}</span>
            </button>

            {/* Botão de Retorno Rápido para a Conferência */}
            {onNavigateToConferencia && (
              <button
                onClick={onNavigateToConferencia}
                className="py-2.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition shadow-md shadow-blue-500/25 active:scale-95 shrink-0"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
                <span>Voltar para Conferência</span>
              </button>
            )}
          </div>
        </div>

        {profileMessage && (
          <div className={`mt-4 p-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 border relative z-10 ${
            profileMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
          }`}>
            <span className="flex items-center gap-1.5">
              {profileMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{profileMessage.text}</span>
            </span>
            <button type="button" onClick={() => setProfileMessage(null)} className="opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Formulário expansível de edição de Nome, Foto, E-mail, Telefone, Cargo e Senha */}
        {isEditingProfile && (
          <form onSubmit={handleSaveProfile} className="mt-4 pt-4 border-t border-outline-variant space-y-4 relative z-10 animate-in fade-in duration-150">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl bg-surface-container-low border border-outline-variant">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-800 border border-outline-variant overflow-hidden flex items-center justify-center text-white font-bold shrink-0">
                  {profileAvatar ? (
                    <img src={profileAvatar} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <span>{(profileName || 'T').charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-extrabold text-on-surface">Foto de Perfil</div>
                  <p className="text-[11px] text-on-surface-variant">
                    Envie da galeria ou tire uma foto na hora (ajuste automático).
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => avatarFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{profileAvatar ? 'Trocar Foto' : 'Adicionar Foto'}</span>
                </button>
                {profileAvatar && (
                  <button
                    type="button"
                    onClick={() => setProfileAvatar('')}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/30 text-xs font-bold flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-on-surface-variant flex items-center gap-1.5 mb-1">
                  <User className="w-3.5 h-3.5 text-primary" />
                  <span>Nome Completo *</span>
                </label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Ex: João da Silva"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface font-semibold focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="font-bold text-on-surface-variant flex items-center gap-1.5 mb-1">
                  <Mail className="w-3.5 h-3.5 text-primary" />
                  <span>E-mail de Acesso *</span>
                </label>
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  placeholder="tecnico@hospital.com.br"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface font-semibold focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="font-bold text-on-surface-variant flex items-center gap-1.5 mb-1">
                  <Briefcase className="w-3.5 h-3.5 text-primary" />
                  <span>Cargo / Registro (opcional)</span>
                </label>
                <input
                  type="text"
                  value={profileJobTitle}
                  onChange={(e) => setProfileJobTitle(e.target.value)}
                  placeholder="Ex: Técnico em Engenharia Clínica"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="font-bold text-on-surface-variant flex items-center gap-1.5 mb-1">
                  <Phone className="w-3.5 h-3.5 text-primary" />
                  <span>Telefone / WhatsApp (opcional)</span>
                </label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="(27) 99999-9999"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="font-bold text-on-surface-variant flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                  <span>Senha Atual (se for trocar a senha)</span>
                </label>
                <div className="relative">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Deixe vazio para manter a senha atual"
                    className="w-full px-3 py-2 pr-9 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords(v => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="font-bold text-on-surface-variant flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Nova Senha (opcional)</span>
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditingProfile(false);
                  setProfileName(currentUser?.name || '');
                  setProfileEmail(currentUser?.email || '');
                  setProfilePhone(currentUser?.phone || '');
                  setProfileJobTitle(currentUser?.jobTitle || '');
                  setProfileAvatar(currentUser?.avatar || '');
                  setCurrentPassword('');
                  setNewPassword('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-on-surface-variant hover:bg-surface-container-high transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingProfile}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingProfile ? 'Salvando...' : 'Salvar Alterações'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* ============================================================
          BLOCO 0: ESCOLHA DO TEMA VISUAL DO SISTEMA (3 TEMAS)
      ============================================================ */}
      {onChangeTheme && (
        <div className="bg-surface-container border border-outline-variant rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-primary-container text-on-primary-container border border-primary/30">
              <Palette className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-headline text-base font-black text-on-surface">
                Aparência e Cores do Sistema (3 Temas)
              </h3>
              <p className="text-xs text-on-surface-variant">
                Toque em um dos 3 visuais abaixo para mudar as cores da tela na hora:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {THEME_LIST.map((t) => {
              const isSelected = activeTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTheme(t.id)}
                  className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between gap-3 active:scale-[0.98] ${
                    isSelected
                      ? 'border-primary ring-2 ring-primary/40 bg-primary-container/30 shadow-md'
                      : 'border-outline-variant bg-surface-container-low hover:border-primary/50'
                  }`}
                >
                  {/* Mini preview visual */}
                  <div
                    className="w-full h-14 rounded-xl p-2 border border-black/10 flex flex-col justify-between overflow-hidden"
                    style={{ backgroundColor: t.preview.bg }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-2 w-12 rounded-full opacity-80" style={{ backgroundColor: t.preview.text }} />
                      <span className="h-3 w-7 rounded-md" style={{ backgroundColor: t.preview.primary }} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-4 flex-1 rounded-md" style={{ backgroundColor: t.preview.surface }} />
                      <div className="h-4 w-6 rounded-md opacity-90" style={{ backgroundColor: t.preview.secondary }} />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs sm:text-sm font-black text-on-surface">{t.name}</div>
                      <div className="text-[11px] text-on-surface-variant">{t.description}</div>
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================
          BLOCO 1: PAINEL DA FRENTE DE TRABALHO / EQUIPE ATIVA
      ============================================================ */}
      <div className="bg-surface-container border border-outline-variant rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                <Target className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Frente de Trabalho Ativa do Técnico
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecione qual equipe você está operando. Suas validações e bipes serão computados nesta modalidade:
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-xs font-black px-3 py-1 rounded-full inline-flex items-center gap-1.5 ${currentMod.badgeClass}`}>
              <span>{currentMod.icon}</span>
              <span>Frente Ativa: {currentMod.name}</span>
            </span>
          </div>
        </div>

        {/* Componente ModalityBar Completo Integrado no Perfil */}
        <ModalityBar
          activeModality={activeModality}
          onChangeModality={onChangeModality}
          equipments={equipments}
          serviceConfig={serviceConfig}
          onOpenServiceConfig={onOpenServiceConfig}
        />
      </div>

      {/* ============================================================
          BLOCO 2: OPÇÕES DE CHECAGEM DOS SERVIÇOS DA PLANILHA
      ============================================================ */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              <SlidersHorizontal className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Opções de Checagem dos Serviços
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure como a planilha valida os equipamentos e quais módulos estão habilitados:
              </p>
            </div>
          </div>

          {onOpenServiceConfig && (
            <button
              onClick={onOpenServiceConfig}
              className="px-3.5 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 border border-slate-300 dark:border-slate-700 transition active:scale-95 shrink-0"
            >
              <Settings className="w-4 h-4 text-blue-500" />
              <span>Configurar Opções de Checagem</span>
            </button>
          )}
        </div>

        {/* Resumo Visual das Opções de Checagem Atuais */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {/* Card do Modo de Bipagem */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Modo de Execução dos Bipes:
            </span>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-black px-2.5 py-1 rounded-xl border flex items-center gap-1.5 ${
                serviceConfig?.executionMode === 'all_at_once'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
              }`}>
                <span>{serviceConfig?.executionMode === 'all_at_once' ? '🔒 Calibração Completa Fixada' : '🎯 Modo: Bipar Separado'}</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {serviceConfig?.executionMode === 'all_at_once'
                ? '1 único bip carimba Calibração Metrológica + Preventiva + TSE juntas. (Apenas Manutenção Externa é separada).'
                : 'Cada equipe bipa e valida sua própria etapa individualmente.'}
            </p>
          </div>

          {/* Card dos Serviços Habilitados */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Modalidades Habilitadas na Planilha:
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                (serviceConfig?.enableCalibracao ?? true)
                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-400 border-transparent opacity-60'
              }`}>
                {(serviceConfig?.enableCalibracao ?? true) ? '✓ Calibração' : '✕ Calibração'}
              </span>

              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                (serviceConfig?.enablePreventiva ?? true)
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-400 border-transparent opacity-60'
              }`}>
                {(serviceConfig?.enablePreventiva ?? true) ? '✓ Preventiva' : '✕ Preventiva'}
              </span>

              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                (serviceConfig?.enableSeguranca ?? true)
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-400 border-transparent opacity-60'
              }`}>
                {(serviceConfig?.enableSeguranca ?? true) ? '✓ TSE Elétrica' : '✕ TSE Elétrica'}
              </span>

              <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg border bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30">
                ✓ Manut. Externa
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Define quais colunas e critérios devem ser atingidos para cada aparelho no hospital.
            </p>
          </div>
        </div>

        {/* Opção direta de ativar ou NÃO ter Carrinho de Devolução */}
        {onToggleCarrinhoDevolucao && (
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className={`p-2 rounded-xl border shrink-0 ${
                serviceConfig?.enableCarrinhoDevolucao
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-slate-200/70 dark:bg-slate-700/60 text-slate-500 border-slate-300 dark:border-slate-600'
              }`}>
                <Truck className="w-4 h-4" />
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    Carrinho de Devolução aos Setores
                  </h4>
                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                    serviceConfig?.enableCarrinhoDevolucao
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}>
                    {serviceConfig?.enableCarrinhoDevolucao ? 'Ativado' : 'Sem Carrinho'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {serviceConfig?.enableCarrinhoDevolucao
                    ? 'A aba e a barra rápida de devolução aos setores estão visíveis.'
                    : 'Operando sem carrinho de devolução (aba e atalhos ocultos).'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleCarrinhoDevolucao(false)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  !serviceConfig?.enableCarrinhoDevolucao
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600'
                }`}
              >
                Sem Carrinho
              </button>
              <button
                type="button"
                onClick={() => onToggleCarrinhoDevolucao(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  serviceConfig?.enableCarrinhoDevolucao
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-600'
                }`}
              >
                Usar Carrinho
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================
          BLOCO 3: PREFERÊNCIAS PESSOAIS DE BIPAGEM E SOM
      ============================================================ */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <Volume2 className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Preferências de Bipagem & Feedback do Coletor
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ajustes de som, voz em português e vibração para a conferência hospitalar:
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Alternador de Som */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                Sons de Bipagem Hospitalar (Modo Silencioso / UTIN & UCINCO)
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Bipes curtos e discretos (&lt;80ms) sem voz falada, adequados para UTIN, UCINCO e leitos com pacientes em repouso.
              </p>
            </div>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2.5 rounded-xl border transition shadow-xs shrink-0 ${
                soundEnabled
                  ? 'bg-emerald-500 text-white border-emerald-400'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-500 border-slate-300 dark:border-slate-600'
              }`}
              title={soundEnabled ? 'Desativar sons' : 'Ativar sons'}
            >
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>

          {/* Sair da Conta */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                Sessão do Técnico
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Encerrar login e desconectar este operador deste celular/computador.
              </p>
            </div>

            {onLogout && (
              <button
                onClick={onLogout}
                className="px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-bold border border-red-500/30 transition active:scale-95 flex items-center gap-1.5 shrink-0"
              >
                <LogOut className="w-4 h-4" />
                <span>Sair</span>
              </button>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
