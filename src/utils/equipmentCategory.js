/**
 * Classificação inteligente de categorias de equipamentos médico-hospitalares e laboratoriais.
 * Compatível com frontend (Vite/React) e backend (Node ESM).
 */

const normalizeCategoryText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const EQUIPMENT_CATEGORIES = [
  {
    id: 'ventilador',
    label: 'Ventilador Pulmonar',
    shortLabel: 'Ventilador',
    keywords: [
      'ventilador pulmonar',
      'ventilador',
      'respirador',
      'ventilacao mecanica',
      'cpap',
      'bipap',
      'carro de anestesia',
      'aparelho de anestesia',
      'anestesia'
    ],
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
  },
  {
    id: 'bomba_infusao',
    label: 'Bomba de Infusão',
    shortLabel: 'Bomba de Infusão',
    keywords: [
      'bomba de infusao',
      'bomba infusao',
      'bomba de seringa',
      'bomba seringa',
      'bomba peristaltica',
      'injectomat',
      'perfusor',
      'volumat',
      'samtronic',
      'lifemed',
      'infusomat',
      'bomba'
    ],
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
  },
  {
    id: 'monitor',
    label: 'Monitor Multiparâmetro',
    shortLabel: 'Monitor',
    keywords: [
      'monitor multiparam',
      'monitor de sinais',
      'sinais vitais',
      'monitor fetal',
      'cardiotocografo',
      'capnografo',
      'monitor'
    ],
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
  },
  {
    id: 'micropipeta',
    label: 'Micropipeta',
    shortLabel: 'Micropipeta',
    keywords: [
      'micropipeta',
      'micro pipeta',
      'micro-pipeta',
      'pipeta',
      'pipetador'
    ],
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30'
  },
  {
    id: 'desfibrilador',
    label: 'Desfibrilador / Cardioversor',
    shortLabel: 'Desfibrilador',
    keywords: [
      'desfibrilador',
      'cardioversor',
      'dea',
      'marcapasso'
    ],
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
  },
  {
    id: 'oximetro',
    label: 'Oxímetro de Pulso',
    shortLabel: 'Oxímetro',
    keywords: [
      'oximetro',
      'saturometro',
      'spo2'
    ],
    badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'
  },
  {
    id: 'ecg',
    label: 'Eletrocardiógrafo / ECG',
    shortLabel: 'Eletrocardiógrafo',
    keywords: [
      'eletrocardiografo',
      'ecg',
      'eletroencefalografo',
      'eeg',
      'holter'
    ],
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
  },
  {
    id: 'bisturi',
    label: 'Bisturi Elétrico',
    shortLabel: 'Bisturi Elétrico',
    keywords: [
      'bisturi',
      'eletrocauterio',
      'eletrocirurg'
    ],
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30'
  },
  {
    id: 'termometro',
    label: 'Termômetro / Higrômetro',
    shortLabel: 'Termômetro',
    keywords: [
      'termometro',
      'termo-higrometro',
      'termohigrometro',
      'termo higrometro',
      'higrometro',
      'datalogger',
      'data logger'
    ],
    badgeClass: 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30'
  },
  {
    id: 'neonatologia',
    label: 'Incubadora / Neonatologia',
    shortLabel: 'Neonatologia',
    keywords: [
      'incubadora',
      'berco aquecido',
      'fototerapia',
      'reanimador neonatal',
      'babypuff'
    ],
    badgeClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30'
  },
  {
    id: 'autoclave',
    label: 'Autoclave / Esterilização',
    shortLabel: 'Esterilização',
    keywords: [
      'autoclave',
      'esterilizad',
      'termodesinfectora',
      'lavadora ultrassonica',
      'seladora',
      'estufa',
      'cme'
    ],
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30'
  },
  {
    id: 'centrifuga',
    label: 'Centrífuga / Laboratório',
    shortLabel: 'Laboratório',
    keywords: [
      'centrifuga',
      'agitador',
      'vortex',
      'homogeneizador',
      'banho maria',
      'banho-maria',
      'espectrofotometro',
      'analisador',
      'microscopio'
    ],
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30'
  },
  {
    id: 'balanca',
    label: 'Balança',
    shortLabel: 'Balança',
    keywords: [
      'balanca',
      'antropometr'
    ],
    badgeClass: 'bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30'
  },
  {
    id: 'aspirador',
    label: 'Aspirador / Gases Medicinais',
    shortLabel: 'Aspirador / Gases',
    keywords: [
      'aspirador',
      'vacuometro',
      'fluxometro',
      'manometro',
      'nebulizador',
      'concentrador de oxigenio'
    ],
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
  },
  {
    id: 'foco_mesa',
    label: 'Foco / Mesa Cirúrgica',
    shortLabel: 'Foco / Mesa',
    keywords: [
      'foco cirurgico',
      'foco clinico',
      'mesa cirurgica',
      'cama hospitalar',
      'maca'
    ],
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
  },
  {
    id: 'imagem',
    label: 'Imagem / Endoscopia / Raio-X',
    shortLabel: 'Imagem / RX',
    keywords: [
      'raio x',
      'raio-x',
      'raiox',
      'ultrassom',
      'ecografo',
      'endoscop',
      'videoendoscop',
      'arco cirurgic'
    ],
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
  }
];

