import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  X,
  Camera,
  RefreshCw,
  RotateCcw,
  Zap,
  Volume2,
  VolumeX,
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  ZoomIn,
  Trash2,
  ListChecks,
  Sparkles,
  Maximize2,
  Minimize2,
  Layers,
  ArrowRight,
  ShieldCheck,
  Crosshair,
  Target,
  ScanLine,
  MapPin,
  GripHorizontal,
  SlidersHorizontal,
  ChevronDown,
  SwitchCamera,
  Columns2,
  Rows2,
  Lock,
  Package,
  Check,
  Plus,
  Pencil,
  Save,
  Eye,
  Tag,
  QrCode
} from 'lucide-react';
import {
  playSuccessSound,
  playBatchConfirmSound,
  playWarningSound,
  playErrorSound,
  playAlreadyCheckedSound,
  playMaintenanceAlertSound,
  triggerHapticAlert
} from '../utils/audio';
import { findBestEquipmentMatches } from '../utils/fuzzyMatch';
import { parseCompositeBarcode } from '../utils/gs1Parser';
import { MODALITIES, isEquipmentChecked, getCheckMeta } from '../utils/modalities';
import { isNativeAndroidApp, scanWithNativeGoogleScanner } from '../utils/nativeBarcodeScanner';
import { detectEquipmentCategory } from '../utils/equipmentCategory';
import { 
  standardizeBarcodeReading, 
  scanIdecFromVideo, 
  extractIdecCandidates, 
  normalizeIdec 
} from '../utils/idecParser';

// Suporte a todos os formatos padrão industriais e hospitalares (2D QR/DataMatrix/Aztec/PDF417 + 1D Code128/Code39/EAN/ITF)
const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.AZTEC,
  Html5QrcodeSupportedFormats.PDF_417,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
];

const PREFERRED_NATIVE_FORMATS = [
  'qr_code',
  'data_matrix',
  'aztec',
  'pdf417',
  'code_128',
  'code_39',
  'code_93',
  'codabar',
  'ean_13',
  'ean_8',
  'itf',
  'upc_a',
  'upc_e'
];

