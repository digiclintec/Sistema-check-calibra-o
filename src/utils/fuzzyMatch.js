import { parseCompositeBarcode, isQrCodeUrl } from './gs1Parser.js';
import { normalizeIdec } from './idecParser.js';

/**
 * Utilitário Avançado de Busca Inteligente e Decomposição de Códigos de Barras Hospitalares
 * 
 * Suporta:
 * 1. Códigos compostos com múltiplos números em um único código de barras (GS1, HIBCC, DataMatrix, 1D).
 * 2. Isolamento automático do Número de Série (AI 21) descartando GTIN (01) e Lote (10).
 * 3. Busca específica por IDEC (Identificação do Equipamento / Tag: ex: "CCHL-0075").
 * 4. Busca específica por Número de Série (ex: "2104010003").
 * 5. Extração automática de substrings, tokens e números contidos dentro de um código longo.
 */

/**
 * Extrai apenas números de uma string
 */
export function extractDigits(str) {
  if (!str) return '';
  return String(str).replace(/\D/g, '');
}

/**
 * Normaliza string removendo pontuações, espaços e caracteres especiais
 */
export function cleanAlphanumeric(str) {
  if (!str) return '';
  return String(str)
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Extrai todos os tokens, números e segmentos contidos dentro de um código composto longo
 */
export function extractTokensFromBarcode(rawCode) {
  if (!rawCode) return [];
  const text = String(rawCode).trim();
  const tokens = new Set();

  // 1. O código completo limpo
  const cleanFull = cleanAlphanumeric(text);
  if (cleanFull) tokens.add(cleanFull);

  // 2. Análise profunda de código GS1 composto (com ou sem parênteses)
  const gs1Parsed = parseCompositeBarcode(text);
  if (gs1Parsed.serialNumber) {
    tokens.add(cleanAlphanumeric(gs1Parsed.serialNumber));
  }
  if (gs1Parsed.ref) {
    tokens.add(cleanAlphanumeric(gs1Parsed.ref));
  }
  for (const cand of gs1Parsed.allCandidates) {
    const c = cleanAlphanumeric(cand);
    if (c.length >= 3) tokens.add(c);
  }

  // 3. Extração de Application Identifiers GS1 com parênteses: (01), (21), (8004), etc.
  const aiMatches = text.matchAll(/\((\d{2,4})\)([^()]+)/g);
  for (const m of aiMatches) {
    const val = cleanAlphanumeric(m[2]);
    if (val) tokens.add(val);
  }

  // 4. Divisão por separadores comuns: espaços, barras, traços, pontos, ponto-e-vírgula, vírgulas, quebras de linha
  const parts = text.split(/[\s\/\;\,\.\|\_\-\:\(\)\[\]]+/);
  for (const p of parts) {
    const c = cleanAlphanumeric(p);
    if (c.length >= 3) {
      tokens.add(c);
    }
  }

  // 5. Extração de todas as sequências de números com 6 ou mais dígitos (típicos de séries médicos)
  const digitSequences = text.match(/\d{6,}/g) || [];
  for (const seq of digitSequences) {
    tokens.add(seq);
  }

  return Array.from(tokens);
}

/**
 * Encontra o comprimento da maior sequência contígua de caracteres ou dígitos em comum
 */
export function longestCommonSubstringLength(s1, s2) {
  if (!s1 || !s2) return 0;
  const n = s1.length;
  const m = s2.length;
  let maxLen = 0;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
        if (dp[i][j] > maxLen) {
          maxLen = dp[i][j];
        }
      }
    }
  }
  return maxLen;
}

/**
 * Distância de Levenshtein para calcular proximidade geral de strings
 */
