/**
 * gs1Parser.js
 * 
 * Parser especializado em Códigos de Barras e 2D Hospitalares Compostos
 * (GS1-128, GS1 DataMatrix / UDI, QR Code, Code 128, REF/SN com barra)
 * e Extração Inteligente de Número de Série (AI 21) preservando letras + números (ex: CN92358436).
 */

/**
 * Remove prefixos de simbologia de código de barras (AIM identifiers)
 * ]C1 = GS1-128, ]e0 = EAN, ]d2 = GS1 DataMatrix, ]Q3 = GS1 QR Code
 */
export function stripAimIdentifier(str) {
  if (!str) return '';
  return String(str).replace(/^\][A-Za-z0-9]{2}/, '');
}

/**
 * Verifica se a string é uma URL de QR Code (ex: Arkmeds)
 */
export function isQrCodeUrl(str) {
  if (!str) return false;
  const s = String(str).trim().toLowerCase();
  return s.startsWith('http://') || s.startsWith('https://') || s.includes('/qr_code/');
}

/**
 * Decompõe um código de barras / DataMatrix / QR composto em seus elementos individuais
 *
 * Exemplos suportados:
 * - "(01) 00884838053397 (21) CN92358436"
 * - "010088483805339721CN92358436" (UDI DataMatrix Philips sem parênteses!)
 * - "010498735073510210210901\u001d212109010096" (Terumo com FNC1)
 * - "018140/23616468" ou "REF/SN: 018140/23616468" (Fresenius Injectomat MC Agilia)
 * - "[REF] TE*LM835A07 [SN] 2109010096"
 */