export default function ScannerModal({
  isOpen,
  onClose,
  onScan,
  onBatchCheck,
  equipments = [],
  soundEnabled = true,
  activeModality = 'calibracao',
  onChangeModality,
  serviceConfig = null,
  onOpenAddEquipment = null,
  activeHospitalId = '',
  activePlanId = '',
  scannerMode = 'bipagem',
  onConsultScan = null,
  onNavigateToConsulta = null
}) {
  const [cameras, setCameras] = useState([]);
  const [selectedCamera, setSelectedCamera] = useState('');
  const [showLensPicker, setShowLensPicker] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [hasZoom, setHasZoom] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1.0); // Padrão 1.0x (Nativo sem distorção digital)
  const [zoomCaps, setZoomCaps] = useState(null); // Capacidades de zoom óptico { min, max, step }
  const [activeLensLabel, setActiveLensLabel] = useState('🎯 50MP Principal');
  const [viewMode, setViewMode] = useState('split'); // 'split' | 'full_camera'
  const [scanProfile, setScanProfile] = useState('auto'); // 'auto' | 'qr' | '1d'
  const [isCapturingHd, setIsCapturingHd] = useState(false);
  const [isReadingIdec, setIsReadingIdec] = useState(false);
  const [idecReadStatus, setIdecReadStatus] = useState('');

  // Helper para identificar lente ultra-wide (0.5x / grande angular afastada)
  const isUltraWideLens = (label) => {
    const l = (label || '').toLowerCase();
    return l.includes('ultra') || l.includes('super') || l.includes('0.5') || l.includes('0,5') || l.includes('ultrawide') || l.includes('wide-angle');
  };

  // Helper para identificar lente Principal
  const isMainAutofocusLens = (label) => {
    const l = (label || '').toLowerCase();
    return l.includes('main') || l.includes('principal') || l.includes('primary');
  };

  const isTelephotoLens = (label) => {
    const l = (label || '').toLowerCase();
    return l.includes('tele') || l.includes('zoom') || l.includes('3x') || l.includes('5x');
  };

  const isFrontCamera = (label) => {
    const l = (label || '').toLowerCase();
    return l.includes('front') || l.includes('user') || l.includes('frontal') || l.includes('selfie') || l.includes('facing front') || l.includes('camera2 1');
  };

  // Algoritmo padronizado de seleção da Câmera Principal Traseira (Samsung S20, A55 5G, Motorola, Xiaomi, etc.)
  const selectBestRearAutofocusCamera = (allCameras) => {
    if (!allCameras || allCameras.length === 0) return null;

    const normalized = allCameras.map((c, i) => ({
      id: c.deviceId || c.id || `cam-${i}`,
      deviceId: c.deviceId || c.id || `cam-${i}`,
      label: c.label || ''
    }));

    const rearCameras = normalized.filter(c => !isFrontCamera(c.label));

    if (rearCameras.length === 0) {
      return normalized[0];
    }
    if (rearCameras.length === 1) {
      return rearCameras[0];
    }

    // 1. Prioriza sensor explicitamente marcado como 'main', 'principal' ou 'primary'
    const labeledMain = rearCameras.find(c => isMainAutofocusLens(c.label));
    if (labeledMain) {
      return labeledMain;
    }

    // 2. Descarta lentes conhecidas como ultra-wide (0.5x) ou telephoto
    const nonUltra = rearCameras.filter(c => !isUltraWideLens(c.label) && !isTelephotoLens(c.label));
    if (nonUltra.length > 0) {
      // Padrão Android HAL: a primeira câmera traseira (Camera 0) é a câmera principal do aparelho
      return nonUltra[0];
    }

    return rearCameras[0];
  };

  // Rótulos inteligentes e amigáveis para cada lente de hardware do aparelho
  const getFriendlyCameraLabel = (camera, index, total) => {
    if (!camera) return `Lente ${index + 1}`;
    const raw = (camera.label || '').toLowerCase();

    if (isFrontCamera(raw)) {
      return `🤳 Lente Frontal (${index + 1})`;
    }

    const rearList = (cameras || []).filter(c => !isFrontCamera(c.label));

    if (isMainAutofocusLens(raw, index, rearList)) {
      return `🎯 50MP Principal (Foco Próximo)`;
    }
    if (isUltraWideLens(raw, index, rearList)) {
      return `📐 Ultra-Wide 0.5x [Visão Ampla / Sem Foco de Perto]`;
    }
    if (isTelephotoLens(raw)) {
      return `🔭 Telefoto Óptica (${index + 1})`;
    }
    if (raw.includes('macro') || raw.includes('depth')) {
      return `🔍 Macro (${index + 1})`;
    }

    const backIndex = rearList.findIndex(c => (c.id === camera.id || c.deviceId === camera.deviceId));
    if (backIndex === 0 && rearList.length > 1) {
      return `📐 Ultra-Wide 0.5x (${index + 1})`;
    } else if (backIndex === 1) {
      return `🎯 50MP Principal (${index + 1})`;
    }
    return `📷 Lente ${index + 1} (${camera.label || 'Traseira'})`;
  };

  const getShortLensName = (camera, index) => {
    if (!camera) return `Lente ${index + 1}`;
    const raw = (camera.label || '').toLowerCase();
    if (isFrontCamera(raw)) return '🤳 Frontal';

    const rearList = (cameras || []).filter(c => !isFrontCamera(c.label));

    if (isMainAutofocusLens(raw, index, rearList)) {
      return '🎯 50MP Principal';
    }
    if (isUltraWideLens(raw, index, rearList)) {
      return '📐 0.5x Wide';
    }
    if (isTelephotoLens(raw)) {
      return '🔭 Telefoto';
    }
    if (raw.includes('macro')) {
      return '🔍 Macro';
    }

    const backIndex = rearList.findIndex(c => (c.id === camera.id || c.deviceId === camera.deviceId));
    if (backIndex === 0 && rearList.length > 1) {
      return '📐 0.5x Wide';
    }
    if (backIndex === 1) {
      return '🎯 50MP Principal';
    }
    return `📷 Lente ${index + 1}`;
  };

  // Presets de lentes ópticas do smartphone (padrão 1.0x nativo sem distorção digital)
  const opticalPresets = useMemo(() => {
    const minZ = zoomCaps?.min ?? 1;
    const maxZ = zoomCaps?.max ?? 8;

    return [
      { label: '1.0x', fullName: '1.0x Nítida (50MP Nativo)', value: 1.0, icon: '🎯' },
      { label: '1.5x', fullName: '1.5x Foco Próximo', value: Math.min(1.5, maxZ), icon: '🔍' },
      { label: '2.0x', fullName: '2.0x Telefoto', value: Math.min(2.0, maxZ), icon: '🔭' },
    ];
  }, [zoomCaps]);

  const rearCamerasList = useMemo(() => {
    return (cameras || []).filter(c => !isFrontCamera(c.label));
  }, [cameras]);

  // Rótulo da lente ativa exibido no botão flutuante principal
  const currentLensDisplay = useMemo(() => {
    if (rearCamerasList.length > 1) {
      const idx = rearCamerasList.findIndex(c => (c.id === selectedCamera || c.deviceId === selectedCamera));
      const pos = idx >= 0 ? idx + 1 : 1;
      return `🔄 Lente ${pos} de ${rearCamerasList.length}`;
    }
    return '🎯 50MP Principal';
  }, [rearCamerasList, selectedCamera]);

  // Alternar rapidamente entre as lentes traseiras físicas do aparelho
  const handleToggleRearCamera = async () => {
    if (rearCamerasList.length <= 1 || isStartingRef.current) return;
    const currentIndex = rearCamerasList.findIndex(c => c.id === selectedCamera || c.deviceId === selectedCamera);
    const nextIndex = (currentIndex + 1) % rearCamerasList.length;
    const nextCam = rearCamerasList[nextIndex];

    if (nextCam) {
      setFocusFeedbackText(`🔄 Ativando Lente ${nextIndex + 1}...`);
      await handleCameraChange(nextCam.id);
    }
  };

  // Modalidades padrão completas configuradas para o hospital (Calibração + Preventiva + Segurança Elétrica)
  // Conforme solicitação do usuário: Fixado em Calibração Completa (todas as etapas juntas)
  const configuredStandardModalities = useMemo(() => {
    const mods = [];
    if (!serviceConfig || serviceConfig.enableCalibracao !== false) mods.push('calibracao');
    if (!serviceConfig || serviceConfig.enablePreventiva !== false) mods.push('preventiva');
    if (!serviceConfig || serviceConfig.enableSeguranca !== false) mods.push('seguranca');
    return mods.length > 0 ? mods : ['calibracao', 'preventiva', 'seguranca'];
  }, [serviceConfig]);

  // Modalidades ativas para bipar: Inicia em Manutenção Externa se activeModality for externa, senão no pacote completo
  const [selectedModalities, setSelectedModalities] = useState(() => {
    if (activeModality === 'externa' || activeModality === 'manutencao_externa') {
      return ['externa'];
    }
    return configuredStandardModalities;
  });

  // Sincroniza se a modalidade mudar pelo componente pai
  useEffect(() => {
    if (activeModality === 'externa' || activeModality === 'manutencao_externa') {
      setSelectedModalities(['externa']);
    } else {
      setSelectedModalities(configuredStandardModalities);
    }
  }, [activeModality, configuredStandardModalities]);

  const isExternalMode = selectedModalities.length === 1 && (selectedModalities[0] === 'externa' || selectedModalities[0] === 'manutencao_externa');

  const handleSelectStandardComplete = () => {
    setSelectedModalities(configuredStandardModalities);
  };

  const handleSelectExternalMaintenance = () => {
    setSelectedModalities(['externa']);
  };

  // Altura customizável e arrastável: Câmera vs Lista de Bombas
  // cameraHeightPercent: Padrão mobile 30% para priorizar a visualização imediata da lista de bombas bipadas
  const [cameraHeightPercent, setCameraHeightPercent] = useState(30);
  // Layout no Tablet (Tela dividida Lado a Lado ou Empilhada)
  const [isTabletSplit, setIsTabletSplit] = useState(true);
  const [isDraggingDivider, setIsDraggingDivider] = useState(false);
  const containerRef = useRef(null);
  const dragStartYRef = useRef(0);
  const dragStartPercentRef = useRef(48);

  // Manipulador de arraste via mouse no divisor
  const handleDividerMouseDown = (e) => {
    e.preventDefault();
    setIsDraggingDivider(true);
    dragStartYRef.current = e.clientY;
    dragStartPercentRef.current = cameraHeightPercent;

    const onMouseMove = (moveEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const deltaY = moveEvent.clientY - dragStartYRef.current;
      const deltaPercent = (deltaY / rect.height) * 100;
      let newPercent = dragStartPercentRef.current + deltaPercent;
      newPercent = Math.max(18, Math.min(75, newPercent));
      setCameraHeightPercent(newPercent);
    };

    const onMouseUp = () => {
      setIsDraggingDivider(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Manipulador de arraste via toque (touchscreen / celular) no divisor
  const handleDividerTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    setIsDraggingDivider(true);
    dragStartYRef.current = e.touches[0].clientY;
    dragStartPercentRef.current = cameraHeightPercent;

    const onTouchMove = (moveEvent) => {
      if (!containerRef.current || moveEvent.touches.length !== 1) return;
      const rect = containerRef.current.getBoundingClientRect();
      const deltaY = moveEvent.touches[0].clientY - dragStartYRef.current;
      const deltaPercent = (deltaY / rect.height) * 100;
      let newPercent = dragStartPercentRef.current + deltaPercent;
      newPercent = Math.max(18, Math.min(75, newPercent));
      setCameraHeightPercent(newPercent);
    };

    const onTouchEnd = () => {
      setIsDraggingDivider(false);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };

    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
  };

  // Funções de alternar / definir exatamente os tipos a bipar
  const handleToggleModality = (modKey) => {
    setSelectedModalities(prev => {
      if (prev.includes(modKey)) {
        if (prev.length === 1) return prev; // Mantém ao menos uma modalidade ativa
        return prev.filter(m => m !== modKey);
      } else {
        return [...prev, modKey];
      }
    });
  };

  const handleSetExactModalities = (mods) => {
    setSelectedModalities(mods);
  };

  // Feedback visual do toque para focar (Tap to Focus)
  const [focusRing, setFocusRing] = useState({ x: 0, y: 0, visible: false, status: 'idle' });
  const [focusFeedbackText, setFocusFeedbackText] = useState('');

  // Modo de operação: 'batch' (Fila de conferência) ou 'instant' (Check 1 por 1)
  const [mode, setMode] = useState('batch');

  // Alvo de busca no código de barras: 'all' (automático) | 'idec' (somente IDEC / Tag) | 'serie' (somente Série)
  const [searchTarget, setSearchTarget] = useState('all');

  // Chaves de persistência no cache (localStorage) isoladas por hospital e plano
  const planKey = `${activeHospitalId || 'default'}_${activePlanId || 'default'}`;
  const STORAGE_STAGED_KEY = `calibracheck_staged_scanner_${planKey}`;
  const STORAGE_BATCH_SECTOR_KEY = `calibracheck_batch_sector_${planKey}`;

  // Fila de equipamentos bipados aguardando confirmação (Carrega do cache automaticamente)
  const [stagedItems, setStagedItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_STAGED_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return [];
  });

  // Feedback do último item bipado
  const [lastScannedFeedback, setLastScannedFeedback] = useState(null);

  // Setor de retirada padrão do lote (Carrega do cache automaticamente)
  const [batchSector, setBatchSector] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_BATCH_SECTOR_KEY) || '';
    } catch (e) {
      return '';
    }
  });
  const [editingSectorItemId, setEditingSectorItemId] = useState(null);
  const [customSectorInput, setCustomSectorInput] = useState('');

  // Sincroniza fila com localStorage a cada bipagem ou alteração
  useEffect(() => {
    try {
      if (stagedItems.length > 0) {
        localStorage.setItem(STORAGE_STAGED_KEY, JSON.stringify(stagedItems));
      } else {
        localStorage.removeItem(STORAGE_STAGED_KEY);
      }
    } catch (e) {}
  }, [stagedItems, STORAGE_STAGED_KEY]);

  // Sincroniza setor do lote com localStorage
  useEffect(() => {
    try {
      if (batchSector) {
        localStorage.setItem(STORAGE_BATCH_SECTOR_KEY, batchSector);
      } else {
        localStorage.removeItem(STORAGE_BATCH_SECTOR_KEY);
      }
    } catch (e) {}
  }, [batchSector, STORAGE_BATCH_SECTOR_KEY]);

  // Recarrega fila caso mude de plano ou hospital
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_STAGED_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setStagedItems(parsed);
      } else {
        setStagedItems([]);
      }
      const savedSector = localStorage.getItem(STORAGE_BATCH_SECTOR_KEY);
      setBatchSector(savedSector || '');
    } catch (e) {}
  }, [STORAGE_STAGED_KEY, STORAGE_BATCH_SECTOR_KEY]);

  // Blindagem contra recarregamento acidental (pull-to-refresh ou F5) com itens na fila
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (stagedItems.length > 0) {
        e.preventDefault();
        e.returnValue = 'Existem bombas bipadas na fila do scanner ainda não confirmadas. Deseja realmente sair?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [stagedItems.length]);

  // Setores disponíveis sugeridos a partir da planilha
  const availableSectors = useMemo(() => {
    const set = new Set();
    equipments.forEach(e => {
      if (e.setor && e.setor !== 'Geral') set.add(e.setor);
      if (e.setor_retirada && e.setor_retirada !== 'Geral') set.add(e.setor_retirada);
    });
    return Array.from(set).sort();
  }, [equipments]);

  const html5QrCodeRef = useRef(null);
  const viewfinderRef = useRef(null);
  const focusTimeoutRef = useRef(null);
  const lastCodeRef = useRef('');
  const lastTimeRef = useRef(0);

  // Detector nativo de código de barras (Google Play Services / Android ML Kit)
  const nativeDetectorActiveRef = useRef(false);
  const nativeDetectorRafRef = useRef(null);
  const isStartingRef = useRef(false);
  const equipmentsRef = useRef(equipments);
  const searchTargetRef = useRef('all');
  const scanProfileRef = useRef(scanProfile);
  const handleDecodedRef = useRef(null);

  useEffect(() => {
    equipmentsRef.current = equipments;
  }, [equipments]);

  useEffect(() => {
    searchTargetRef.current = searchTarget;
  }, [searchTarget]);

  useEffect(() => {
    scanProfileRef.current = scanProfile;
  }, [scanProfile]);

  /**
   * Classifica e escolhe o melhor código quando múltiplos códigos de barras/QR
   * aparecem no mesmo quadro (ex: etiqueta Philips com REF, SN, UDI DataMatrix e KC juntos)
   */
  const pickBestDetectedCode = (barcodesList) => {
    if (!barcodesList || barcodesList.length === 0) return null;
    const valid = barcodesList.filter(b => b && b.rawValue && String(b.rawValue).trim().length >= 2);
    if (valid.length === 0) return null;
    if (valid.length === 1) return valid[0].rawValue;

    const eqList = equipmentsRef.current || [];
    const targetMode = searchTargetRef.current || 'all';

    let bestItem = valid[0];
    let bestScore = -9999;

    for (const b of valid) {
      const raw = String(b.rawValue).trim();
      const std = standardizeBarcodeReading(raw, eqList);
      const fmt = String(b.format || '').toLowerCase();
      let score = 0;

      // 1. Maior prioridade: corresponde a um equipamento cadastrado no plano
      const matches = findBestEquipmentMatches(std, eqList, targetMode);
      if (matches && matches.length > 0) {
        score += 2000 + (matches[0].confidence || 0);
      }

      // 2. QR Code (Arkmeds) e DataMatrix (UDI) têm prioridade sobre códigos REF curtos
      if (fmt === 'qr_code' || fmt === 'data_matrix' || fmt === 'aztec') {
        score += 500;
      }

      // 3. Código GS1 composto ou URL Arkmeds
      if (raw.includes('/qr_code/') || raw.includes('arkmeds.com')) {
        score += 450;
      } else {
        const parsed = parseCompositeBarcode(raw);
        if (parsed.isGS1 && parsed.serialNumber) score += 400;
        else if (parsed.serialNumber) score += 200;
      }

      // 4. Penaliza códigos muito curtos (geralmente REF ou Service#) quando há códigos maiores na etiqueta
      if (/^\d{3,6}$/.test(std)) {
        score -= 150;
      }

      if (score > bestScore) {
        bestScore = score;
        bestItem = b;
      }
    }

    return bestItem.rawValue;
  };

  // Inicializa câmera ao abrir o modal com descoberta inteligente de hardware
  useEffect(() => {
    if (!isOpen) {
      stopScanner();
      return;
    }

    let isMounted = true;
    setCameraError('');
    setLastScannedFeedback(null);
    setFocusRing({ x: 0, y: 0, visible: false, status: 'idle' });
    setZoomLevel(1.0);

    const initCamerasAndStart = async () => {
      try {
        let savedCam = null;
        try {
          savedCam = localStorage.getItem('calibracheck_preferred_camera_v2');
        } catch (e) { }

        // 1. Enumera e descobre todas as lentes físicas do smartphone
        let detected = [];
        try {
          detected = await Html5Qrcode.getCameras();
        } catch (e) {
          if (navigator.mediaDevices?.enumerateDevices) {
            const rawDevs = await navigator.mediaDevices.enumerateDevices();
            detected = rawDevs.filter(d => d.kind === 'videoinput');
          }
        }

        if (!isMounted) return;

        const normalized = (detected || []).map((c, i) => ({
          id: c.id || c.deviceId || `cam-${i}`,
          deviceId: c.id || c.deviceId || `cam-${i}`,
          label: c.label || ''
        }));

        if (normalized.length > 0) {
          setCameras(normalized);
        }

        // 2. Seleciona inteligentemente a Lente Principal 50MP com Autofoco de Perto (ignora a Ultra-Wide fixa)
        let targetCam = null;
        if (savedCam) {
          targetCam = normalized.find(c => c.id === savedCam || c.deviceId === savedCam);
        }
        if (!targetCam) {
          targetCam = selectBestRearAutofocusCamera(normalized);
        }

        const targetId = targetCam ? targetCam.id : null;

        if (targetId) {
          setSelectedCamera(targetId);
          await startScanner(targetId);
        } else {
          await startScanner(null);
        }
      } catch (err) {
        console.warn('Erro ao inicializar câmeras no startup:', err);
        if (isMounted) {
          await startScanner(null);
        }
      }
    };

    initCamerasAndStart();

    return () => {
      isMounted = false;
      stopScanner();
    };
  }, [isOpen]);

  const startScanner = async (cameraId, retryCount = 0) => {
    if (isStartingRef.current && retryCount === 0) return;
    isStartingRef.current = true;
    setIsCameraStarting(true);
    setCameraError('');

    await stopScanner(true);

    // Pausa preventiva de 120ms para liberação completa do hardware da câmera no mobile
    await new Promise(r => setTimeout(r, 120));

    // Garante que o elemento DOM do visualizador já está presente
    for (let i = 0; i < 8; i++) {
      if (document.getElementById('barcode-reader-box')) break;
      await new Promise(r => setTimeout(r, 50));
    }

    try {
      const html5QrCode = new Html5Qrcode('barcode-reader-box', {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true, // Hardware scanner nativo no Android/iOS
        }
      });
      html5QrCodeRef.current = html5QrCode;

      // Restrições de vídeo com TROCA FÍSICA GARANTIDA no Android Camera2 (Samsung, Motorola, Xiaomi):
      // Full HD 1080p nativo no sensor de 50MP para máxima nitidez de números e barras de perto
      let videoConstraints;
      if (cameraId) {
        if (retryCount === 0) {
          videoConstraints = {
            deviceId: { exact: cameraId },
            width: { ideal: 1920, min: 1280 },
            height: { ideal: 1080, min: 720 },
            frameRate: { ideal: 30, max: 60 }
          };
        } else if (retryCount === 1) {
          videoConstraints = {
            deviceId: { exact: cameraId }
          };
        } else {
          videoConstraints = {
            deviceId: cameraId,
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          };
        }
      } else {
        videoConstraints = {
          facingMode: "environment",
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          frameRate: { ideal: 30, max: 60 }
        };
      }

      const config = {
        fps: 30, // 30 FPS para leitura instantânea e sem lag
        videoConstraints: videoConstraints,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const profile = scanProfileRef.current;
          const safeMaxW = Math.max(160, viewfinderWidth - 16);
          const safeMaxH = Math.max(110, viewfinderHeight - 16);
          if (profile === 'qr') {
            // Caixa quadrada centralizada para QR Code / DataMatrix UDI
            const side = Math.min(safeMaxW, safeMaxH, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.85));
            const finalSide = Math.max(110, side);
            return { width: finalSide, height: finalSide };
          }
          // Ampla área cobrindo até 92% da largura útil sem cortar códigos 1D longos nem exceder o container
          const width = Math.min(safeMaxW, Math.max(200, Math.floor(viewfinderWidth * 0.92)));
          const height = Math.min(safeMaxH, Math.max(110, Math.floor(viewfinderHeight * 0.84)));
          return { width, height };
        },
        disableFlip: false,
      };

      // Configuração exata para o Html5Qrcode respeitar a lente física solicitada
      const cameraConfig = cameraId
        ? { deviceId: { exact: cameraId } }
        : { facingMode: "environment" };

      await html5QrCode.start(
        cameraConfig,
        config,
        (decodedText) => {
          if (handleDecodedRef.current) {
            handleDecodedRef.current(decodedText);
          } else {
            handleDecoded(decodedText);
          }
        },
        () => {
          // Quadros sem código, fluxo contínuo silencioso
        }
      );

      setScanning(true);
      setIsCameraStarting(false);
      setCameraError('');
      isStartingRef.current = false;

      // Atualiza e normaliza lista de câmeras conectadas
      try {
        let devs = [];
        try {
          devs = await Html5Qrcode.getCameras();
        } catch (e) {
          if (navigator.mediaDevices?.enumerateDevices) {
            const r = await navigator.mediaDevices.enumerateDevices();
            devs = r.filter(d => d.kind === 'videoinput');
          }
        }
        if (devs && devs.length > 0) {
          const normalized = devs.map((c, i) => ({
            id: c.id || c.deviceId || `cam-${i}`,
            deviceId: c.id || c.deviceId || `cam-${i}`,
            label: c.label || ''
          }));
          setCameras(normalized);
          if (cameraId) {
            setSelectedCamera(cameraId);
          } else {
            const best = selectBestRearAutofocusCamera(normalized);
            if (best) setSelectedCamera(best.id);
          }
        }
      } catch (e) { }

      // ESTRUTURA GOOGLE ML KIT (Android Chrome / Google Play Services Engine):
      // Leitura automática contínua em tempo real com suporte a múltiplos formatos (QR, DataMatrix UDI, Code128, etc.)
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          let supportedFormats = ['qr_code', 'data_matrix', 'code_128', 'code_39', 'ean_13'];
          if (typeof window.BarcodeDetector.getSupportedFormats === 'function') {
            const avail = await window.BarcodeDetector.getSupportedFormats();
            const filtered = PREFERRED_NATIVE_FORMATS.filter(f => avail.includes(f));
            if (filtered.length > 0) supportedFormats = filtered;
          }

          const nativeDetector = new window.BarcodeDetector({ formats: supportedFormats });

          nativeDetectorActiveRef.current = true;
          let isNativeDetecting = false;
          let frameTick = 0;

          const runNativeLoop = async () => {
            if (!nativeDetectorActiveRef.current) return;
            if (!isNativeDetecting) {
              const videoEl = document.querySelector('#barcode-reader-box video');
              if (videoEl && videoEl.readyState >= 2 && !videoEl.paused) {
                isNativeDetecting = true;
                frameTick++;
                try {
                  // 1. Detecção nativa ultra-rápida no quadro completo
                  let barcodes = await nativeDetector.detect(videoEl);

                  // 2. Se não detectou no quadro todo (ex: DataMatrix UDI pequeno ou QR distante),
                  //    tenta recorte central ampliado adaptado ao perfil ativo (2D quadrado ou 1D amplo)
                  const vw = videoEl.videoWidth;
                  const vh = videoEl.videoHeight;
                  if ((!barcodes || barcodes.length === 0) && vw > 360 && vh > 240) {
                    try {
                      const isQrFocus = scanProfileRef.current === 'qr' || (frameTick % 2 === 0);
                      const cropW = isQrFocus ? Math.round(Math.min(vw, vh) * 0.72) : Math.round(vw * 0.85);
                      const cropH = isQrFocus ? Math.round(Math.min(vw, vh) * 0.72) : Math.round(vh * 0.55);
                      const cropX = Math.max(0, Math.round((vw - cropW) / 2));
                      const cropY = Math.max(0, Math.round((vh - cropH) / 2));
                      const roiBitmap = await createImageBitmap(videoEl, cropX, cropY, cropW, cropH);
                      barcodes = await nativeDetector.detect(roiBitmap);
                      roiBitmap.close();
                    } catch (cropErr) { }
                  }

                  if (barcodes && barcodes.length > 0) {
                    const bestRaw = pickBestDetectedCode(barcodes);
                    if (bestRaw) {
                      if (handleDecodedRef.current) {
                        handleDecodedRef.current(bestRaw);
                      } else {
                        handleDecoded(bestRaw);
                      }
                    }
                  }
                } catch (e) {
                } finally {
                  isNativeDetecting = false;
                }
              }
            }
            if (nativeDetectorActiveRef.current) {
              nativeDetectorRafRef.current = requestAnimationFrame(runNativeLoop);
            }
          };

          nativeDetectorRafRef.current = requestAnimationFrame(runNativeLoop);
        } catch (e) {
          console.warn('BarcodeDetector nativo não pôde ser ativado:', e);
        }
      }

      // Ativa foco contínuo e calibração de lente óptica
      setTimeout(() => {
        setupTrackFocusAndQuality();
        applyHardwareFocus(0.5, 0.5);
      }, 350);

      // Verifica capacidades de lanterna e zoom óptico/digital
      try {
        const track = html5QrCode.getRunningTrackCameraCapabilities();
        if (track) {
          if (track.torchFeature?.().isSupported()) setHasTorch(true);
          if (track.zoomFeature?.().isSupported()) setHasZoom(true);
        }
      } catch (e) {
        try {
          const cap = html5QrCode.getRunningTrackCapabilities();
          if (cap && 'torch' in cap) setHasTorch(true);
          if (cap && 'zoom' in cap) setHasZoom(true);
        } catch (err) { }
      }

    } catch (err) {
      console.warn(`Tentativa ${retryCount + 1} ao iniciar câmera:`, err);

      // Fallback em cascata inteligente mantendo estritamente a lente física selecionada
      if (retryCount < 2 && cameraId) {
        const delay = (retryCount + 1) * 150;
        console.log(`Tentando fallback tier ${retryCount + 2} para câmera ${cameraId}...`);
        await new Promise(r => setTimeout(r, delay));
        return startScanner(cameraId, retryCount + 1);
      } else if (retryCount < 2) {
        const delay = 200;
        await new Promise(r => setTimeout(r, delay));
        return startScanner(null, retryCount + 1);
      }

      isStartingRef.current = false;
      setIsCameraStarting(false);
      setScanning(false);
      setCameraError(
        'Não foi possível ativar a lente física selecionada. O sensor pode estar em uso ou não ser suportado. Tente outra lente física da lista.'
      );
    }
  };

  // Calibração e ativação do Autofoco Contínuo e Foco de Perto (50MP Nativo)
  const setupTrackFocusAndQuality = async () => {
    try {
      const videoEl = document.querySelector('#barcode-reader-box video');
      const stream = videoEl?.srcObject;
      const track = stream?.getVideoTracks()?.[0];
      if (!track) return;

      const caps = track.getCapabilities ? track.getCapabilities() : {};
      const settings = track.getSettings ? track.getSettings() : {};
      console.log('[Camera] Resolução ativa:', settings.width, 'x', settings.height, 'Capabilities:', caps);

      // Armazena capacidades de zoom do hardware
      if (caps.zoom) {
        setZoomCaps(caps.zoom);
        setHasZoom(true);
      }
      if (caps.torch) {
        setHasTorch(true);
      }

      // GARANTE IMAGEM NATIVA 1.0x SEM QUALQUER ZOOM DIGITAL ARTIFICIAL
      if (videoEl) {
        videoEl.style.transform = 'none';
      }
      setZoomLevel(1.0);

      const advanced = [];

      // 1. Verificação inteligente de autofoco: se a lente aberta for fixa/ultra-wide sem autofoco
      // e houver outra câmera traseira disponível, alterna automaticamente para a lente com autofoco!
      const hasAF = caps.focusMode && (caps.focusMode.includes('continuous') || caps.focusMode.includes('single-shot'));
      const rearCams = (cameras || []).filter(c => !isFrontCamera(c.label));
      if (!hasAF && caps.focusMode && caps.focusMode.length > 0 && rearCams.length > 1) {
        const altCam = rearCams.find(c => c.id !== selectedCamera && c.deviceId !== selectedCamera);
        if (altCam) {
          console.log('[Camera] Lente sem motor de autofoco detectada. Alternando para a lente principal:', altCam.label);
          handleCameraChange(altCam.id);
          return;
        }
      }

      // 2. Autofoco contínuo no hardware da lente principal
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        advanced.push({ focusMode: 'continuous' });
      }

      // 2. Exposição contínua
      if (caps.exposureMode && caps.exposureMode.includes('continuous')) {
        advanced.push({ exposureMode: 'continuous' });
      }

      // 3. Balanço de branco contínuo
      if (caps.whiteBalanceMode && caps.whiteBalanceMode.includes('continuous')) {
        advanced.push({ whiteBalanceMode: 'continuous' });
      }

      // 4. MODO MACRO / FOCO DE PERTO (5-15cm): se o driver suportar distância mínima de foco
      if (caps.focusDistance) {
        const macroDist = caps.focusDistance.min ?? 0.1;
        advanced.push({ focusDistance: macroDist });
      }

      if (advanced.length > 0) {
        try {
          await track.applyConstraints({ advanced });
          console.log('[Camera] Autofoco contínuo e modo macro de perto calibrados.');
        } catch (e) {
          console.warn('[Camera] Falha ao aplicar constraints avançadas no track:', e);
        }
      }
    } catch (err) {
      console.warn('[Camera] Erro na calibração inicial do track:', err);
    }
  };

  const stopScanner = async (keepStartingState = false) => {
    nativeDetectorActiveRef.current = false;
    if (nativeDetectorRafRef.current) {
      cancelAnimationFrame(nativeDetectorRafRef.current);
      nativeDetectorRafRef.current = null;
    }

    // Para explicitamente todas as tracks do elemento de vídeo para liberar hardware
    try {
      const videoEl = document.querySelector('#barcode-reader-box video');
      if (videoEl && videoEl.srcObject) {
        videoEl.srcObject.getTracks().forEach(track => {
          try { track.stop(); } catch (e) { }
        });
        videoEl.srcObject = null;
      }
    } catch (e) { }

    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        await html5QrCodeRef.current.clear();
      } catch (e) { }
      html5QrCodeRef.current = null;
    }
    setScanning(false);
    if (!keepStartingState) {
      setIsCameraStarting(false);
    }
    setTorchOn(false);
  };

  // Função central para forçar o foco de hardware da câmera (Macro / Close-up)
  const applyHardwareFocus = async (relX, relY) => {
    try {
      const videoEl = document.querySelector('#barcode-reader-box video');
      const stream = videoEl?.srcObject;
      const track = stream?.getVideoTracks()?.[0];

      if (track) {
        const caps = track.getCapabilities ? track.getCapabilities() : {};

        // 1. Ponto de interesse do foco (onde o técnico tocou na tela)
        if (relX !== undefined && relY !== undefined && caps.pointsOfInterest) {
          try {
            await track.applyConstraints({
              advanced: [{ pointsOfInterest: [{ x: relX, y: relY }] }]
            });
          } catch (e) { }
        }

        // 2. Dispara ciclo de foco no motor da lente com prioridade para foco de perto (macro)
        if (caps.focusMode) {
          try {
            if (caps.focusMode.includes('single-shot')) {
              await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
              setTimeout(async () => {
                try {
                  if (caps.focusMode.includes('continuous')) {
                    const adv = [{ focusMode: 'continuous' }];
                    if (caps.focusDistance) {
                      adv[0].focusDistance = caps.focusDistance.min ?? 0.1;
                    }
                    await track.applyConstraints({ advanced: adv });
                  }
                } catch (e) { }
              }, 300);
            } else if (caps.focusMode.includes('continuous')) {
              const adv = [{ focusMode: 'continuous' }];
              if (caps.focusDistance) {
                adv[0].focusDistance = caps.focusDistance.min ?? 0.1;
              }
              await track.applyConstraints({ advanced: adv });
            }
          } catch (e) { }
        }
      }
    } catch (err) {
      console.warn('Erro ao aplicar foco de hardware:', err);
    }
  };

  // Clique/Toque na tela para focar (Tap to Focus)
  const handleViewfinderClick = (e) => {
    if (!viewfinderRef.current) return;

    const rect = viewfinderRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const relX = Math.max(0, Math.min(1, x / rect.width));
    const relY = Math.max(0, Math.min(1, y / rect.height));

    // Feedback tátil imediato
    if (navigator.vibrate) {
      navigator.vibrate([40]);
    }

    // Exibe mira visual no ponto tocado
    setFocusRing({ x, y, visible: true, status: 'focusing' });
    setFocusFeedbackText('Focando na área tocada...');

    // Dispara foco de hardware
    applyHardwareFocus(relX, relY);

    if (focusTimeoutRef.current) {
      clearTimeout(focusTimeoutRef.current);
    }

    // Após 350ms, marca como focado com cor verde
    setTimeout(() => {
      setFocusRing(prev => ({ ...prev, status: 'focused' }));
      setFocusFeedbackText('✓ Foco Ajustado');
    }, 350);

    // Some suavemente após 1.4s
    focusTimeoutRef.current = setTimeout(() => {
      setFocusRing(prev => ({ ...prev, visible: false }));
      setFocusFeedbackText('');
    }, 1400);
  };

  // Botão dedicado de forçar foco central
  const handleTriggerCenterFocus = (e) => {
    e?.stopPropagation();
    if (!viewfinderRef.current) return;
    const rect = viewfinderRef.current.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    if (navigator.vibrate) navigator.vibrate([40]);

    setFocusRing({ x: centerX, y: centerY, visible: true, status: 'focusing' });
    setFocusFeedbackText('Re-calibrando foco...');

    applyHardwareFocus(0.5, 0.5);

    setTimeout(() => {
      setFocusRing(prev => ({ ...prev, status: 'focused' }));
      setFocusFeedbackText('✓ Foco Centralizado');
    }, 350);

    setTimeout(() => {
      setFocusRing(prev => ({ ...prev, visible: false }));
      setFocusFeedbackText('');
    }, 1400);
  };

  const toggleTorch = async (e) => {
    e?.stopPropagation();
    if (!html5QrCodeRef.current) return;
    try {
      const newStatus = !torchOn;
      await html5QrCodeRef.current.applyVideoConstraints({
        advanced: [{ torch: newStatus }]
      });
      setTorchOn(newStatus);
    } catch (e) {
      console.warn('Erro ao alternar lanterna:', e);
    }
  };

  // Aplica zoom óptico real de hardware (forçando troca física de sensor no Android Camera2 HAL)
  const applyOpticalLensZoom = async (targetZoom, labelOverride = null) => {
    try {
      const videoEl = document.querySelector('#barcode-reader-box video');
      const stream = videoEl?.srcObject;
      const track = stream?.getVideoTracks()?.[0];
      const caps = track?.getCapabilities ? track.getCapabilities() : {};

      const minZ = caps.zoom?.min ?? zoomCaps?.min ?? 1;
      const maxZ = caps.zoom?.max ?? zoomCaps?.max ?? 8;
      const clampedZoom = Math.min(Math.max(targetZoom, minZ), maxZ);

      let applied = false;

      // 1. Aplica na trilha de hardware ativa (ativação real do sensor físico no Android Camera2)
      if (track) {
        try {
          await track.applyConstraints({ advanced: [{ zoom: clampedZoom }] });
          applied = true;
        } catch (e1) {
          // Hardware pode não suportar constraint zoom direta
        }
      }

      // 2. Se falhar, tenta via API nativa do Html5Qrcode
      if (!applied && html5QrCodeRef.current?.applyVideoConstraints) {
        try {
          await html5QrCodeRef.current.applyVideoConstraints({ advanced: [{ zoom: clampedZoom }] });
          applied = true;
        } catch (e2) { }
      }

      setZoomLevel(clampedZoom);

      // 3. SUPER ZOOM DIGITAL HD:
      // Se o hardware não puder fazer zoom nativo (comum em WebRTC Android),
      // aplicamos a ampliação HD no elemento de vídeo para o enquadramento perfeito!
      if (videoEl) {
        if (!applied && clampedZoom > 1.05) {
          videoEl.style.transform = `scale(${clampedZoom})`;
          videoEl.style.transformOrigin = 'center center';
          videoEl.style.transition = 'transform 0.2s cubic-bezier(0.2, 0, 0, 1)';
        } else {
          videoEl.style.transform = 'none';
        }
      }

      const matched = opticalPresets.find(p => Math.abs(p.value - clampedZoom) < 0.15);
      const name = (labelOverride && labelOverride !== 'silent') ? labelOverride : (matched?.fullName || `${clampedZoom.toFixed(1)}x`);
      setActiveLensLabel(name);

      if (labelOverride !== 'silent') {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate(35);
        }
        setFocusFeedbackText(`✓ ${name} ${applied ? '(Óptico)' : '(HD Sensor)'}`);
        setTimeout(() => setFocusFeedbackText(''), 1800);
      }
      return true;
    } catch (err) {
      console.warn('[Camera] Erro ao aplicar zoom:', err);
      return false;
    }
  };

  const handleCameraChange = async (camId) => {
    if (!camId || isStartingRef.current) return;
    setSelectedCamera(camId);
    try {
      localStorage.setItem('calibracheck_preferred_camera_v2', camId);
    } catch (e) { }

    const idx = cameras.findIndex(c => (c.id === camId || c.deviceId === camId));
    const targetCam = idx >= 0 ? cameras[idx] : { id: camId, label: '' };
    const friendly = getFriendlyCameraLabel(targetCam, idx >= 0 ? idx : 0, cameras.length);

    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(40);
      }
    } catch (e) { }

    setFocusFeedbackText(`🔄 Ativando: ${friendly}...`);

    // Para completamente a câmera anterior e libera a trilha de hardware
    await stopScanner(true);
    setZoomLevel(1.0);
    const videoEl = document.querySelector('#barcode-reader-box video');
    if (videoEl) {
      videoEl.style.transform = 'none';
      if (videoEl.srcObject) {
        try {
          videoEl.srcObject.getTracks().forEach(t => t.stop());
        } catch (e) { }
        videoEl.srcObject = null;
      }
    }

    // Intervalo de segurança (300ms) para o driver do Android Camera2 liberar fisicamente o sensor
    await new Promise(r => setTimeout(r, 300));

    // Inicia a nova câmera física escolhida com deviceId exato
    await startScanner(camId);
    setFocusFeedbackText(`✓ ${friendly}`);
    setTimeout(() => setFocusFeedbackText(''), 2500);
  };

  // Troca de câmera real: alterna entre todos os sensores físicos disponíveis (50MP Principal <-> Ultra-Wide <-> Frontal)
  const handleCycleLensOrCamera = async () => {
    if (isStartingRef.current || !cameras || cameras.length === 0) return;

    // Se temos mais de 1 câmera física detectada (múltiplas traseiras ou traseira + frontal):
    if (cameras.length > 1) {
      const currentIndex = cameras.findIndex(c => (c.id === selectedCamera || c.deviceId === selectedCamera));
      const nextIndex = (currentIndex + 1) % cameras.length;
      const nextCam = cameras[nextIndex];
      const targetId = nextCam ? (nextCam.id || nextCam.deviceId) : null;
      if (targetId) {
        await handleCameraChange(targetId);
        return;
      }
    }

    // Se o aparelho expõe apenas 1 sensor, cicla os níveis de zoom
    const currentIndex = opticalPresets.findIndex(p => Math.abs(p.value - zoomLevel) < 0.15);
    const nextIndex = (currentIndex + 1) % opticalPresets.length;
    const nextPreset = opticalPresets[nextIndex];
    if (nextPreset) {
      await applyOpticalLensZoom(nextPreset.value, nextPreset.fullName);
    }
  };

  // Leitura inteligente de IDEC da etiqueta física via câmera + OCR especializado hospitalar
  const handleScanIdecFromCamera = async () => {
    if (isReadingIdec) return;
    try {
      const videoEl = document.querySelector('#barcode-reader-box video');
      if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
        setFocusFeedbackText('⚠️ Câmera inicializando...');
        setTimeout(() => setFocusFeedbackText(''), 2000);
        return;
      }

      setIsReadingIdec(true);
      setIdecReadStatus('Focando etiqueta e lendo IDEC...');
      setFocusFeedbackText('⚡ Lendo IDEC da etiqueta...');

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(30);
      }

      const res = await scanIdecFromVideo(videoEl, (msg) => {
        setIdecReadStatus(msg);
      });

      if (res && res.success && res.candidates.length > 0) {
        // Encontra o melhor candidato que coincida com a lista de equipamentos
        let matchedCandidate = null;
        for (const cand of res.candidates) {
          const m = findBestEquipmentMatches(cand, equipments);
          if (m && m.length > 0) {
            matchedCandidate = cand;
            break;
          }
        }

        const candidateToUse = matchedCandidate || res.bestCandidate;
        setFocusFeedbackText(`🎯 IDEC: ${candidateToUse}`);
        setTimeout(() => setFocusFeedbackText(''), 3000);

        await handleDecoded(candidateToUse);
      } else {
        if (soundEnabled) playWarningSound();
        setFocusFeedbackText('⚠️ Nenhum IDEC legível');
        setLastScannedFeedback({
          status: 'not_found',
          code: 'IDEC',
          message: 'Nenhum código IDEC ou número de série legível detectado. Aproxime a câmera da etiqueta (ex: SVPHL-0010 ou UTIAHL-0119) e tente novamente.',
          timestamp: new Date().toLocaleTimeString('pt-BR')
        });
        setTimeout(() => setFocusFeedbackText(''), 3500);
      }
    } catch (err) {
      console.error('Erro na leitura de IDEC:', err);
      if (soundEnabled) playErrorSound();
      setFocusFeedbackText('❌ Erro no OCR');
      setTimeout(() => setFocusFeedbackText(''), 3000);
    } finally {
      setIsReadingIdec(false);
      setIdecReadStatus('');
    }
  };

  // Processamento inteligente do código lido
  const handleDecoded = async (decodedText) => {
    const rawCode = String(decodedText || '').trim();
    if (!rawCode) return;

    // Padroniza a leitura (ex: bombas de infusão ST550T2-..., prefixos SN:, GS1, tags)
    const cleanCode = standardizeBarcodeReading(rawCode, equipments);

    const now = Date.now();
    // Cooldown inteligente de 1.2s apenas para o MESMO código repetido
    if (cleanCode === lastCodeRef.current && (now - lastTimeRef.current) < 1200) {
      return;
    }

    lastCodeRef.current = cleanCode;
    lastTimeRef.current = now;

    // Vibração tátil no celular (feedback imediato)
    if (navigator.vibrate) {
      navigator.vibrate([60]);
    }

    // No Modo Consulta, entrega o código para exibição do dossiê completo e histórico de OS
    if (scannerMode === 'consulta' && onConsultScan) {
      if (soundEnabled) playSuccessSound();
      onConsultScan(cleanCode || rawCode);
      return;
    }

    // Busca inteligente com decomposição de código composto (procura IDEC ou Série)
    let matches = findBestEquipmentMatches(cleanCode, equipments, searchTarget);

    // Se não encontrou pelo código padronizado e o código bruto era diferente, tenta o código bruto
    if ((!matches || matches.length === 0) && cleanCode !== rawCode) {
      matches = findBestEquipmentMatches(rawCode, equipments, searchTarget);
    }

    // Se ainda não encontrou na planilha local, consulta o Arkmeds (SOMENTE LEITURA)
    if (!matches || matches.length === 0) {
      try {
        const queryToSearch = cleanCode || rawCode;
        const res = await fetch('/api/arkmeds/search-complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: queryToSearch })
        });
        const arkData = await res.json();
        if (arkData && arkData.success) {
          // Verifica se algum identificador retornado pelo Arkmeds bate com um aparelho já carregado
          const arkKeys = [arkData.patrimonio, arkData.tag, arkData.serie, arkData.arkmedsId, arkData.qrCodeToken].filter(Boolean);
          for (const k of arkKeys) {
            const m = findBestEquipmentMatches(k, equipments, searchTarget);
            if (m && m.length > 0) {
              matches = m;
              break;
            }
          }

          // Se existe no Arkmeds mas ainda não está neste plano, sugere adicionar e checar
          if (!matches || matches.length === 0) {
            if (soundEnabled) playWarningSound();
            const payload = arkData.calibraCheckPayload || {
              id: `ARK-${arkData.arkmedsId}`,
              arkmedsId: arkData.arkmedsId,
              codigoBarras: arkData.patrimonio || arkData.serie || arkData.tag || arkData.arkmedsId,
              tag: arkData.tag || `TAG-${arkData.arkmedsId}`,
              patrimonio: arkData.patrimonio || '',
              equipamento: arkData.equipamento,
              fabricante: arkData.fabricante,
              modelo: arkData.modelo,
              serie: arkData.serie,
              setor: arkData.setor || 'Geral',
              validadeCalibracao: 'N/A',
              statusCalibracao: 'Válido',
              checado: false
            };
            const patLabel = arkData.patrimonio ? ` | Pat: ${arkData.patrimonio}` : '';
            setLastScannedFeedback({
              status: 'found_in_arkmeds',
              code: cleanCode,
              arkmedsData: arkData,
              equipment: payload,
              message: `Identificado no Arkmeds: ${arkData.equipamento} (IDEC: ${arkData.tag || 'N/A'}${patLabel} | Série: ${arkData.serie || 'N/A'})`,
              timestamp: new Date().toLocaleTimeString('pt-BR')
            });
            return;
          }
        }
      } catch (err) {
        console.warn('[Scanner Arkmeds Lookup] Falha:', err);
      }
    }

    if (!matches || matches.length === 0) {
      // Nenhum candidato encontrado
      if (soundEnabled) playErrorSound();
      const targetHint = searchTarget === 'patrimonio' ? ' pelo Patrimônio' : searchTarget === 'idec' ? ' pelo IDEC / Tag' : searchTarget === 'serie' ? ' pelo Nº de Série' : '';
      setLastScannedFeedback({
        status: 'not_found',
        code: cleanCode,
        message: `Nenhum equipamento localizado${targetHint} para o código lido (${cleanCode.length > 25 ? cleanCode.substring(0, 25) + '...' : cleanCode}).`,
        timestamp: new Date().toLocaleTimeString('pt-BR')
      });
      return;
    }

    // Pega o melhor match (maior quantidade de números e caracteres parecidos/próximos)
    const bestMatch = matches[0];
    const targetEq = bestMatch.equipment;

    // SEGURANÇA INTELIGENTE: Bloqueia se a bomba estiver em Manutenção Externa ou com modalidades concluídas!
    const effectiveMods = selectedModalities.length > 0 ? selectedModalities : configuredStandardModalities;

    // 1. PRIORIDADE MÁXIMA: Equipamento em MANUTENÇÃO EXTERNA (Terceirizada)
    if (Boolean(targetEq.check_externa) && !effectiveMods.includes('externa')) {
      if (soundEnabled) {
        playMaintenanceAlertSound();
      }
      triggerHapticAlert('maintenance');

      const meta = getCheckMeta(targetEq, 'externa');
      const whoSent = meta.user ? `por ${meta.user}` : '';
      const whenSent = meta.date ? ` em ${new Date(meta.date).toLocaleDateString('pt-BR')}` : '';

      setLastScannedFeedback({
        status: 'in_maintenance',
        code: cleanCode,
        match: bestMatch,
        equipment: targetEq,
        meta,
        modalities: ['externa'],
        message: `📦 ATENÇÃO: Este equipamento já foi recolhido e está em MANUTENÇÃO EXTERNA ${whoSent}${whenSent}! Bip bloqueado para não misturar com os equipamentos calibrados.`,
        timestamp: new Date().toLocaleTimeString('pt-BR')
      });
      return;
    }

    // 2. SEGURANÇA: Bloqueia se TODAS as modalidades selecionadas já estiverem concluídas!
    const uncompletedMods = effectiveMods.filter(m => !isEquipmentChecked(targetEq, m, serviceConfig));
    const isAlreadyCheckedAll = uncompletedMods.length === 0;
    const modLabels = effectiveMods.map(m => MODALITIES[m]?.shortName || m).join(' + ');

    if (isAlreadyCheckedAll) {
      if (soundEnabled) {
        playAlreadyCheckedSound();
      }
      triggerHapticAlert('already_checked');

      const meta = getCheckMeta(targetEq, effectiveMods[0]);
      const whoChecked = meta.user ? `por ${meta.user}` : '';
      const whenChecked = meta.date ? ` em ${new Date(meta.date).toLocaleDateString('pt-BR')}` : '';

      setLastScannedFeedback({
        status: 'already_checked',
        code: cleanCode,
        match: bestMatch,
        equipment: targetEq,
        meta,
        modalities: effectiveMods,
        message: `⚠️ ATENÇÃO: Este equipamento já possui [${modLabels}] concluída anteriormente ${whoChecked}${whenChecked}! Bip bloqueado para evitar duplicação.`,
        timestamp: new Date().toLocaleTimeString('pt-BR')
      });
      return;
    }

    if (soundEnabled) {
      playSuccessSound();
    }

    // Modo 1: Checagem Imediata (1 a 1)
    const gs1Info = parseCompositeBarcode(cleanCode);
    const baseIdentification = gs1Info.serialNumber && gs1Info.serialNumber !== cleanCode
      ? `Série ${gs1Info.serialNumber} isolado do GS1`
      : `${bestMatch.reason}`;

    const alreadyCompleted = effectiveMods.filter(m => isEquipmentChecked(targetEq, m, serviceConfig));
    let detailMsg;
    if (alreadyCompleted.length > 0) {
      const doneLabels = alreadyCompleted.map(m => MODALITIES[m]?.shortName || m).join(', ');
      const pendingLabels = uncompletedMods.map(m => MODALITIES[m]?.shortName || m).join(', ');
      detailMsg = `✓ [${doneLabels}] já OK • Bipando para [${pendingLabels}]: ${targetEq.equipamento} (${targetEq.tag || targetEq.serie})`;
    } else {
      detailMsg = `${baseIdentification} • [${modLabels}]: ${targetEq.equipamento} (IDEC: ${targetEq.tag || 'N/A'} | Série: ${targetEq.serie || 'N/A'})`;
    }

    if (mode === 'instant') {
      if (onBatchCheck) {
        onBatchCheck([{
          id: targetEq.id,
          equipment: targetEq,
          setorRetirada: batchSector || targetEq.setor_retirada || targetEq.setor || ''
        }], effectiveMods);
      } else if (onScan) {
        onScan(targetEq.id || cleanCode, effectiveMods);
      }
      setLastScannedFeedback({
        status: 'found',
        code: cleanCode,
        match: bestMatch,
        equipment: targetEq,
        message: detailMsg,
        timestamp: new Date().toLocaleTimeString('pt-BR')
      });
      return;
    }

    // Modo 2: Fila de Conferência em Lote (Requisito principal do usuário)
    setStagedItems((prev) => {
      // Verifica se o item já está na fila atual
      const existsIndex = prev.findIndex(item => item.equipment.id === targetEq.id);
      if (existsIndex !== -1) {
        if (soundEnabled) playWarningSound();
        setLastScannedFeedback({
          status: 'already_staged',
          code: cleanCode,
          match: bestMatch,
          equipment: targetEq,
          message: `Este equipamento já está na fila abaixo (IDEC: ${targetEq.tag || 'N/A'} | Série: ${targetEq.serie || 'N/A'}).`,
          timestamp: new Date().toLocaleTimeString('pt-BR')
        });
        return prev;
      }

      // Adiciona ao topo da fila de bipagem com setor de retirada configurado
      const newItem = {
        equipment: targetEq,
        match: bestMatch,
        scannedCode: cleanCode,
        targetModalities: effectiveMods,
        setorRetirada: batchSector || targetEq.setor_retirada || targetEq.setor || '',
        timestamp: new Date().toLocaleTimeString('pt-BR')
      };

      setLastScannedFeedback({
        status: 'staged',
        code: cleanCode,
        match: bestMatch,
        equipment: targetEq,
        message: detailMsg,
        timestamp: new Date().toLocaleTimeString('pt-BR')
      });

      return [newItem, ...prev];
    });
  };

  // Mantém referência sempre atualizada para callbacks assíncronos de câmera (zero stale closure)
  handleDecodedRef.current = handleDecoded;

  /**
   * Captura Quadro HD Multi-Ângulo (Quadro completo + Zoom 2D Central Alto Contraste + Rotação 90°)
   * Ideal para UDI DataMatrix pequeno (Philips), QR Code com reflexo (Arkmeds) e Barras Verticais (Injectomat)
   */
  const handleCaptureHdFrame = async () => {
    if (isCapturingHd) return;
    const videoEl = document.querySelector('#barcode-reader-box video');
    if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
      setFocusFeedbackText('⚠️ Câmera inicializando...');
      setTimeout(() => setFocusFeedbackText(''), 2000);
      return;
    }

    setIsCapturingHd(true);
    setFocusFeedbackText('📸 Analisando QR / DataMatrix / Barras 90°...');
    if (navigator.vibrate) navigator.vibrate(30);

    try {
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;

      const buildCanvasBlob = (drawFn, w, h, boostContrast = false) => new Promise((resolve) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        drawFn(ctx, c);
        if (boostContrast) {
          try {
            const img = ctx.getImageData(0, 0, w, h);
            const d = img.data;
            const f = 1.55;
            for (let i = 0; i < d.length; i += 4) {
              const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              const v = Math.min(255, Math.max(0, (g - 128) * f + 128));
              d[i] = d[i + 1] = d[i + 2] = v;
            }
            ctx.putImageData(img, 0, 0);
          } catch (e) {}
        }
        c.toBlob((blob) => resolve({ canvas: c, blob }), 'image/jpeg', 0.94);
      });

      const side = Math.round(Math.min(vw, vh) * 0.75);
      const sx = Math.max(0, Math.round((vw - side) / 2));
      const sy = Math.max(0, Math.round((vh - side) / 2));

      // 1. Quadro completo, 2. Centro 2D ampliado alto-contraste (UDI/QR), 3. Rotacionado 90° (Barras verticais)
      const passes = await Promise.all([
        buildCanvasBlob((ctx) => ctx.drawImage(videoEl, 0, 0, vw, vh), vw, vh, false),
        buildCanvasBlob((ctx) => ctx.drawImage(videoEl, sx, sy, side, side, 0, 0, side, side), side, side, true),
        buildCanvasBlob((ctx) => {
          ctx.translate(vh / 2, vw / 2);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(videoEl, -vw / 2, -vh / 2, vw, vh);
        }, vh, vw, true)
      ]);

      let foundCode = null;

      // Motor 1: BarcodeDetector nativo (ML Kit) nos 3 passes
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          let formats = ['qr_code', 'data_matrix', 'code_128', 'code_39', 'ean_13'];
          if (typeof window.BarcodeDetector.getSupportedFormats === 'function') {
            const avail = await window.BarcodeDetector.getSupportedFormats();
            const f = PREFERRED_NATIVE_FORMATS.filter(x => avail.includes(x));
            if (f.length > 0) formats = f;
          }
          const det = new window.BarcodeDetector({ formats });
          for (const p of passes) {
            const detected = await det.detect(p.canvas);
            if (detected && detected.length > 0) {
              foundCode = pickBestDetectedCode(detected);
              if (foundCode) break;
            }
          }
        } catch (e) {}
      }

      // Motor 2: Fallback ZXing via instância isolada Html5Qrcode.scanFileV2
      if (!foundCode) {
        const scratchEl = document.getElementById('hd-scan-scratch');
        if (scratchEl) {
          const tempReader = new Html5Qrcode('hd-scan-scratch', {
            formatsToSupport: SUPPORTED_FORMATS,
            verbose: false
          });
          for (const p of passes) {
            if (!p.blob) continue;
            try {
              const file = new File([p.blob], 'capture.jpg', { type: 'image/jpeg' });
              const res = await tempReader.scanFileV2(file, false);
              if (res && res.decodedText) {
                foundCode = res.decodedText;
                break;
              }
            } catch (e) {}
          }
          try { await tempReader.clear(); } catch (e) {}
        }
      }

      if (foundCode) {
        setFocusFeedbackText('✓ Código capturado em HD!');
        setTimeout(() => setFocusFeedbackText(''), 2000);
        await handleDecoded(foundCode);
      } else {
        if (soundEnabled) playWarningSound();
        setFocusFeedbackText('⚠️ Aproxime ou ligue a lanterna / use IDEC');
        setTimeout(() => setFocusFeedbackText(''), 2500);
      }
    } catch (err) {
      console.warn('[Scanner HD] Falha na captura:', err);
      setFocusFeedbackText('❌ Erro na captura HD');
      setTimeout(() => setFocusFeedbackText(''), 2000);
    } finally {
      setIsCapturingHd(false);
    }
  };

  // Atualizar setor de retirada de uma bomba específica dentro da fila
  const handleUpdateItemSector = (id, newSector) => {
    const cleanSector = String(newSector || '').trim();
    setStagedItems(prev => prev.map(item => {
      if (item.equipment.id === id) {
        return { ...item, setorRetirada: cleanSector };
      }
      return item;
    }));
    setEditingSectorItemId(null);
  };

  // Aplicar setor de retirada a todas as bombas já bipadas na fila atual
  const handleApplySectorToAllStaged = (sectorToApply) => {
    if (!sectorToApply) return;
    setStagedItems(prev => prev.map(item => ({ ...item, setorRetirada: sectorToApply })));
  };

  // Remover item individual da fila
  const handleRemoveStagedItem = (idToRemove) => {
    setStagedItems(prev => prev.filter(item => item.equipment.id !== idToRemove));
  };

  // Limpar toda a fila atual
  const handleClearStaged = () => {
    setStagedItems([]);
    setLastScannedFeedback(null);
    try {
      localStorage.removeItem(STORAGE_STAGED_KEY);
    } catch (e) {}
  };

  // Confirmar check em todos os itens da fila com seus setores de retirada
  const handleConfirmBatchCheck = async () => {
    if (stagedItems.length === 0) return;

    // Envia lista detalhada com id e setor de retirada individual de cada bomba
    const itemsPayload = stagedItems.map(item => ({
      id: item.equipment.id,
      equipment: item.equipment,
      setorRetirada: item.setorRetirada || batchSector || item.equipment.setor || 'Geral'
    }));

    const effectiveMods = selectedModalities.length > 0 ? selectedModalities : configuredStandardModalities;

    if (onBatchCheck) {
      await onBatchCheck(itemsPayload, effectiveMods);
    }

    if (soundEnabled) {
      playBatchConfirmSound();
    }

    setStagedItems([]);
    setLastScannedFeedback(null);
    try {
      localStorage.removeItem(STORAGE_STAGED_KEY);
      localStorage.removeItem(STORAGE_BATCH_SECTOR_KEY);
    } catch (e) {}
  };

  // Dispara o Scanner Nativo do Android (Google Code Scanner no APK)
  const handleTriggerNativeScanner = async () => {
    if (isNativeAndroidApp()) {
      setFocusFeedbackText('🚀 Abrindo Google Code Scanner...');
      const res = await scanWithNativeGoogleScanner();
      if (res.success && res.code) {
        setFocusFeedbackText(`✓ Lido: ${res.code}`);
        handleDecoded(res.code);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-md animate-in fade-in duration-150">

      <div
        ref={containerRef}
        className="bg-slate-900 border border-slate-800 w-full h-full sm:h-[94vh] sm:max-w-3xl md:max-w-5xl lg:max-w-6xl md:h-[92vh] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >

        {/* Top Header Compacto */}
        <div className="px-3 py-2 sm:px-4 sm:py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/95 shrink-0 safe-area-top">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center border border-blue-500/30 shrink-0">
              <Camera className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs sm:text-sm font-bold text-white leading-tight">
                  Leitor 50MP Principal
                </h3>
                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                  Ao Vivo
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Tablet Layout Mode Switcher */}
            <button
              onClick={() => setIsTabletSplit(!isTabletSplit)}
              className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition"
              title={isTabletSplit ? "Mudar para empilhado" : "Mudar para lado a lado"}
            >
              {isTabletSplit ? <Columns2 className="w-3.5 h-3.5 text-blue-400" /> : <Rows2 className="w-3.5 h-3.5 text-slate-400" />}
              <span>{isTabletSplit ? "Lado a Lado" : "Empilhado"}</span>
            </button>

            {/* View Mode Toggle */}
            <button
              onClick={() => {
                if (viewMode === 'full_camera') {
                  setViewMode('split');
                  setCameraHeightPercent(28);
                } else {
                  setViewMode('full_camera');
                  setCameraHeightPercent(60);
                }
              }}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              title={viewMode === 'full_camera' ? "Dividir tela com lista" : "Expandir câmera"}
            >
              {viewMode === 'full_camera' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              title="Fechar leitor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ============================================================
            BARRA DE CONTROLE COMPACTA: MODALIDADE + ALVO + FILA
        ============================================================ */}
        <div className="px-2.5 py-1.5 bg-slate-950 border-b border-slate-800/80 flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto scrollbar-none">
          {/* Seletor de Modalidade a Bipar: Calibração Completa Fixada vs Manutenção Externa */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Opção 1: Calibração Completa Fixa (Bloqueada para prevenir erros) */}
            <button
              type="button"
              onClick={handleSelectStandardComplete}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-sm ${!isExternalMode
                  ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-600 text-white shadow-blue-500/30 ring-1 ring-blue-300'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                }`}
              title="Calibração Completa Fixada: Valida Calibração + Preventiva + Segurança Elétrica juntas"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>⚡ Calibração Completa</span>
              <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded font-extrabold hidden xs:inline">
                {configuredStandardModalities.length} em 1
              </span>
            </button>

            {/* Opção 2: Manutenção Externa (Única alternativa alterável) */}
            <button
              type="button"
              onClick={handleSelectExternalMaintenance}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-sm ${isExternalMode
                  ? 'bg-purple-600 text-white shadow-purple-500/30 ring-1 ring-purple-300'
                  : 'bg-slate-900 text-purple-300 hover:text-white border border-slate-800'
                }`}
              title="Equipamento enviado para calibração/conserto por equipe externa terceirizada"
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>📦 Manut. Externa</span>
            </button>
          </div>

          {/* Alvo e Modo */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[10px]">
              <button
                onClick={() => setSearchTarget(t => t === 'all' ? 'patrimonio' : t === 'patrimonio' ? 'idec' : t === 'idec' ? 'serie' : 'all')}
                className={`px-2 py-0.5 rounded font-bold transition ${searchTarget === 'all' ? 'text-blue-400' : searchTarget === 'patrimonio' ? 'text-emerald-400' : searchTarget === 'idec' ? 'text-amber-400' : 'text-purple-400'
                  }`}
                title="Alternar alvo de busca: Auto (Tudo) / Patrimônio / IDEC / Série"
              >
                <span>🔍 {searchTarget === 'all' ? 'Auto (Tudo)' : searchTarget === 'patrimonio' ? 'Patrimônio' : searchTarget === 'idec' ? 'IDEC (SVHL-0015)' : 'Série'}</span>
              </button>
            </div>

            <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800 text-[10px]">
              <button
                onClick={() => setMode('batch')}
                className={`px-2 py-0.5 rounded font-bold transition flex items-center gap-1 ${mode === 'batch' ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                  }`}
                title="Fila contínua de conferência em lote"
              >
                <ListChecks className="w-3 h-3" />
                <span>Fila ({stagedItems.length})</span>
              </button>
              <button
                onClick={() => setMode('instant')}
                className={`px-2 py-0.5 rounded font-bold transition flex items-center gap-1 ${mode === 'instant' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
                  }`}
                title="Check instantâneo 1 a 1"
              >
                <Zap className="w-3 h-3" />
                <span className="hidden xs:inline">1a1</span>
              </button>
            </div>
          </div>
        </div>

        {/* ============================================================
            CORPO DO LEITOR: LAYOUT OTIMIZADO PARA MOBILE & TABLET
            Mobile (< 768px): Câmera em cima (~28% altura) + Fila de bombas embaixo (~72% altura)
            Tablet / Desktop (>= 768px): Modo Lado a Lado (40% câmera / 60% fila)
        ============================================================ */}
        <div className={`flex-1 flex min-h-0 overflow-hidden ${isTabletSplit ? 'flex-col md:flex-row' : 'flex-col'}`}>

          {/* PAINEL DA ESQUERDA: CÂMERA 50MP */}
          <div
            style={{
              height: `${cameraHeightPercent}%`,
              minHeight: '130px',
              maxHeight: '44%'
            }}
            className="w-full shrink-0 flex flex-col bg-black min-h-0 overflow-hidden transition-[height] duration-150 md:!h-full md:!max-h-full md:w-5/12 lg:w-5/12 md:border-r border-slate-800"
          >
            {/* Camera Viewport Area com CLIQUE PARA FOCAR (Tap to Focus) */}
            <div
              ref={viewfinderRef}
              onClick={handleViewfinderClick}
              className="relative flex-1 bg-black flex flex-col items-center justify-center overflow-hidden cursor-crosshair select-none min-h-0 w-full"
              title="Toque em qualquer ponto da imagem para focar"
            >

              {/* Caixa do Html5Qrcode com preenchimento total e sem barras pretas */}
              <div
                id="barcode-reader-box"
                className="w-full h-full flex items-center justify-center pointer-events-none [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
              ></div>
              <div id="hd-scan-scratch" className="hidden" aria-hidden="true"></div>

              {/* Mira Óptica Adaptativa (Auto 1D+2D / Quadrado QR & DataMatrix UDI / Laser 1D) */}
              {scanning && !cameraError && (
                <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center p-4">
                  {scanProfile === 'qr' ? (
                    <div className="relative w-40 h-40 sm:w-48 sm:h-48 rounded-2xl border border-cyan-400/35 bg-cyan-500/5 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] flex flex-col items-center justify-center">
                      <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-[3px] border-l-[3px] border-cyan-400 rounded-tl-xl" />
                      <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-[3px] border-r-[3px] border-cyan-400 rounded-tr-xl" />
                      <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-[3px] border-l-[3px] border-cyan-400 rounded-bl-xl" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-[3px] border-r-[3px] border-cyan-400 rounded-br-xl" />
                      <div className="w-4/5 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent animate-scanner-sweep" />
                      <span className="absolute -bottom-5 text-[9px] font-mono font-bold text-cyan-300 bg-slate-950/85 px-2 py-0.5 rounded-full border border-cyan-500/40 whitespace-nowrap">
                        QR · DataMatrix · UDI
                      </span>
                    </div>
                  ) : scanProfile === '1d' ? (
                    <div className="relative w-4/5 max-w-xs h-20 rounded-xl border border-blue-400/35 bg-blue-500/5 flex items-center justify-center">
                      <span className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-[3px] border-l-[3px] border-blue-400 rounded-tl-lg" />
                      <span className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-[3px] border-r-[3px] border-blue-400 rounded-tr-lg" />
                      <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-[3px] border-l-[3px] border-blue-400 rounded-bl-lg" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-[3px] border-r-[3px] border-blue-400 rounded-br-lg" />
                      <div className="w-11/12 h-0.5 bg-gradient-to-r from-transparent via-rose-500 to-transparent shadow-[0_0_8px_#f43f5e]" />
                      <span className="absolute -bottom-5 text-[9px] font-mono font-bold text-blue-300 bg-slate-950/85 px-2 py-0.5 rounded-full border border-blue-500/40 whitespace-nowrap">
                        Code128 · Code39 · REF/SN
                      </span>
                    </div>
                  ) : (
                    <div className="relative w-[82%] max-w-xs h-28 sm:h-36 rounded-2xl border border-emerald-400/25 flex items-center justify-center">
                      <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-[3px] border-l-[3px] border-emerald-400 rounded-tl-xl" />
                      <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-[3px] border-r-[3px] border-emerald-400 rounded-tr-xl" />
                      <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-[3px] border-l-[3px] border-emerald-400 rounded-bl-xl" />
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-[3px] border-r-[3px] border-emerald-400 rounded-br-xl" />
                      <div className="w-10/12 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent animate-scanner-sweep" />
                    </div>
                  )}
                </div>
              )}

              {/* Toast Pill de Confirmação de Foco */}
              {focusFeedbackText && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="bg-slate-950/90 text-white border border-slate-700/80 px-3 py-1 rounded-full text-[11px] font-bold shadow-xl flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-amber-400" />
                    <span>{focusFeedbackText}</span>
                  </div>
                </div>
              )}

              {/* Banner Informativo no Modo Consulta */}
              {scannerMode === 'consulta' && (
                <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-in fade-in slide-in-from-top-2 duration-150 max-w-[92%]">
                  <div className="bg-cyan-950/95 text-cyan-200 border border-cyan-400/60 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold shadow-2xl flex items-center gap-2 backdrop-blur-md">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-300 animate-pulse shrink-0" />
                    <span>Modo Consulta: Aponte para o QR Code ou etiqueta do aparelho</span>
                  </div>
                </div>
              )}

              {/* Barra Superior Discreta: Lentes, Perfis QR/1D, Google Scanner e Lanterna */}
              <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-1.5 pointer-events-auto flex-wrap" onClick={e => e.stopPropagation()}>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {rearCamerasList.length > 1 && (
                    <button
                      type="button"
                      onClick={handleToggleRearCamera}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-slate-900/90 hover:bg-slate-800 text-blue-300 border border-blue-500/50 shadow-md backdrop-blur-xs transition active:scale-95 shrink-0"
                      title="Toque para alternar entre as lentes traseiras do celular"
                    >
                      <SwitchCamera className="w-3.5 h-3.5 text-blue-400" />
                      <span>{currentLensDisplay}</span>
                    </button>
                  )}

                  {/* Seletor rápido de Perfil de Leitura (Auto / QR+UDI / Barras 1D) */}
                  <div className="flex items-center bg-slate-950/90 border border-slate-700/80 rounded-full p-0.5 text-[10px] font-bold shadow-md backdrop-blur-xs">
                    {[
                      { id: 'auto', label: 'Auto' },
                      { id: 'qr', label: 'QR / UDI' },
                      { id: '1d', label: 'Barras 1D' }
                    ].map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setScanProfile(p.id)}
                        className={`px-2 py-0.5 rounded-full transition ${
                          scanProfile === p.id
                            ? 'bg-cyan-500 text-slate-950 font-extrabold shadow-xs'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {isNativeAndroidApp() && (
                    <button
                      type="button"
                      onClick={handleTriggerNativeScanner}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-400/50 shadow-md transition active:scale-95 shrink-0"
                      title="Abrir Google ML Kit Nativo do Android"
                    >
                      <QrCode className="w-3 h-3" />
                      <span>ML Kit</span>
                    </button>
                  )}
                </div>

                <div>
                  {hasTorch && (
                    <button
                      onClick={toggleTorch}
                      className={`p-1.5 rounded-full flex items-center justify-center shadow-lg transition border ${torchOn
                          ? 'bg-amber-400 text-slate-950 font-bold border-amber-300 ring-2 ring-amber-400/50 shadow-amber-400/30'
                          : 'bg-slate-900/90 text-white hover:bg-slate-800 border-slate-700/80'
                        }`}
                      title={torchOn ? "Desligar lanterna" : "Ligar lanterna"}
                    >
                      <Zap className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* HUD FLOATING ALERT BANNER DIRETO SOBRE A CÂMERA (IMPOSSÍVEL DE NÃO VER PELO OPERADOR) */}
              {lastScannedFeedback && (lastScannedFeedback.status === 'already_checked' || lastScannedFeedback.status === 'in_maintenance') && (
                <div className="absolute top-14 left-2.5 right-2.5 z-30 animate-in zoom-in-95 duration-200">
                  <div className={`p-3 rounded-2xl border-2 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 ${lastScannedFeedback.status === 'in_maintenance'
                      ? 'bg-purple-950/95 border-purple-400 text-purple-100 shadow-purple-950/70'
                      : 'bg-amber-950/95 border-amber-400 text-amber-100 shadow-amber-950/70'
                    }`}>
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-inner ${lastScannedFeedback.status === 'in_maintenance'
                          ? 'bg-purple-500/20 text-purple-300 border border-purple-400/50'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                        }`}>
                        {lastScannedFeedback.status === 'in_maintenance' ? (
                          <Package className="w-5 h-5 text-purple-300 animate-pulse" />
                        ) : (
                          <AlertTriangle className="w-5 h-5 text-amber-300 animate-pulse" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${lastScannedFeedback.status === 'in_maintenance'
                              ? 'bg-purple-500 text-white'
                              : 'bg-amber-500 text-slate-950'
                            }`}>
                            {lastScannedFeedback.status === 'in_maintenance'
                              ? '📦 EM MANUTENÇÃO EXTERNA'
                              : '⚠️ EQUIPAMENTO JÁ CHECADO'}
                          </span>
                          {lastScannedFeedback.equipment && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-white border border-white/25">
                              {detectEquipmentCategory(lastScannedFeedback.equipment).shortLabel}
                            </span>
                          )}
                          <span className="text-[10px] opacity-75 font-mono">
                            {lastScannedFeedback.timestamp}
                          </span>
                        </div>
                        <div className="text-xs font-black text-white truncate mt-0.5">
                          {lastScannedFeedback.equipment?.equipamento || 'Equipamento Médico'}
                        </div>
                        <div className="text-[10px] opacity-90 truncate font-mono">
                          🏷️ IDEC: <strong>{lastScannedFeedback.equipment?.tag || 'S/N'}</strong> • S/N: {lastScannedFeedback.equipment?.serie || 'N/A'}
                          {(lastScannedFeedback.equipment?.setor_retirada || lastScannedFeedback.equipment?.setor) && (
                            <span> • 📍 Setor: <strong>{lastScannedFeedback.equipment.setor_retirada || lastScannedFeedback.equipment.setor}</strong></span>
                          )}
                          <span> • {
                            lastScannedFeedback.status === 'in_maintenance'
                              ? (lastScannedFeedback.equipment?.motivo_externa || 'Terceirizada')
                              : `Por: ${lastScannedFeedback.meta?.user || lastScannedFeedback.equipment?.conferidoPor || 'Técnico'}`
                          }</span>
                        </div>
                      </div>
                    </div>

                    {/* Botões de Ação: Botão Redondo Recalibrar (Pill Laranja Destaque) + Entendido */}
                    <div className="flex items-center justify-end gap-2 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-white/10">
                      <button
                        type="button"
                        onClick={() => {
                          const eq = lastScannedFeedback.equipment;
                          const updatedEq = {
                            ...eq,
                            check_externa: false,
                            data_externa: null,
                            usuario_externa: null,
                            motivo_externa: null
                          };

                          const targetMods = selectedModalities.length > 0 ? selectedModalities : configuredStandardModalities;

                          if (mode === 'instant') {
                            if (onBatchCheck) {
                              onBatchCheck([{
                                id: eq.id,
                                equipment: updatedEq,
                                setorRetirada: batchSector || eq.setor_retirada || eq.setor || '',
                                isForced: true
                              }], targetMods);
                            } else if (onScan) {
                              onScan(eq.id || lastScannedFeedback.code, targetMods);
                            }
                            setLastScannedFeedback({
                              status: 'found',
                              code: lastScannedFeedback.code,
                              equipment: updatedEq,
                              message: `✓ Recalibração registrada: ${eq.equipamento} (${eq.tag || eq.serie})`,
                              timestamp: new Date().toLocaleTimeString('pt-BR')
                            });
                          } else {
                            setStagedItems(prev => [
                              {
                                equipment: updatedEq,
                                match: lastScannedFeedback.match,
                                scannedCode: lastScannedFeedback.code,
                                targetModalities: targetMods,
                                setorRetirada: batchSector || eq.setor_retirada || eq.setor || '',
                                isForced: true,
                                timestamp: new Date().toLocaleTimeString('pt-BR')
                              },
                              ...prev.filter(item => item.equipment.id !== eq.id)
                            ]);
                            setLastScannedFeedback({
                              status: 'staged',
                              code: lastScannedFeedback.code,
                              equipment: updatedEq,
                              message: `✓ Inclusão na fila para recalibrar: ${eq.equipamento} (${eq.tag || eq.serie})`,
                              timestamp: new Date().toLocaleTimeString('pt-BR')
                            });
                          }
                          if (soundEnabled) playSuccessSound();
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-black text-xs transition shadow-lg shadow-orange-500/40 border border-amber-300/40 active:scale-95 flex items-center gap-1.5"
                        title="Recalibrar mesmo já estando concluída ou em manutenção"
                      >
                        <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Recalibrar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setLastScannedFeedback(null)}
                        className={`px-3 py-1.5 rounded-full text-xs font-black shrink-0 transition shadow-md active:scale-95 ${lastScannedFeedback.status === 'in_maintenance'
                            ? 'bg-purple-500 hover:bg-purple-400 text-white shadow-purple-500/40'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-400/40'
                          }`}
                      >
                        Entendido
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Indicador de Inicialização Suave da Câmera */}
              {isCameraStarting && !scanning && !cameraError && (
                <div className="absolute inset-0 z-15 flex flex-col items-center justify-center p-6 text-center bg-slate-950/90 space-y-3 animate-in fade-in duration-150">
                  <div className="w-8 h-8 border-3 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" />
                  <p className="text-white font-bold text-xs">Iniciando câmera Full HD 1080p...</p>
                  <p className="text-slate-400 text-[10px]">Autofoco e sensor principal ativo</p>
                </div>
              )}

              {/* Mensagem de Erro de Câmera */}
              {cameraError && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-4 text-center bg-slate-900/95 space-y-2">
                  <AlertTriangle className="w-8 h-8 text-amber-500" />
                  <p className="text-white font-semibold text-xs">Câmera não iniciada</p>
                  <p className="text-slate-400 text-[11px] max-w-sm">{cameraError}</p>

                  <div className="pt-2 flex flex-col sm:flex-row gap-2 w-full max-w-xs">
                    <button
                      onClick={() => startScanner(selectedCamera)}
                      className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Tentar Novamente
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* BARRA DE AÇÃO EXTERNA: CAPTURA HD MULTI-ÂNGULO + OCR DE IDEC */}
            <div className="w-full bg-slate-950 px-2.5 py-2 border-t border-slate-800 flex items-center justify-between gap-1.5 shrink-0 select-none flex-wrap">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-300 min-w-0 truncate">
                <Tag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">QR · UDI · <strong className="font-mono text-amber-300">SVHL-0015</strong></span>
              </div>

              <div className="flex items-center gap-1.5 ml-auto w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleCaptureHdFrame}
                  disabled={isCapturingHd}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 shadow-md active:scale-95 shrink-0 ${
                    isCapturingHd
                      ? 'bg-cyan-500 text-slate-950 border border-cyan-300 animate-pulse'
                      : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white border border-cyan-400/40'
                  }`}
                  title="Captura foto HD e decodifica QR Code, DataMatrix UDI ou código de barras vertical (90°)"
                >
                  <QrCode className={`w-3.5 h-3.5 ${isCapturingHd ? 'animate-spin' : ''}`} />
                  <span>{isCapturingHd ? 'Lendo HD...' : '📸 Ler QR / Barras HD'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleScanIdecFromCamera}
                  disabled={isReadingIdec}
                  className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md active:scale-95 shrink-0 ${
                    isReadingIdec
                      ? 'bg-amber-500 text-slate-950 border border-amber-300 animate-pulse'
                      : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black border border-amber-300/60 shadow-amber-500/30'
                  }`}
                  title="Captura o quadro atual e faz OCR do IDEC (ex: SVHL-0015) da etiqueta física"
                >
                  <Zap className={`w-3.5 h-3.5 ${isReadingIdec ? 'animate-spin' : 'stroke-[3]'}`} />
                  <span>{isReadingIdec ? (idecReadStatus || 'OCR...') : '⚡ Ler IDEC (OCR)'}</span>
                </button>
              </div>
            </div>

          </div> {/* Fim do PAINEL DA ESQUERDA (CÂMERA) */}

          {/* ============================================================
              PAINEL DA DIREITA: FILA DE BOMBAS BIPADAS (TOTALMENTE VISÍVEL E COM SCROLL)
          ============================================================ */}
          <div className="flex-1 flex flex-col bg-slate-950/60 min-h-0 overflow-hidden w-full md:w-7/12 lg:w-7/12 md:h-full">

            {/* Banner Slim para Novas Bipagens, Erro ou Itens já na Fila (Avisos de Já Checada/Manutenção ficam exclusivamente no HUD Superior da Câmera) */}
            {lastScannedFeedback && lastScannedFeedback.status !== 'already_checked' && lastScannedFeedback.status !== 'in_maintenance' && (
              <div className={`px-3.5 py-2 border-b shrink-0 text-xs transition-all ${lastScannedFeedback.status === 'not_found'
                  ? 'bg-red-500/15 border-red-500/30 text-red-200'
                  : lastScannedFeedback.status === 'already_staged'
                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                    : lastScannedFeedback.status === 'found_in_arkmeds'
                      ? 'bg-teal-500/20 border-teal-500/40 text-teal-200'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                }`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    {lastScannedFeedback.status === 'not_found' ? (
                      <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : lastScannedFeedback.status === 'found_in_arkmeds' ? (
                      <Sparkles className="w-4 h-4 text-teal-400 shrink-0 animate-bounce" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}

                    <div className="truncate">
                      <div className="flex items-center gap-1.5 font-bold truncate">
                        <span className="truncate">
                          {lastScannedFeedback.equipment ? lastScannedFeedback.equipment.equipamento : 'Código Lido'}
                        </span>
                        {lastScannedFeedback.status === 'found_in_arkmeds' && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full font-black bg-teal-500/30 text-teal-300 border border-teal-400/40 shrink-0">
                            Arkmeds Sincronizado
                          </span>
                        )}
                        {lastScannedFeedback.match && (
                          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold shrink-0 ${lastScannedFeedback.match.isExact
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-blue-500/20 text-blue-300'
                            }`}>
                            {lastScannedFeedback.match.confidence}% Similar
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] opacity-90 truncate">
                        {lastScannedFeedback.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {lastScannedFeedback.status === 'found_in_arkmeds' && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetEq = lastScannedFeedback.equipment;
                          const effectiveMods = selectedModalities.length > 0 ? selectedModalities : configuredStandardModalities;
                          
                          setStagedItems(prev => [
                            {
                              equipment: targetEq,
                              match: { isExact: true, confidence: 100, reason: 'Importado Arkmeds' },
                              scannedCode: lastScannedFeedback.code,
                              targetModalities: effectiveMods,
                              setorRetirada: batchSector || targetEq.setor_retirada || targetEq.setor || '',
                              timestamp: new Date().toLocaleTimeString('pt-BR')
                            },
                            ...prev.filter(item => item.equipment.id !== targetEq.id)
                          ]);
                          
                          if (soundEnabled) playSuccessSound();
                          setLastScannedFeedback({
                            status: 'staged',
                            code: lastScannedFeedback.code,
                            equipment: targetEq,
                            message: `✓ Inserido na fila: ${targetEq.equipamento} (${targetEq.tag || targetEq.serie})`,
                            timestamp: new Date().toLocaleTimeString('pt-BR')
                          });
                        }}
                        className="px-2.5 py-1 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-xs flex items-center gap-1 active:scale-95 transition"
                        title="Inclui este aparelho do Arkmeds na fila para devolução/checagem"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        <span>+ Bipar Aparelho</span>
                      </button>
                    )}

                    {lastScannedFeedback.status === 'not_found' && onOpenAddEquipment && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAddEquipment(null, lastScannedFeedback.code);
                        }}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-xs flex items-center gap-1 active:scale-95 transition"
                        title="Cadastrar e adicionar este equipamento ao plano agora"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        <span>+ Adicionar ao Plano</span>
                      </button>
                    )}
                    {onNavigateToConsulta && lastScannedFeedback.equipment && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetEq = lastScannedFeedback.equipment;
                          const codeToSearch = targetEq.arkmedsQrUrl ||
                            targetEq.tag ||
                            targetEq.patrimonio ||
                            targetEq.serie ||
                            targetEq.arkmedsId ||
                            lastScannedFeedback.code;
                          onNavigateToConsulta(codeToSearch);
                        }}
                        className="px-2 py-1 bg-cyan-950 hover:bg-cyan-900 text-cyan-300 border border-cyan-500/40 rounded-lg text-[11px] font-bold shadow-xs flex items-center gap-1 active:scale-95 transition"
                        title="Ver dossiê, ficha técnica e histórico de OS no Arkmeds"
                      >
                        <Eye className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Ficha & OS</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLastScannedFeedback(null)}
                      className="p-1 text-slate-400 hover:text-white rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================
            SEÇÃO DA FILA DE EQUIPAMENTOS BIPADOS (STAGED LIST)
            Altura flexível e garantida com scroll suave
        ============================================================ */}
            <div className="flex-1 overflow-y-auto bg-slate-950/50 p-2.5 sm:p-3 min-h-0 flex flex-col touch-pan-y" style={{ WebkitOverflowScrolling: 'touch' }}>

              <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-800/80 shrink-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <ListChecks className="w-4 h-4 text-blue-400" />
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                    Fila Bipada ({stagedItems.length} {stagedItems.length === 1 ? 'equipamento' : 'equipamentos'})
                  </h4>
                  <span className="text-[10px] font-bold text-blue-300 bg-blue-900/50 border border-blue-700/60 px-2 py-0.5 rounded-full">
                    {selectedModalities.map(m => MODALITIES[m]?.shortName || m).join(' + ')}
                  </span>
                  {stagedItems.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-400 bg-emerald-950/70 border border-emerald-700/50 px-2 py-0.5 rounded-full" title="Fila salva automaticamente no cache">
                      <Save className="w-2.5 h-2.5" /> Salvo em Cache
                    </span>
                  )}
                </div>

                {stagedItems.length > 0 && (
                  <button
                    onClick={handleClearStaged}
                    className="text-xs text-red-400 hover:text-red-300 font-semibold flex items-center gap-1 transition px-2 py-0.5 rounded-lg hover:bg-red-500/10"
                    title="Remover todos da lista"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar Fila</span>
                  </button>
                )}
              </div>

              {/* Barra de Seleção / Alteração do Setor de Retirada do Lote (Compacta) */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1.5 mb-2 space-y-1.5 shrink-0 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 shrink-0 text-slate-300 font-bold text-[11px]">
                    <MapPin className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span>Setor do Lote:</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-1 min-w-[140px]">
                    <input
                      type="text"
                      list="scanner-sector-suggestions"
                      value={batchSector}
                      onChange={(e) => setBatchSector(e.target.value)}
                      placeholder="Ex: UTIN, Centro Cirúrgico, UTI..."
                      className="bg-slate-950 border border-slate-700 focus:border-teal-400 rounded-lg px-2 py-0.5 text-xs text-white placeholder-slate-500 flex-1 focus:outline-none font-medium"
                    />
                    <datalist id="scanner-sector-suggestions">
                      {availableSectors.map(s => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>

                    {stagedItems.length > 0 && batchSector && (
                      <button
                        type="button"
                        onClick={() => handleApplySectorToAllStaged(batchSector)}
                        className="px-2 py-0.5 bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 rounded-lg text-[10px] font-bold shrink-0 transition"
                        title="Aplicar este setor a todos os equipamentos da fila"
                      >
                        Aplicar a todos
                      </button>
                    )}
                  </div>
                </div>

                {/* Atalhos Rápidos de Setores para o Lote */}
                {availableSectors.length > 0 && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none text-[10px]">
                    <span className="text-slate-500 font-bold shrink-0">Atalhos:</span>
                    {availableSectors.map(s => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setBatchSector(s)}
                        className={`px-1.5 py-0.2 rounded-md font-bold shrink-0 border transition ${
                          batchSector === s
                            ? 'bg-teal-500 text-slate-950 border-teal-400 font-extrabold shadow-xs'
                            : 'bg-slate-950 text-slate-400 hover:text-white border-slate-800'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Lista Vazia ou Cards dos Equipamentos */}
              {stagedItems.length === 0 ? (
                <div className="flex-1 min-h-[90px] flex flex-col items-center justify-center text-center p-4 text-slate-500 border border-dashed border-slate-800/80 rounded-2xl bg-slate-900/20 my-auto">
                  <Layers className="w-6 h-6 mb-1 opacity-40 text-blue-400" />
                  <p className="text-xs font-semibold text-slate-300">Nenhum equipamento na fila ainda</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm">
                    Aponte a câmera para o código do equipamento. Cada item bipado aparecerá aqui nesta lista instantaneamente!
                  </p>
                </div>
              ) : (
                <div className="space-y-2 pb-2">
                  {stagedItems.map((item, idx) => {
                    const eq = item.equipment;
                    const eqCategory = detectEquipmentCategory(eq);
                    const match = item.match;
                    const isTopNewest = idx === 0;

                    return (
                      <div
                        key={`${eq.id}-${idx}`}
                        className={`p-2.5 rounded-2xl flex flex-col gap-1.5 transition shadow-sm ${isTopNewest
                            ? 'bg-slate-800/95 border-2 border-emerald-500/70 ring-2 ring-emerald-500/20 shadow-emerald-950/50'
                            : 'bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {/* Número do equipamento na fila */}
                            <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-extrabold text-xs shrink-0 border ${isTopNewest
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                                : 'bg-blue-600/20 text-blue-400 border-blue-500/30'
                              }`}>
                              {stagedItems.length - idx}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-extrabold text-white text-xs sm:text-sm truncate">
                                  {eq.equipamento || 'Equipamento Médico'}
                                </span>
                                <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${eqCategory.badgeClass}`}>
                                  {eqCategory.shortLabel}
                                </span>

                                {isTopNewest && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                                    ⚡ Recém Bipado
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {onNavigateToConsulta && (
                              <button
                                type="button"
                                onClick={() => {
                                  const codeToSearch = eq.arkmedsQrUrl || eq.tag || eq.patrimonio || eq.serie || eq.arkmedsId || item.scannedCode;
                                  onNavigateToConsulta(codeToSearch);
                                }}
                                className="p-1 text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition"
                                title="Ver Ficha Técnica e Histórico de OS no Arkmeds"
                              >
                                <Eye className="w-4 h-4 text-cyan-400" />
                              </button>
                            )}

                            {/* Botão de Remover */}
                            <button
                              onClick={() => handleRemoveStagedItem(eq.id)}
                              className="p-1 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition shrink-0"
                              title="Remover desta lista"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Informações detalhadas da bomba: Tag, Série, Setor e Modalidades */}
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-300 flex-wrap">
                          {eq.tag && (
                            <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[10px]">
                              🏷️ {eq.tag}
                            </span>
                          )}
                          {eq.serie && (
                            <span className="font-mono text-slate-300 text-[10px] bg-slate-800 px-1.5 py-0.5 rounded border border-slate-700/60">
                              S/N: {eq.serie}
                            </span>
                          )}
                          {/* Botão Interativo para Alterar Setor de Recolhimento desta Bomba */}
                          <button
                            type="button"
                            onClick={() => {
                              if (editingSectorItemId === eq.id) {
                                setEditingSectorItemId(null);
                              } else {
                                setEditingSectorItemId(eq.id);
                                setCustomSectorInput(item.setorRetirada || eq.setor_retirada || eq.setor || '');
                              }
                            }}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1 transition active:scale-95 shadow-xs ${
                              editingSectorItemId === eq.id
                                ? 'bg-teal-500 text-slate-950 border-teal-400 font-extrabold ring-2 ring-teal-400/40'
                                : 'text-teal-300 bg-teal-950/70 hover:bg-teal-900 border-teal-700/80 hover:border-teal-400'
                            }`}
                            title="Toque para alterar o setor de recolhimento deste equipamento"
                          >
                            <MapPin className="w-2.5 h-2.5 text-teal-400 shrink-0" />
                            <span>Setor: <strong className="text-white underline decoration-teal-400/60">{item.setorRetirada || eq.setor_retirada || eq.setor || 'Definir'}</strong></span>
                            <Pencil className="w-2.5 h-2.5 text-teal-300 ml-0.5 opacity-80" />
                          </button>

                          {/* Modalidades que serão aplicadas */}
                          {selectedModalities.map(m => {
                            const isAlready = isEquipmentChecked(eq, m, serviceConfig);
                            const isCal = m === 'calibracao';
                            const isPrev = m === 'preventiva';
                            const isSeg = m === 'seguranca';
                            const isExt = m === 'externa' || m === 'manutencao_externa';

                            const colorClasses = isAlready
                              ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800'
                              : isCal
                                ? 'bg-blue-900/60 text-blue-300 border-blue-700'
                                : isPrev
                                  ? 'bg-emerald-900/60 text-emerald-300 border-emerald-700'
                                  : isSeg
                                    ? 'bg-amber-900/60 text-amber-300 border-amber-700'
                                    : 'bg-purple-900/60 text-purple-300 border-purple-700';

                            return (
                              <span
                                key={m}
                                className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full border ${colorClasses}`}
                              >
                                {isAlready ? `✓ ${MODALITIES[m]?.shortName || m} OK` : `+ ${MODALITIES[m]?.shortName || m}`}
                              </span>
                            );
                          })}
                        </div>

                        {/* PAINEL DE ALTERAÇÃO RÁPIDA DE SETOR DESTA BOMBA */}
                        {editingSectorItemId === eq.id && (
                          <div className="mt-2 p-2.5 rounded-xl bg-slate-950/95 border border-teal-500/50 shadow-xl space-y-2 animate-in zoom-in-95 duration-150">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-black text-teal-300 uppercase tracking-wide flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-teal-400" />
                                <span>Alterar Setor de Recolhimento deste equipamento:</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingSectorItemId(null)}
                                className="p-1 text-slate-400 hover:text-white rounded"
                                title="Fechar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* 1-Tap Pills dos Setores Existentes no Hospital */}
                            {availableSectors.length > 0 && (
                              <div className="flex items-center gap-1 flex-wrap max-h-24 overflow-y-auto pr-0.5">
                                {availableSectors.map(sec => {
                                  const isCurrent = (item.setorRetirada || eq.setor_retirada || eq.setor) === sec;
                                  return (
                                    <button
                                      key={sec}
                                      type="button"
                                      onClick={() => handleUpdateItemSector(eq.id, sec)}
                                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition active:scale-95 ${
                                        isCurrent
                                          ? 'bg-teal-500 text-slate-950 border-teal-400 font-black shadow-xs'
                                          : 'bg-slate-900 text-teal-200 border-teal-800/80 hover:bg-teal-950 hover:border-teal-400'
                                      }`}
                                      title={`Selecionar ${sec}`}
                                    >
                                      {sec}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Campo Livre para Digitar com Autocomplete */}
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <input
                                type="text"
                                list="scanner-item-sector-datalist"
                                value={customSectorInput}
                                onChange={(e) => setCustomSectorInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleUpdateItemSector(eq.id, customSectorInput);
                                  }
                                }}
                                placeholder="Ou digite o nome do setor..."
                                className="bg-slate-900 border border-slate-700 focus:border-teal-400 rounded-lg px-2.5 py-1 text-xs text-white placeholder-slate-500 flex-1 focus:outline-none font-medium"
                                autoFocus
                              />
                              <datalist id="scanner-item-sector-datalist">
                                {availableSectors.map(s => (
                                  <option key={s} value={s} />
                                ))}
                              </datalist>

                              <button
                                type="button"
                                onClick={() => handleUpdateItemSector(eq.id, customSectorInput)}
                                className="px-3 py-1 bg-teal-600 hover:bg-teal-500 active:scale-95 text-white rounded-lg text-xs font-bold transition shrink-0 flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                <span>Salvar</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

            </div>

            {/* Bottom Actions Bar (Linha Única Compacta e Eficiente) */}
            <div className="p-2.5 sm:p-3 border-t border-slate-800 bg-slate-900/95 flex items-center justify-between gap-2 shrink-0 safe-area-bottom">
              <button
                onClick={onClose}
                className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition border border-slate-700/80 active:scale-95 shrink-0"
              >
                Fechar
              </button>

              {stagedItems.length > 0 ? (
                <button
                  onClick={handleConfirmBatchCheck}
                  className={`flex-1 py-2.5 px-3 text-white rounded-xl text-xs sm:text-sm font-extrabold shadow-lg transition active:scale-[0.98] flex items-center justify-center gap-2 truncate ${isExternalMode
                      ? 'bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-500 hover:from-purple-500 hover:to-indigo-400 shadow-purple-600/30'
                      : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-500 hover:from-emerald-500 hover:to-teal-400 shadow-emerald-600/30'
                    }`}
                >
                  <CheckCircle className="w-4 h-4 stroke-[2.5] shrink-0" />
                  <span className="truncate">
                    {isExternalMode
                      ? `Confirmar Manut. Externa (${stagedItems.length} ${stagedItems.length === 1 ? 'equipamento' : 'equipamentos'})`
                      : `Confirmar Calibração Completa (${stagedItems.length} ${stagedItems.length === 1 ? 'equipamento' : 'equipamentos'})`
                    }
                  </span>
                </button>
              ) : (
                <div className="text-[11px] text-slate-400 font-medium truncate text-right pr-1">
                  {equipments.length} cadastradas • Bipe para listar
                </div>
              )}
            </div>

          </div> {/* Fim do PAINEL DA DIREITA */}

        </div> {/* Fim do CORPO DO LEITOR (flex-col md:flex-row) */}

      </div>
    </div>
  );
}