export function levenshteinDistance(s1, s2) {
  if (!s1) return s2 ? s2.length : 0;
  if (!s2) return s1.length;

  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * Avalia se o campo da bomba está contido ou coincide com o código lido ou algum dos seus tokens
 */
function evaluateFieldMatch(scannedRaw, fieldRaw, tokens = []) {
  if (!scannedRaw || !fieldRaw) return { score: 0, reason: '', confidence: 0, matchingDigits: 0, matchedSnippet: '' };

  const scannedStr = String(scannedRaw).trim();
  const fieldStr = String(fieldRaw).trim();

  const scannedClean = cleanAlphanumeric(scannedStr);
  const fieldClean = cleanAlphanumeric(fieldStr);

  const scannedDigits = extractDigits(scannedStr);
  const fieldDigits = extractDigits(fieldStr);

  // 1. Coincidência Exata Absoluta (100% de confiança)
  if (scannedClean === fieldClean && scannedClean.length > 0) {
    return {
      score: 1300,
      confidence: 100,
      matchingDigits: scannedDigits.length,
      matchedSnippet: fieldStr,
      reason: 'Correspondência 100% Exata'
    };
  }

  // 1b. Coincidência Canônica de IDEC Hospitalar (ex: "SVPHL-0010" === "SVPHL0010")
  const normScannedIdec = normalizeIdec(scannedStr);
  const normFieldIdec = normalizeIdec(fieldStr);
  if (normScannedIdec && normFieldIdec && normScannedIdec === normFieldIdec && normScannedIdec.length >= 4) {
    return {
      score: 1350,
      confidence: 100,
      matchingDigits: scannedDigits.length,
      matchedSnippet: fieldStr,
      reason: `IDEC do setor identificado: "${fieldStr}"`
    };
  }

  // 1b2. Coincidência de IDEC desconsiderando Zeros à Esquerda no número (ex: "SVHL-15" === "SVHL-0015")
  if (normScannedIdec && normFieldIdec) {
    const sMatch = normScannedIdec.match(/^([A-Z]+)-(\d+)$/);
    const fMatch = normFieldIdec.match(/^([A-Z]+)-(\d+)$/);
    if (sMatch && fMatch && sMatch[1] === fMatch[1]) {
      const sNum = sMatch[2].replace(/^0+/, '');
      const fNum = fMatch[2].replace(/^0+/, '');
      if (sNum && fNum && sNum === fNum) {
        return {
          score: 1345,
          confidence: 100,
          matchingDigits: sMatch[2].length,
          matchedSnippet: fieldStr,
          reason: `IDEC correspondente: "${fieldStr}"`
        };
      }
    }
  }

  // 1c. Coincidência Numérica de Patrimônio desconsiderando Zeros à Esquerda (ex: código de barras "0045812" === "45812")
  const normScannedNoZeros = scannedDigits.replace(/^0+/, '');
  const normFieldNoZeros = fieldDigits.replace(/^0+/, '');
  if (normScannedNoZeros && normFieldNoZeros && normScannedNoZeros === normFieldNoZeros && normScannedNoZeros.length >= 2) {
    return {
      score: 1320,
      confidence: 100,
      matchingDigits: normScannedNoZeros.length,
      matchedSnippet: fieldStr,
      reason: `Patrimônio / Numeração correspondente: "${fieldStr}"`
    };
  }

  // 2. Extração Inteligente de GS1 (AI 21 = Número de Série)
  const gs1Data = parseCompositeBarcode(scannedStr);
  if (gs1Data.serialNumber) {
    const cleanGs1Serial = cleanAlphanumeric(gs1Data.serialNumber);
    if (cleanGs1Serial === fieldClean) {
      return {
        score: 1250 + fieldClean.length * 5,
        confidence: 100,
        matchingDigits: fieldDigits.length,
        matchedSnippet: gs1Data.serialNumber,
        reason: `Número de Série (AI 21) identificado com precisão: "${fieldStr}"`
      };
    }
  }

  // 3. Contenção Direta Total: O código longo lido CONTÉM integralmente o campo cadastrado
  // Exemplo: O código lido tem 36 caracteres e inclui perfeitamente a série "2109010096" ou tag "UTIPHL-0047"
  if (fieldClean.length >= 5 && scannedClean.includes(fieldClean)) {
    return {
      score: 1200 + fieldClean.length * 5,
      confidence: 100,
      matchingDigits: fieldDigits.length,
      matchedSnippet: fieldStr,
      reason: `"${fieldStr}" localizado integralmente dentro do código composto`
    };
  }

  // 4. Contenção Total de Dígitos (para números de série com 6 ou mais dígitos)
  if (fieldDigits.length >= 6 && scannedDigits.includes(fieldDigits)) {
    return {
      score: 1180 + fieldDigits.length * 5,
      confidence: 99,
      matchingDigits: fieldDigits.length,
      matchedSnippet: fieldDigits,
      reason: `Todos os ${fieldDigits.length} dígitos do número de série estão presentes no código de barras`
    };
  }

  // 4b. Correspondência Inteligente de IDEC / Tag por Dígitos ou Sufixo (ex: "0047", "047" ou "47" casa com "UTIPHL-0047")
  if (scannedDigits.length >= 2 && fieldDigits.length >= 2) {
    if (fieldDigits === scannedDigits) {
      return {
        score: 1150 + scannedDigits.length * 10,
        confidence: 98,
        matchingDigits: scannedDigits.length,
        matchedSnippet: fieldStr,
        reason: `IDEC / Numeração idêntica encontrada: "${fieldStr}"`
      };
    } else if (fieldDigits.endsWith(scannedDigits)) {
      return {
        score: 1000 + scannedDigits.length * 15,
        confidence: 94,
        matchingDigits: scannedDigits.length,
        matchedSnippet: fieldStr,
        reason: `Final do IDEC / Tag (${scannedDigits}) coincide com "${fieldStr}"`
      };
    }
  }

  // 4c. O campo da planilha CONTÉM o código lido (ex: busca por "HL-0047" ou "0047" dentro de "UTIPHL-0047")
  if (scannedClean.length >= 3 && fieldClean.includes(scannedClean)) {
    const ratio = Math.round((scannedClean.length / fieldClean.length) * 100);
    return {
      score: 950 + scannedClean.length * 15,
      confidence: Math.max(ratio, 90),
      matchingDigits: Math.min(scannedDigits.length, fieldDigits.length),
      matchedSnippet: scannedStr,
      reason: `Código lido faz parte do cadastro "${fieldStr}"`
    };
  }

  // 5. Token exato extraído de código composto
  for (const t of tokens) {
    if (t === fieldClean && fieldClean.length >= 4) {
      return {
        score: 1100 + fieldClean.length * 3,
        confidence: 98,
        matchingDigits: fieldDigits.length,
        matchedSnippet: fieldStr,
        reason: `Encontrado exatamente no código composto: "${fieldStr}"`
      };
    }
  }

  // 6. Substring Contígua / Match Parcial de Dígitos (apenas quando não há match total)
  if (scannedDigits.length >= 4 && fieldDigits.length >= 4) {
    const commonDigits = longestCommonSubstringLength(scannedDigits, fieldDigits);
    const maxDigits = Math.max(scannedDigits.length, fieldDigits.length);

    // Se pelo menos 80% dos dígitos do campo coincidem
    if (commonDigits >= 6 && commonDigits >= Math.round(fieldDigits.length * 0.8)) {
      const ratio = commonDigits / fieldDigits.length;
      const confidence = Math.round(ratio * 90);
      return {
        score: Math.round(ratio * 600) + (commonDigits * 10),
        confidence,
        matchingDigits: commonDigits,
        matchedSnippet: fieldDigits.substring(0, commonDigits),
        reason: `${commonDigits} dígitos sequenciais idênticos (${confidence}% similar)`
      };
    }
  }

  // 7. O campo da planilha CONTÉM o código lido (apenas se tiver comprimento significativo)
  if (scannedClean.length >= 6 && fieldClean.includes(scannedClean)) {
    const ratio = Math.round((scannedClean.length / fieldClean.length) * 100);
    return {
      score: 750 + scannedClean.length,
      confidence: Math.max(ratio, 80),
      matchingDigits: Math.min(scannedDigits.length, fieldDigits.length),
      matchedSnippet: scannedStr,
      reason: `Código lido faz parte do cadastro (${scannedClean.length} caracteres)`
    };
  }

  // 8. Proximidade por distância de Levenshtein
  if (scannedClean.length >= 6 && fieldClean.length >= 6) {
    const dist = levenshteinDistance(scannedClean, fieldClean);
    const maxLen = Math.max(scannedClean.length, fieldClean.length);
    const similarity = 1 - (dist / maxLen);

    if (similarity >= 0.75) {
      const confidence = Math.round(similarity * 100);
      return {
        score: Math.round(similarity * 500),
        confidence,
        matchingDigits: Math.max(0, maxLen - dist),
        matchedSnippet: fieldStr,
        reason: `Aproximado com ${confidence}% de similaridade`
      };
    }
  }

  return { score: 0, confidence: 0, matchingDigits: 0, matchedSnippet: '', reason: '' };
}

/**
 * Encontra os melhores candidatos de equipamentos para o código de barras lido.
 * 
 * @param {string} scannedCode - Texto ou código de barras lido (simples ou composto)
 * @param {Array} equipments - Lista de equipamentos do hospital
 * @param {string} searchTarget - 'all' (automático) | 'idec' (somente Identificação/Tag) | 'serie' (somente Série)
 * @returns {Array} Lista de candidatos ordenados por relevância
 */
export function findBestEquipmentMatches(scannedCode, equipments = [], searchTarget = 'all') {
  if (!scannedCode || !Array.isArray(equipments) || equipments.length === 0) {
    return [];
  }

  const cleanScan = String(scannedCode).trim();
  if (cleanScan.length < 2) return [];

  const isUrlScan = isQrCodeUrl(cleanScan);
  const qrTokenMatch = isUrlScan ? cleanScan.match(/\/qr_code\/equipamento\/([A-Za-z0-9_\-]+)/i) : null;
  const scannedQrToken = qrTokenMatch ? qrTokenMatch[1].trim() : '';

  // Extrai todos os tokens e substrings do código lido
  const tokens = extractTokensFromBarcode(cleanScan);
  const candidates = [];

  for (let i = 0; i < equipments.length; i++) {
    const item = equipments[i];
    let bestFieldMatch = { score: 0, confidence: 0, matchingDigits: 0, matchedSnippet: '', reason: '', field: '' };

    // Se o código lido é uma URL de QR Code (ex: Arkmeds), só compara estritamente com campos de QR/ID Arkmeds
    // para evitar falso positivo (ex: token "001005" colidindo com tag "UTIAHL-1005")
    if (isUrlScan) {
      const qrFields = [
        { name: 'URL QR Arkmeds', value: item.arkmedsQrUrl },
        { name: 'QR Code Arkmeds', value: item.arkmedsQrToken },
        { name: 'Código de Barras', value: item.codigoBarras }
      ];
      for (const tf of qrFields) {
        if (!tf.value) continue;
        const fVal = String(tf.value).trim();
        if (
          fVal.toLowerCase() === cleanScan.toLowerCase() ||
          (scannedQrToken && fVal.replace(/^0+/, '') === scannedQrToken.replace(/^0+/, '') && scannedQrToken.length >= 3)
        ) {
          bestFieldMatch = {
            score: 1400,
            confidence: 100,
            matchingDigits: scannedQrToken.length,
            matchedSnippet: fVal,
            reason: 'QR Code Arkmeds correspondente',
            field: tf.name,
            fieldValue: fVal
          };
          break;
        }
      }
      if (bestFieldMatch.score >= 400) {
        candidates.push({
          equipment: item,
          score: bestFieldMatch.score,
          confidence: bestFieldMatch.confidence,
          matchingDigits: bestFieldMatch.matchingDigits,
          matchedField: bestFieldMatch.field,
          matchedValue: bestFieldMatch.fieldValue,
          matchedSnippet: bestFieldMatch.matchedSnippet,
          reason: bestFieldMatch.reason,
          isExact: true
        });
      }
      continue;
    }

    // Define quais campos testar de acordo com o modo escolhido
    const testFields = [];

    // Campos de IDEC / Identificação / Tag / Patrimônio
    if (searchTarget === 'all' || searchTarget === 'idec' || searchTarget === 'patrimonio') {
      testFields.push(
        { name: 'Patrimônio', value: item.patrimonio || item._originalRow?.['Patrimônio'] || item._originalRow?.['Patrimonio'] || item._originalRow?.['Tombamento'] },
        { name: 'IDEC / Tag', value: item.tag },
        { name: 'Identificação Original', value: item._originalRow?.['Identificação'] || item._originalRow?.['Identificacao'] },
        { name: 'ID do Sistema', value: item.id },
        { name: 'ID Arkmeds', value: item.arkmedsId },
        { name: 'QR Code Arkmeds', value: item.arkmedsQrToken },
        { name: 'URL QR Arkmeds', value: item.arkmedsQrUrl }
      );
    }

    // Campos de Número de Série e Códigos de Barras de Patrimônio
    if (searchTarget === 'all' || searchTarget === 'serie' || searchTarget === 'patrimonio') {
      testFields.push(
        { name: 'Patrimônio', value: item.patrimonio || item._originalRow?.['Patrimônio'] || item._originalRow?.['Patrimonio'] || item._originalRow?.['Tombamento'] },
        { name: 'Número de Série', value: item.serie },
        { name: 'Série Original', value: item._originalRow?.['Número de Série'] || item._originalRow?.['Numero de Serie'] },
        { name: 'Código de Barras', value: item.codigoBarras }
      );
    }

    // Avalia cada campo para este equipamento
    for (const tf of testFields) {
      if (!tf.value) continue;
      const res = evaluateFieldMatch(cleanScan, tf.value, tokens);
      if (res.score > bestFieldMatch.score) {
        bestFieldMatch = {
          ...res,
          field: tf.name,
          fieldValue: String(tf.value)
        };
      }
    }

    // Se encontrou similaridade suficiente
    if (bestFieldMatch.score >= 400 || bestFieldMatch.confidence >= 50) {
      candidates.push({
        equipment: item,
        score: bestFieldMatch.score,
        confidence: bestFieldMatch.confidence,
        matchingDigits: bestFieldMatch.matchingDigits,
        matchedField: bestFieldMatch.field,
        matchedValue: bestFieldMatch.fieldValue,
        matchedSnippet: bestFieldMatch.matchedSnippet,
        reason: bestFieldMatch.reason,
        isExact: bestFieldMatch.confidence >= 99
      });
    }
  }

  // Ordena pelo maior score (mais específico e com maior proximidade)
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.matchingDigits !== a.matchingDigits) return b.matchingDigits - a.matchingDigits;
    if (a.equipment.checado !== b.equipment.checado) {
      return a.equipment.checado ? 1 : -1;
    }
    return 0;
  });

  return candidates;
}