export const DEFAULT_CATEGORY = {
  id: 'outros',
  label: 'Outros Equipamentos',
  shortLabel: 'Outros',
  badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30'
};

/**
 * Resolve a categoria real do equipamento a partir de `eq.categoria` explícita
 * ou por detecção automática do nome/modelo/tipo.
 */
export function detectEquipmentCategory(equipmentOrName, explicitCategory = '') {
  const rawExplicit =
    typeof equipmentOrName === 'object' && equipmentOrName !== null
      ? (explicitCategory || equipmentOrName.categoria || '')
      : explicitCategory;

  const cleanExplicit = String(rawExplicit || '').trim();
  const normExplicit = normalizeCategoryText(cleanExplicit);

  if (cleanExplicit && normExplicit !== 'automatico' && normExplicit !== 'auto') {
    const matchedByExplicit = EQUIPMENT_CATEGORIES.find(
      (cat) => cat.id === normExplicit || normalizeCategoryText(cat.label) === normExplicit || normalizeCategoryText(cat.shortLabel) === normExplicit
    );
    if (matchedByExplicit) {
      return matchedByExplicit;
    }
    return {
      id: `custom_${normExplicit.replace(/\s+/g, '_')}`,
      label: cleanExplicit,
      shortLabel: cleanExplicit,
      badgeClass: 'bg-primary/10 text-primary border-primary/30'
    };
  }

  const combinedText =
    typeof equipmentOrName === 'object' && equipmentOrName !== null
      ? `${equipmentOrName.equipamento || equipmentOrName.nome || ''} ${equipmentOrName.modelo || ''} ${equipmentOrName.tipo || ''}`
      : String(equipmentOrName || '');

  const normText = normalizeCategoryText(combinedText);
  if (!normText) return DEFAULT_CATEGORY;

  for (const cat of EQUIPMENT_CATEGORIES) {
    if (cat.keywords.some((kw) => normText.includes(kw))) {
      return cat;
    }
  }

  return DEFAULT_CATEGORY;
}

export function getEquipmentDisplayName(eq) {
  return String(eq?.equipamento || eq?.nome || 'Equipamento Médico').trim();
}

export function getCategoryBreakdown(equipments = []) {
  const countsMap = new Map();

  for (const eq of equipments) {
    const cat = detectEquipmentCategory(eq);
    const prev = countsMap.get(cat.id);
    if (prev) {
      prev.count += 1;
    } else {
      countsMap.set(cat.id, {
        id: cat.id,
        label: cat.label,
        shortLabel: cat.shortLabel,
        badgeClass: cat.badgeClass,
        count: 1
      });
    }
  }

  return Array.from(countsMap.values()).sort((a, b) => {
    if (a.id === 'outros') return 1;
    if (b.id === 'outros') return -1;
    return b.count - a.count || a.label.localeCompare(b.label, 'pt-BR');
  });
}