export function parseCompositeBarcode(rawInput) {
  if (!rawInput) {
    return { isGS1: false, raw: '', serialNumber: null, gtin: null, lote: null, ref: null, allCandidates: [] };
  }

  const raw = String(rawInput).trim();
  const cleanedInput = stripAimIdentifier(raw);
  const candidatesSet = new Set();

  let gtin = null;
  let lote = null;
  let serialNumber = null;
  let ref = null;
  let isGS1 = false;

  // Se for URL (ex: QR Code Arkmeds), não tenta decompor como GS1
  if (isQrCodeUrl(cleanedInput)) {
    const tokenMatch = cleanedInput.match(/\/qr_code\/equipamento\/([A-Za-z0-9_\-]+)/i);
    if (tokenMatch && tokenMatch[1]) {
      candidatesSet.add(tokenMatch[1]);
    }
    return {
      isGS1: false,
      raw,
      serialNumber: null,
      gtin: null,
      lote: null,
      ref: null,
      allCandidates: Array.from(candidatesSet)
    };
  }

  // 1. Padrão REF/SN com barra (ex: Fresenius Injectomat "REF/SN: 018140/23616468" ou "018140/23616468")
  const refSnSlashMatch = cleanedInput.match(/^(?:REF\s*\/?\s*SN\s*[:\-]?\s*)?([A-Za-z0-9]{4,10})\s*\/\s*([A-Za-z0-9]{6,16})$/i);
  if (refSnSlashMatch) {
    ref = refSnSlashMatch[1].trim();
    serialNumber = refSnSlashMatch[2].trim();
    candidatesSet.add(ref);
    candidatesSet.add(serialNumber);
  }

  // 2. Extração por rótulos textuais comuns (ex: [SN] CN92358436, SN: 2109010096, [REF] 863321)
  const snLabelMatch = cleanedInput.match(/(?:\[SN\]|SN|NS|S\/N|N\/S|SERIAL)\s*[:\-]?\s*([A-Za-z0-9\-\.]{4,24})/i);
  if (snLabelMatch && snLabelMatch[1] && !serialNumber) {
    serialNumber = snLabelMatch[1].trim();
    candidatesSet.add(serialNumber);
  }

  const refLabelMatch = cleanedInput.match(/(?:\[REF\]|REF|MODEL|MODELO)\s*[:\-]?\s*([A-Za-z0-9\*\-\.]{3,20})/i);
  if (refLabelMatch && refLabelMatch[1] && !ref) {
    ref = refLabelMatch[1].trim();
    candidatesSet.add(ref);
  }

  // 3. Extração GS1 com Parênteses: (01) 00884838053397 (21) CN92358436
  if (cleanedInput.includes('(') && cleanedInput.includes(')')) {
    isGS1 = true;
    const aiRegex = /\((\d{2,4})\)\s*([^()]+)/g;
    let match;
    while ((match = aiRegex.exec(cleanedInput)) !== null) {
      const ai = match[1];
      const rawVal = match[2].trim();
      const firstLine = rawVal.split(/[\r\n\u001d\x1d]+/)[0].trim();
      const val = firstLine.split(/\s+/)[0].replace(/[^A-Za-z0-9\-\.\/]/g, '');

      if (!val) continue;

      if (ai === '21') {
        serialNumber = val;
        candidatesSet.add(val);
      } else if (ai === '01' || ai === '02') {
        gtin = val;
        candidatesSet.add(val);
      } else if (ai === '10') {
        lote = val;
        candidatesSet.add(val);
      } else {
        candidatesSet.add(val);
      }
    }
  }

  // 4. Extração GS1 com Separador de Grupo ASCII 29 (\u001d ou \x1d) — comum em DataMatrix / UDI
  if (!serialNumber && (cleanedInput.includes('\u001d') || cleanedInput.includes('\x1d'))) {
    isGS1 = true;
    const parts = cleanedInput.split(/[\u001d\x1d]+/);
    for (const part of parts) {
      let cursor = part.trim();
      while (cursor.length > 2) {
        if (cursor.startsWith('01') && cursor.length >= 16 && /^\d{14}/.test(cursor.substring(2, 16))) {
          gtin = cursor.substring(2, 16);
          candidatesSet.add(gtin);
          cursor = cursor.substring(16);
        } else if ((cursor.startsWith('11') || cursor.startsWith('13') || cursor.startsWith('15') || cursor.startsWith('17')) && cursor.length >= 8 && /^\d{6}/.test(cursor.substring(2, 8))) {
          cursor = cursor.substring(8);
        } else if (cursor.startsWith('21')) {
          serialNumber = cursor.substring(2).replace(/[^A-Za-z0-9\-\.]/g, '');
          if (serialNumber) candidatesSet.add(serialNumber);
          break;
        } else if (cursor.startsWith('10')) {
          lote = cursor.substring(2);
          if (lote) candidatesSet.add(lote);
          break;
        } else {
          break;
        }
      }
    }
  }

  // 5. Extração GS1 Plano sem parênteses e sem separador (preservando letras em AI 21 como CN92358436!)
  // Ex: "010088483805339721CN92358436" ou "010498735073510210210901212109010096"
  const compactAlnum = cleanedInput.replace(/[\s\u001d\x1d]+/g, '');
  if (!serialNumber && /^01\d{14}/.test(compactAlnum)) {
    isGS1 = true;
    gtin = compactAlnum.substring(2, 16);
    candidatesSet.add(gtin);

    let afterGtin = compactAlnum.substring(16);

    // Pula datas opcionais de tamanho fixo (11/13/15/17 + 6 dígitos) caso venham antes de 21
    let safety = 0;
    while (safety < 4 && /^(?:11|13|15|17)\d{6}/.test(afterGtin)) {
      afterGtin = afterGtin.substring(8);
      safety++;
    }

    // Padrão A: após GTIN (+ datas) vem direto 21 + Serial Alfanumérico (ex: 21CN92358436)
    if (afterGtin.startsWith('21') && afterGtin.length > 4) {
      serialNumber = afterGtin.substring(2);
      candidatesSet.add(serialNumber);
    }
    // Padrão B: após GTIN vem 10 (Lote de 6 a 8 caracteres) e depois 21 + Serial
    else if (afterGtin.startsWith('10')) {
      const after10 = afterGtin.substring(2);
      const idx21 = after10.indexOf('21', 4);
      if (idx21 !== -1 && idx21 <= 12) {
        lote = after10.substring(0, idx21);
        serialNumber = after10.substring(idx21 + 2);
        candidatesSet.add(lote);
        candidatesSet.add(serialNumber);
      } else if (after10.length > 6) {
        lote = after10.substring(0, 6);
        const rem = after10.substring(6);
        candidatesSet.add(lote);
        if (rem.startsWith('21')) {
          serialNumber = rem.substring(2);
          candidatesSet.add(serialNumber);
        }
      }
    }
  }

  // Fallback para dígitos puros com ocorrência isolada de AI 21
  const cleanDigitsOnly = cleanedInput.replace(/\D/g, '');
  if (!serialNumber && cleanDigitsOnly.length >= 20) {
    const match21 = cleanDigitsOnly.match(/(?:^|[^\d])21(\d{8,12})(?:$|[^\d])/);
    if (match21 && match21[1]) {
      serialNumber = match21[1];
      candidatesSet.add(serialNumber);
    }
  }

  // 6. Extração de seriais alfanuméricos médicos comuns (ex: CN92358436, IX520130900988, DB952D449625D0)
  const alnumSerialRuns = cleanedInput.match(/\b[A-Z]{1,4}\d{6,14}\b/gi) || [];
  for (const s of alnumSerialRuns) {
    candidatesSet.add(s.toUpperCase());
    if (!serialNumber) {
      serialNumber = s.toUpperCase();
    }
  }

  // 7. Extração de sequências numéricas de 7 a 12 dígitos (típicas de bombas médicas, ex: 23616468)
  const numberRuns = cleanedInput.match(/\b\d{7,12}\b/g) || [];
  for (const n of numberRuns) {
    candidatesSet.add(n);
    if (!serialNumber) {
      serialNumber = n;
    }
  }

  // 8. Extração de padrões de TAG hospitalar (ex: UTINHL-0045, SVHL-0015, CCHL-0075)
  const tagMatches = cleanedInput.match(/\b[A-Za-z]{2,8}\s*-\s*\d{3,6}\b/g) || [];
  for (const t of tagMatches) {
    candidatesSet.add(t.replace(/\s+/g, '').toUpperCase());
  }

  // Adiciona a string inteira limpa (caso não seja gigante como GS1 completo)
  const fullClean = cleanedInput.replace(/[^A-Za-z0-9]/g, '');
  if (fullClean) candidatesSet.add(fullClean);

  return {
    isGS1,
    raw,
    serialNumber,
    gtin,
    lote,
    ref,
    allCandidates: Array.from(candidatesSet)
  };
}

/**
 * Função inteligente que recebe qualquer código lido e tenta extrair especificamente
 * o número de série mais provável.
 */
export function extractCleanSerialNumber(code) {
  if (!code) return '';
  const parsed = parseCompositeBarcode(code);
  if (parsed.serialNumber) {
    return parsed.serialNumber;
  }
  return String(code).trim();
}
