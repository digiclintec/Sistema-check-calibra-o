/**
 * Serviço de Integração Arkmeds (Modo Consulta e Sincronização - SOMENTE LEITURA)
 * 
 * ATENÇÃO: Nenhuma alteração, exclusão ou edição é realizada no sistema Arkmeds.
 * Todas as operações são exclusivamente de leitura (GET) para consulta de QR Codes e sincronização.
 */
import { detectEquipmentCategory } from '../src/utils/equipmentCategory.js';

let cachedSessionCookie = null;
let cachedSessionExpiry = 0;
let loginInProgressPromise = null;

const BASE_URL = process.env.ARKMEDS_BASE_URL || 'https://hifaclinica.arkmeds.com';
const ARKMEDS_EMAIL = process.env.ARKMEDS_EMAIL || 'rodrigo@engemedica.com.br';
const ARKMEDS_PASSWORD = process.env.ARKMEDS_PASSWORD || 'hifa123';

/**
 * Autentica no Arkmeds e obtém sessionid ativo (com cache de 45 minutos)
 */
export async function getArkmedsSession(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedSessionCookie && cachedSessionExpiry > now) {
    return cachedSessionCookie;
  }

  // Evita múltiplas chamadas simultâneas de login
  if (loginInProgressPromise) {
    return loginInProgressPromise;
  }

  loginInProgressPromise = (async () => {
    try {
      const loginUrl = `${BASE_URL}/usuarios/conectar`;
      
      // 1. Obtém formulário de login e token CSRF
      const getRes = await fetch(loginUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
        }
      });

      const setCookies = getRes.headers.getSetCookie 
        ? getRes.headers.getSetCookie() 
        : [getRes.headers.get('set-cookie') || ''];
      
      let csrfToken = '';
      for (const sc of setCookies) {
        const m = sc.match(/csrftoken=([^;]+)/);
        if (m) {
          csrfToken = m[1];
          break;
        }
      }

      if (!csrfToken) {
        throw new Error('Não foi possível obter o token CSRF do Arkmeds.');
      }

      // 2. Realiza POST de autenticação (somente para iniciar a sessão de consulta)
      const formParams = new URLSearchParams();
      formParams.append('csrfmiddlewaretoken', csrfToken);
      formParams.append('username', ARKMEDS_EMAIL);
      formParams.append('password', ARKMEDS_PASSWORD);

      const postRes = await fetch(loginUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Cookie': `csrftoken=${csrfToken}`,
          'Referer': loginUrl,
          'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
        },
        body: formParams.toString(),
        redirect: 'manual'
      });

      const postCookies = postRes.headers.getSetCookie 
        ? postRes.headers.getSetCookie() 
        : [postRes.headers.get('set-cookie') || ''];

      let sessionId = '';
      for (const sc of postCookies) {
        const m = sc.match(/sessionid=([^;]+)/);
        if (m) {
          sessionId = m[1];
          break;
        }
      }

      if (!sessionId) {
        const responseBody = await postRes.text().catch(() => '');
        if (responseBody.includes('incorret')) {
          throw new Error('Credenciais do Arkmeds incorretas.');
        }
        throw new Error('Falha ao autenticar no Arkmeds (sessão não criada).');
      }

      cachedSessionCookie = `sessionid=${sessionId}; csrftoken=${csrfToken}`;
      cachedSessionExpiry = now + (45 * 60 * 1000); // 45 minutos de validade
      return cachedSessionCookie;
    } finally {
      loginInProgressPromise = null;
    }
  })();

  return loginInProgressPromise;
}

/**
 * Normaliza e resolve um QR Code da Arkmeds
 * Aceita URL completa, caminho relativo ou token numérico (ex: "001005")
 */
export async function resolveArkmedsQrCode(qrCodeInput) {
  if (!qrCodeInput) throw new Error('Código do QR Code não informado.');
  
  const raw = String(qrCodeInput).trim();
  let qrUrl = '';

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    qrUrl = raw;
  } else if (raw.startsWith('/qr_code/')) {
    qrUrl = `${BASE_URL}${raw}`;
  } else if (/^\d+$/.test(raw)) {
    qrUrl = `${BASE_URL}/qr_code/equipamento/${raw}/`;
  } else {
    // Tenta encontrar o token dentro de string composta
    const m = raw.match(/\/qr_code\/equipamento\/([a-zA-Z0-9_\-]+)/i);
    if (m) {
      qrUrl = `${BASE_URL}/qr_code/equipamento/${m[1]}/`;
    } else {
      qrUrl = `${BASE_URL}/qr_code/equipamento/${raw}/`;
    }
  }

  // Garante barra final
  if (!qrUrl.endsWith('/')) qrUrl += '/';

  const session = await getArkmedsSession();

  // Executa GET com redirecionamento manual para obter o Location do equipamento
  const qrRes = await fetch(qrUrl, {
    method: 'GET',
    headers: {
      'Cookie': session,
      'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
    },
    redirect: 'manual'
  });

  const targetLocation = qrRes.headers.get('Location') || qrRes.headers.get('location');
  
  // Se redirecionou de volta para conectar, a sessão pode ter expirado; tenta renovar uma vez
  if (targetLocation && targetLocation.includes('/usuarios/conectar')) {
    const freshSession = await getArkmedsSession(true);
    const retryRes = await fetch(qrUrl, {
      method: 'GET',
      headers: {
        'Cookie': freshSession,
        'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
      },
      redirect: 'manual'
    });
    const retryLocation = retryRes.headers.get('Location') || retryRes.headers.get('location');
    if (!retryLocation) {
      throw new Error('QR Code não encontrado ou inválido no Arkmeds.');
    }
    return processResolvedLocation(retryLocation, freshSession, qrUrl);
  }

  if (!targetLocation) {
    throw new Error('QR Code não redirecionou para um equipamento válido no Arkmeds.');
  }

  return processResolvedLocation(targetLocation, session, qrUrl);
}

/**
 * Processa a URL de destino da ficha do equipamento no Arkmeds
 */
async function processResolvedLocation(locationUrl, session, originalQrUrl) {
  // Extrai o ID do equipamento da URL (ex: /cadastros/equipamento/visual/3538)
  const idMatch = locationUrl.match(/\/cadastros\/equipamento\/visual\/(\d+)/i);
  const arkmedsId = idMatch ? idMatch[1] : null;

  let fullVisualUrl = locationUrl.startsWith('http') ? locationUrl : `${BASE_URL}${locationUrl}`;
  if (!fullVisualUrl.endsWith('/')) fullVisualUrl += '/';

  // Consulta os detalhes da ficha (SOMENTE LEITURA)
  const visRes = await fetch(fullVisualUrl, {
    headers: {
      'Cookie': session,
      'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
    }
  });

  if (!visRes.ok) {
    throw new Error(`Falha ao carregar detalhes do equipamento no Arkmeds (Status ${visRes.status})`);
  }

  const html = await visRes.text();

  // Extração universal dos pares chave: valor dos blocos <p><strong>Campo: </strong>Valor</p>
  const fields = {};
  const matches = html.matchAll(/<strong[^>]*>([^<:]+):?\s*<\/strong>\s*([^<]+)</gi);
  for (const m of matches) {
    const rawKey = m[1].trim();
    const normalizedKey = rawKey.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    fields[normalizedKey] = m[2].trim();
  }

  // Extrai o título principal do equipamento (<h2 class="sub-title">Nome</h2>)
  const titleMatch = html.match(/<h[1234][^>]*class=[\"'][^\"']*sub-title[^\"']*[\"'][^>]*>([^<]+)<\/h[1234]>/i) ||
                     html.match(/<h[234][^>]*class=[\"'][^\"']*widget-header[^\"']*[\"'][^>]*>([\s\S]*?)<\/h[234]>/i);

  const rawTitle = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : '';

  const tipo = fields['tipo'] || fields['tipo de equipamento'] || '';
  const modelo = fields['modelo'] || '';
  const fabricante = fields['fabricante'] || '';
  const serie = fields['numero de serie'] || fields['serie'] || '';
  const identificacao = fields['identificacao'] || fields['tag'] || '';
  const patrimonio = fields['patrimonio'] || fields['tombamento'] || '';
  const proprietario = fields['proprietario'] || '';
  const estado = fields['estado'] || 'Ativo';
  const anvisa = fields['registro anvisa'] || fields['anvisa'] || '';
  const dataAquisicao = fields['data de aquisicao'] || '';

  // Determina o nome do equipamento de forma limpa
  let equipamentoNome = rawTitle || [tipo, fabricante, modelo].filter(Boolean).join(' ');
  if (!equipamentoNome || equipamentoNome.toLowerCase().includes('deprecia')) {
    equipamentoNome = [tipo, fabricante, modelo].filter(Boolean).join(' ') || tipo || 'Equipamento Hospitalar';
  }

  // Extrai setor e hospital a partir do Proprietário (ex: "UTI ADULTO - HOSPITAL GERAL DR. LUIZ BUAIZ")
  let setor = proprietario;
  let hospital = '';
  if (proprietario.includes(' - ')) {
    const parts = proprietario.split(' - ');
    setor = parts[0].trim();
    hospital = parts.slice(1).join(' - ').trim();
  }

  // Extrai visitas programadas (planos em que o equipamento está cadastrado)
  const visitasProgramadas = [];
  const visSectionMatch = html.match(/Visitas Programadas[\s\S]*?<table[^>]*>([\s\S]*?)<\/table>/i);
  if (visSectionMatch) {
    const rows = [...visSectionMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
    for (const r of rows) {
      const cells = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1].replace(/<[^>]+>/g, '').trim());
      if (cells.length >= 3) {
        visitasProgramadas.push({
          plano: cells[0],
          periodoPrevisto: cells[1],
          tipoServico: cells[2]
        });
      }
    }
  }

  // Extrai histórico completo de Ordens de Serviço (OS) via API dedicada do Arkmeds
  let ordensServico = [];
  if (arkmedsId) {
    try {
      const osUrl = `${BASE_URL}/cadastros/apis/os_equipamento_paginada/?draw=1&start=0&length=100&equipamento=${arkmedsId}`;
      const osRes = await fetch(osUrl, {
        headers: {
          'Cookie': session,
          'X-Requested-With': 'XMLHttpRequest',
          'Referer': fullVisualUrl,
          'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
        }
      });
      if (osRes.ok) {
        const osJson = await osRes.json();
        ordensServico = (osJson.data || []).map(os => ({
          id: os.id,
          numero: os.numero,
          estado: os.estado,
          tipoServico: os.tipo_servico,
          titulo: os.titulo,
          problema: os.problema,
          responsavel: os.responsavel,
          solicitante: os.solicitante,
          prioridade: os.prioridade,
          dataCriacao: os.data_criacao,
          dataConclusao: os.data_conclusao,
          pdfUrl: os.print_url ? `${BASE_URL}${os.print_url}` : null,
          visualUrl: `${BASE_URL}/ordem_servico/visual/${os.id}/`
        }));
      }
    } catch (osErr) {
      console.warn('[Arkmeds] Falha ao consultar Ordens de Serviço para equipamento', arkmedsId, osErr.message);
    }
  }

  // Destaque para a última Ordem de Serviço (a mais recente cadastrada)
  const ultimaOrdemServico = ordensServico.length > 0 ? ordensServico[0] : null;

  // Token numérico extraído do QR Code original
  const tokenMatch = originalQrUrl ? originalQrUrl.match(/\/qr_code\/equipamento\/([a-zA-Z0-9_\-]+)/i) : null;
  const qrToken = tokenMatch ? tokenMatch[1] : '';

  return {
    success: true,
    arkmedsId: arkmedsId || fields['id'] || '',
    qrCodeToken: qrToken,
    qrCodeUrl: originalQrUrl,
    visualUrl: fullVisualUrl,
    equipamento: equipamentoNome,
    tipo,
    fabricante,
    modelo,
    serie,
    tag: identificacao,
    patrimonio: patrimonio && patrimonio !== 'N/A' ? patrimonio : '',
    proprietario,
    setor,
    hospital,
    estado,
    anvisa,
    dataAquisicao,
    rawFields: fields,
    visitasProgramadas,
    ordensServico,
    ultimaOrdemServico,
    // Formato pronto para inserção no CalibraCheck
    calibraCheckPayload: {
      id: `ARK-${arkmedsId || identificacao || serie || patrimonio}`,
      arkmedsId: arkmedsId || '',
      arkmedsQrToken: qrToken,
      arkmedsQrUrl: originalQrUrl,
      codigoBarras: serie || identificacao || patrimonio || arkmedsId || qrToken,
      tag: identificacao || `TAG-${arkmedsId}`,
      patrimonio: patrimonio && patrimonio !== 'N/A' ? patrimonio : '',
      equipamento: equipamentoNome,
      fabricante,
      modelo,
      serie,
      setor: setor || 'Geral',
      validadeCalibracao: 'N/A',
      statusCalibracao: 'Válido',
      checado: false,
      dataCheck: null,
      observacao: `Importado do Arkmeds (ID: ${arkmedsId || qrToken})`,
      origem: 'arkmeds'
    }
  };
}

/**
 * Consulta Universal Completa de Equipamento no Arkmeds (SOMENTE LEITURA)
 * Pesquisa em todos os hospitais e setores por QR Code, ID Arkmeds, Tag, Número de Série ou termo livre.
 */
export async function searchArkmedsEquipmentUniversal(searchTerm) {
  if (!searchTerm) throw new Error('Termo de busca não informado.');
  const query = String(searchTerm).trim();
  const session = await getArkmedsSession();

  // 1. Se for URL de QR code ou caminho
  if (query.includes('/qr_code/') || query.startsWith('http://') || query.startsWith('https://')) {
    return resolveArkmedsQrCode(query);
  }

  // 2. Se for número puro (pode ser QR Token como 001005 ou ID Arkmeds como 3538)
  if (/^\d+$/.test(query)) {
    // Tenta primeiro como QR Code token
    try {
      const qrRes = await fetch(`${BASE_URL}/qr_code/equipamento/${query}/`, {
        headers: { 
          'Cookie': session,
          'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
        },
        redirect: 'manual'
      });
      const loc = qrRes.headers.get('Location') || qrRes.headers.get('location');
      if (loc && loc.includes('/visual/')) {
        return processResolvedLocation(loc, session, `${BASE_URL}/qr_code/equipamento/${query}/`);
      }
    } catch {}

    // Tenta diretamente como ID visual
    try {
      const visRes = await fetch(`${BASE_URL}/cadastros/equipamento/visual/${query}/`, {
        headers: { 
          'Cookie': session,
          'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
        }
      });
      if (visRes.ok) {
        return processResolvedLocation(`/cadastros/equipamento/visual/${query}/`, session, '');
      }
    } catch {}
  }

  // 3. Busca por identificacao / tag
  try {
    const tagRes = await fetch(`${BASE_URL}/cadastros/equipamento/?identificacao=${encodeURIComponent(query)}`, {
      headers: { 
        'Cookie': session,
        'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
      }
    });
    const tagHtml = await tagRes.text();
    let m = tagHtml.match(/href=[\"\']visual\/(\d+)\/[\"\']/i) || tagHtml.match(/\/cadastros\/equipamento\/visual\/(\d+)\//i);
    if (m) {
      return processResolvedLocation(`/cadastros/equipamento/visual/${m[1]}/`, session, '');
    }
  } catch {}

  // 4. Busca por numero_serie
  try {
    const serieRes = await fetch(`${BASE_URL}/cadastros/equipamento/?numero_serie=${encodeURIComponent(query)}`, {
      headers: { 
        'Cookie': session,
        'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
      }
    });
    const serieHtml = await serieRes.text();
    let m = serieHtml.match(/href=[\"\']visual\/(\d+)\/[\"\']/i) || serieHtml.match(/\/cadastros\/equipamento\/visual\/(\d+)\//i);
    if (m) {
      return processResolvedLocation(`/cadastros/equipamento/visual/${m[1]}/`, session, '');
    }
  } catch {}

  // 4b. Busca por patrimonio / tombamento
  try {
    const patRes = await fetch(`${BASE_URL}/cadastros/equipamento/?patrimonio=${encodeURIComponent(query)}`, {
      headers: { 
        'Cookie': session,
        'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
      }
    });
    const patHtml = await patRes.text();
    let m = patHtml.match(/href=[\"\']visual\/(\d+)\/[\"\']/i) || patHtml.match(/\/cadastros\/equipamento\/visual\/(\d+)\//i);
    if (m) {
      return processResolvedLocation(`/cadastros/equipamento/visual/${m[1]}/`, session, '');
    }
  } catch {}

  // 5. Busca por global_term
  try {
    const globRes = await fetch(`${BASE_URL}/cadastros/equipamento/?global_term=${encodeURIComponent(query)}`, {
      headers: { 
        'Cookie': session,
        'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
      }
    });
    const globHtml = await globRes.text();
    let m = globHtml.match(/href=[\"\']visual\/(\d+)\/[\"\']/i) || globHtml.match(/\/cadastros\/equipamento\/visual\/(\d+)\//i);
    if (m) {
      return processResolvedLocation(`/cadastros/equipamento/visual/${m[1]}/`, session, '');
    }
  } catch {}

  throw new Error(`Aparelho "${query}" não localizado em nenhum hospital do Arkmeds.`);
}

/**
 * Sincroniza / Consulta lista de equipamentos do Arkmeds (SOMENTE LEITURA)
 * Suporta filtro por Proprietário (ex: "LUIZ BUAIZ", "HIFA SUMARÉ") ou termo global.
 */
export async function syncArkmedsEquipments({ proprietario = '', query = '', maxPages = 10 } = {}) {
  const session = await getArkmedsSession();

  const allEquipments = [];
  let currentPage = 1;
  let totalPages = 1;
  let hasMore = true;

  const sanitizedMaxPages = Math.min(Math.max(1, parseInt(maxPages, 10) || 5), 100);

  while (hasMore && currentPage <= sanitizedMaxPages) {
    const urlParams = new URLSearchParams();
    if (proprietario) urlParams.append('proprietario', proprietario);
    if (query) urlParams.append('global_term', query);
    urlParams.append('page', String(currentPage));

    const listUrl = `${BASE_URL}/cadastros/equipamento/?${urlParams.toString()}`;

    const res = await fetch(listUrl, {
      headers: {
        'Cookie': session,
        'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
      }
    });

    if (!res.ok) {
      throw new Error(`Erro ao consultar página ${currentPage} no Arkmeds (Status ${res.status})`);
    }

    const html = await res.text();

    // Descobre total de páginas a partir do HTML da paginação
    const pagMatch = html.match(/<ul[^>]*class=[\"'][^\"']*pagination[^\"']*[\"'][^>]*>([\s\S]*?)<\/ul>/i);
    if (pagMatch) {
      const pageNums = [...pagMatch[1].matchAll(/page=(\d+)/g)].map(m => parseInt(m[1], 10));
      if (pageNums.length > 0) {
        totalPages = Math.max(...pageNums);
      }
    }

    // Extrai tabela
    const tableMatch = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
    if (!tableMatch) break;

    const tbodyMatch = tableMatch[1].match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i) || tableMatch;
    const rowMatches = [...tbodyMatch[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];

    if (rowMatches.length === 0) break;

    for (const r of rowMatches) {
      const cells = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1].replace(/<[^>]+>/g, '').trim());
      
      // As colunas padrão da tabela do Arkmeds são:
      // ['', '', '', '', '', '', 'ID', 'Tipo', 'Proprietário', 'Fabricante', 'Modelo', 'Estado', 'Identificação', 'Patrimônio', 'Número de série', ...]
      const idIdx = cells.findIndex((c, idx) => idx >= 4 && /^\d+$/.test(c));
      if (idIdx !== -1) {
        const id = cells[idIdx] || '';
        const tipo = cells[idIdx + 1] || '';
        const prop = cells[idIdx + 2] || '';
        const fabricante = cells[idIdx + 3] || '';
        const modelo = cells[idIdx + 4] || '';
        const estado = cells[idIdx + 5] || 'Ativo';
        const identificacao = cells[idIdx + 6] || '';
        const patrimonio = cells[idIdx + 7] || '';
        const serie = cells[idIdx + 8] || '';

        let setor = prop;
        let unidadeHospital = '';
        if (prop.includes(' - ')) {
          const parts = prop.split(' - ');
          setor = parts[0].trim();
          unidadeHospital = parts.slice(1).join(' - ').trim();
        }

        const equipNome = [tipo, fabricante, modelo].filter(Boolean).join(' ') || tipo || 'Equipamento';
        const cleanSerie = (serie === 'NÃO CONSTA' || serie === 'N/A' || serie === 'SEM SÉRIE') ? '' : serie;
        const cleanTag = (identificacao === 'N/A' || identificacao === 'SEM TAG') ? '' : identificacao;

        allEquipments.push({
          id: `ARK-${id}`,
          arkmedsId: id,
          codigoBarras: cleanSerie || cleanTag || id,
          tag: cleanTag || `TAG-${id}`,
          equipamento: equipNome,
          categoria: detectEquipmentCategory({ equipamento: equipNome, modelo, tipo }).label,
          fabricante: fabricante || '',
          modelo: modelo || '',
          serie: cleanSerie,
          setor: setor || 'Geral',
          unidadeHospital: unidadeHospital || prop,
          proprietarioCompleto: prop,
          patrimonio: patrimonio !== 'N/A' ? patrimonio : '',
          estado,
          validadeCalibracao: 'N/A',
          statusCalibracao: 'Válido',
          checado: false,
          dataCheck: null,
          observacao: `Sincronizado do Arkmeds (ID: ${id})`,
          origem: 'arkmeds'
        });
      }
    }

    if (currentPage >= totalPages) {
      hasMore = false;
    } else {
      currentPage++;
    }
  }

  return {
    success: true,
    readOnly: true,
    totalCount: allEquipments.length,
    pagesFetched: currentPage - 1,
    totalPages,
    equipments: allEquipments
  };
}

/**
 * Verifica o status de conexão com o Arkmeds
 */
export async function checkArkmedsStatus() {
  try {
    const session = await getArkmedsSession();
    return {
      connected: Boolean(session),
      baseUrl: BASE_URL,
      user: ARKMEDS_EMAIL,
      readOnly: true,
      message: 'Conectado com sucesso ao Arkmeds (Modo Consulta e Sincronização - Somente Leitura)'
    };
  } catch (err) {
    return {
      connected: false,
      baseUrl: BASE_URL,
      user: ARKMEDS_EMAIL,
      readOnly: true,
      error: err.message
    };
  }
}

// ---------------- GESTÃO DE PLANOS MENSAIS ARKMEDS (SOMENTE LEITURA) ---------------- //

let cachedPlansList = null;
let cachedPlansListTime = 0;

/**
 * Lista todos os planos mensais cadastrados no Arkmeds (SOMENTE LEITURA)
 */
export async function listArkmedsPlans(forceRefresh = false) {
  const now = Date.now();
  // Cache curto de 20s para que novos planos criados no Arkmeds apareçam sincronizados quase imediatamente
  if (!forceRefresh && cachedPlansList && (now - cachedPlansListTime) < 20 * 1000) {
    return cachedPlansList;
  }

  const session = await getArkmedsSession();
  const res = await fetch(`${BASE_URL}/relatorio/planos/`, {
    headers: {
      'Cookie': session,
      'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
    }
  });

  if (!res.ok) {
    throw new Error(`Falha ao obter planos do Arkmeds (Status ${res.status})`);
  }

  const html = await res.text();
  const selectMatch = html.match(/<select[^>]*name=[\"\']planos[\"\'][^>]*>([\s\S]*?)<\/select>/i);
  if (!selectMatch) {
    return { success: true, count: 0, plans: [] };
  }

  const rawOpts = [...selectMatch[1].matchAll(/<option[^>]*value=[\"\'](\d+)[\"\'][^>]*>([\s\S]*?)<\/option>/gi)];
  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  const plans = [];

  for (const opt of rawOpts) {
    const id = opt[1];
    const rawTitle = opt[2].trim();
    if (rawTitle.toLowerCase() === 'excluir') continue;

    // Detect unit
    let unitTag = 'GERAL';
    let unitName = 'Geral / Outros';
    const upper = rawTitle.toUpperCase();

    if (upper.includes('HGLB') || upper.includes('LUIZ BUAIZ')) {
      unitTag = 'HGLB';
      unitName = 'Hospital Geral Dr. Luiz Buaiz';
    } else if (upper.includes('HA') || upper.includes('AQUIDABAN')) {
      unitTag = 'HA';
      unitName = 'HIFA Aquidaban';
    } else if (upper.includes('HM') || upper.includes('MATERNIDADE') || upper.includes('SUMARÉ') || upper.includes('SUMARE')) {
      unitTag = 'HM';
      unitName = 'HIFA Maternidade (Sumaré)';
    } else if (upper.includes('HG') || upper.includes('GUARAPARI')) {
      unitTag = 'HG';
      unitName = 'HIFA Guarapari';
    } else if (upper.includes('NEFROLOGIA')) {
      unitTag = 'NEFRO';
      unitName = 'Nefrologia';
    } else if (upper.includes('CME')) {
      unitTag = 'CME';
      unitName = 'Central de Material e Esterilização';
    } else if (upper.includes('IPEM')) {
      unitTag = 'IPEM';
      unitName = 'Verificação Anual IPEM';
    } else if (upper.includes('HL')) {
      unitTag = 'HGLB';
      unitName = 'Hospital Geral Dr. Luiz Buaiz';
    }

    // Detect month or period
    let period = 'Anual';
    const lower = rawTitle.toLowerCase();
    for (const m of MONTHS) {
      if (lower.includes(m)) {
        period = m.charAt(0).toUpperCase() + m.slice(1);
        break;
      }
    }
    if (period === 'Anual') {
      if (lower.includes('mensa')) period = 'Mensal';
      else if (lower.includes('bimestral')) period = 'Bimestral';
      else if (lower.includes('trimestral')) period = 'Trimestral';
      else if (lower.includes('semestral')) period = 'Semestral';
      else if (lower.includes('diária') || lower.includes('diaria')) period = 'Diária';
      else if (lower.includes('bianual')) period = 'Bianual';
    }

    plans.push({
      id,
      numericId: Number(id) || 0,
      title: rawTitle,
      unitTag,
      unitName,
      period,
      readOnly: true
    });
  }

  // Ordena por Unidade e coloca os IDs mais recentes (novos planos criados no Arkmeds) primeiro
  plans.sort((a, b) => {
    if (a.unitTag !== b.unitTag) return a.unitTag.localeCompare(b.unitTag);
    if (b.numericId !== a.numericId) return b.numericId - a.numericId;
    return a.title.localeCompare(b.title);
  });

  cachedPlansList = {
    success: true,
    readOnly: true,
    syncedAt: new Date().toISOString(),
    count: plans.length,
    plans
  };
  cachedPlansListTime = now;

  return cachedPlansList;
}

/**
 * Consulta e extrai todos os equipamentos vinculados a um plano no Arkmeds (SOMENTE LEITURA)
 */
export async function fetchArkmedsPlanEquipments(planId) {
  if (!planId) throw new Error('ID do plano do Arkmeds é obrigatório.');

  const session = await getArkmedsSession();
  const csrfMatch = session.match(/csrftoken=([^;]+)/);
  const csrf = csrfMatch ? csrfMatch[1] : '';

  const formParams = new URLSearchParams();
  formParams.append('csrfmiddlewaretoken', csrf);
  formParams.append('planos', String(planId));

  const res = await fetch(`${BASE_URL}/relatorio/planos/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': session,
      'Referer': `${BASE_URL}/relatorio/planos/`,
      'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
    },
    body: formParams.toString()
  });

  if (!res.ok) {
    throw new Error(`Erro ao consultar equipamentos do plano no Arkmeds (Status ${res.status})`);
  }

  const html = await res.text();

  // Parsing sections by H3 (Sector / Hospital)
  const sections = html.split(/<h3[^>]*>/i);
  const equipments = [];

  for (let i = 1; i < sections.length; i++) {
    const sec = sections[i];
    const endH3 = sec.indexOf('</h3>');
    if (endH3 === -1) continue;

    const proprietario = sec.substring(0, endH3).trim();
    let setor = proprietario;
    let hospital = '';
    if (proprietario.includes(' - ')) {
      const parts = proprietario.split(' - ');
      setor = parts[0].trim();
      hospital = parts.slice(1).join(' - ').trim();
    }

    const equipBlocks = sec.split(/<h4[^>]*>/i);
    for (let j = 1; j < equipBlocks.length; j++) {
      const block = equipBlocks[j];
      const endH4 = block.indexOf('</h4>');
      if (endH4 === -1) continue;
      const h4Text = block.substring(0, endH4).replace(/<[^>]+>/g, '').trim();

      // "<Nome> tag: <Tag> ns: <Serie> p: <Patrimonio>"
      const match = h4Text.match(/^(.*?)\s+tag:\s*(\S+)\s+ns:\s*(\S+)\s+p:\s*(.*)$/i);
      let nome = h4Text;
      let tag = '';
      let serie = '';
      let patrimonio = '';

      if (match) {
        nome = match[1].trim();
        tag = match[2].trim() === 'N/A' ? '' : match[2].trim();
        serie = match[3].trim() === 'N/A' ? '' : match[3].trim();
        patrimonio = match[4].trim() === 'N/A' ? '' : match[4].trim();
      }

      // Ignora avisos de texto puro que não são equipamentos reais
      if (nome.toLowerCase().includes('não existe') || nome.toLowerCase().includes('nenhum agendamento') || (!tag && !serie && nome.length > 50)) {
        continue;
      }

      const tableRows = [...block.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)];
      let tipoServico = '';
      let vencimento = '';
      let ultimaData = '';
      let frequencia = '';
      let estado = 'Ativo';
      let conformidade = '';

      for (const row of tableRows) {
        const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1].replace(/<[^>]+>/g, '').trim());
        if (cells.length >= 6) {
          frequencia = cells[1] || '';
          ultimaData = cells[2] || '';
          vencimento = cells[3] || '';
          tipoServico = cells[4] || '';
          estado = cells[5] || 'Em dia';
          conformidade = cells[6] || '';
        }
      }

      const cleanCode = tag || serie || patrimonio || `ARK-${planId}-${equipments.length + 1}`;
      const idLinkMatch = block.match(/\/cadastros\/equipamento\/visual\/(\d+)\//i) || block.match(/href=[\"\']visual\/(\d+)\/[\"\']/i);
      const arkId = idLinkMatch ? idLinkMatch[1] : '';

      const estLower = String(estado || '').toLowerCase();
      const mappedStatus = estLower.includes('vencid') || estLower.includes('atras')
        ? 'Vencido'
        : (estLower.includes('vencer') || estLower.includes('alerta') || estLower.includes('proxim'))
          ? 'A Vencer'
          : 'Válido';

      equipments.push({
        id: `ARK-${planId}-${tag || serie || (equipments.length + 1)}`,
        arkmedsId: arkId,
        arkmedsPlanId: String(planId),
        codigoBarras: cleanCode,
        tag: tag || cleanCode,
        equipamento: nome,
        categoria: detectEquipmentCategory({ equipamento: nome, modelo: '' }).label,
        fabricante: '',
        modelo: '',
        serie: serie,
        patrimonio: patrimonio,
        setor: setor || 'Geral',
        unidadeHospital: hospital || proprietario,
        proprietarioCompleto: proprietario,
        tipoServico: tipoServico || 'Calibração',
        validadeCalibracao: vencimento || 'N/A',
        proximaCalibracao: vencimento || '',
        dataUltimaCalibracao: ultimaData || '',
        statusCalibracao: mappedStatus,
        checado: false,
        check_calibracao: false,
        check_preventiva: false,
        check_seguranca: false,
        check_externa: false,
        dataCheck: null,
        frequencia,
        ultimaData,
        vencimento,
        estadoArkmeds: estado,
        conformidadeArkmeds: conformidade,
        observacao: `Plano Arkmeds (ID: ${planId}) • ${tipoServico || 'Calibração'}`,
        origem: 'arkmeds'
      });
    }
  }

  return {
    success: true,
    readOnly: true,
    planId: String(planId),
    totalEquipments: equipments.length,
    equipments
  };
}

// ---------------- COMPARAÇÃO AO VIVO COM ORDENS DE SERVIÇO (O.S.) DO ARKMEDS ---------------- //

let cachedRecentOs = null;
let cachedRecentOsTime = 0;

function parseBrDateMs(dateStr) {
  if (!dateStr) return 0;
  const m = String(dateStr).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (!m) return 0;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  const year = parseInt(m[3], 10);
  const hh = parseInt(m[4] || '0', 10);
  const mm = parseInt(m[5] || '0', 10);
  const ss = parseInt(m[6] || '0', 10);
  return new Date(year, month, day, hh, mm, ss).getTime();
}

const normalizeTextSimple = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Identifica a tag da unidade hospitalar a partir de nome de hospital ou oficina_str do Arkmeds
 */
export function detectHospitalUnitTag(name = '') {
  const upper = String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  if (!upper) return '';
  if (upper.includes('LUIZ BUAIZ') || upper.includes('HGLB') || /\bHL\b/.test(upper) || upper.includes('GERAL')) return 'HGLB';
  if (upper.includes('AQUIDABAN') || upper.includes('AQUIDABA') || /\bHA\b/.test(upper)) return 'HA';
  if (upper.includes('MATERNIDADE') || upper.includes('SUMARE') || /\bHM\b/.test(upper)) return 'HM';
  if (upper.includes('GUARAPARI') || /\bHG\b/.test(upper)) return 'HG';
  return '';
}

/**
 * Detecta se o estado da O.S. no Arkmeds indica Manutenção Externa / Fornecedor / Terceirizada
 */
export function isExternalArkmedsState(estado = '') {
  const norm = normalizeTextSimple(estado);
  if (!norm) return false;
  return (
    norm.includes('extern') ||
    norm.includes('fornecedor') ||
    norm.includes('terceir') ||
    norm.includes('aguardando envio')
  );
}

/**
 * Classifica uma Ordem de Serviço (ou tipoServico) do Arkmeds nas modalidades reais:
 * 'calibracao' | 'preventiva' | 'seguranca' | 'corretiva' | 'outros'
 */
export function classifyArkmedsOsCategory(osOrText) {
  const rawTipo = typeof osOrText === 'string'
    ? osOrText
    : `${osOrText?.tipoServico || osOrText?.get_tipo_servico || osOrText?.tipo_servico || ''} ${osOrText?.problema || osOrText?.problema_str || ''}`;
  const norm = normalizeTextSimple(rawTipo);

  if (norm.includes('calibrac')) {
    return { key: 'calibracao', label: 'Calibração', shortLabel: 'Calibração' };
  }
  if (norm.includes('preventiv')) {
    return { key: 'preventiva', label: 'Manutenção Preventiva', shortLabel: 'Preventiva' };
  }
  if (norm.includes('seguranca eletr') || norm.includes('teste de seguranca') || /\btse\b/.test(norm)) {
    return { key: 'seguranca', label: 'Teste de Segurança Elétrica', shortLabel: 'Seg. Elétrica' };
  }
  if (norm.includes('corretiv')) {
    return { key: 'corretiva', label: 'Manutenção Corretiva', shortLabel: 'Corretiva' };
  }
  return {
    key: 'outros',
    label: typeof osOrText === 'string' ? osOrText : (osOrText?.tipoServico || 'Outro Serviço'),
    shortLabel: typeof osOrText === 'string' ? osOrText : (osOrText?.tipoServico || 'Outros')
  };
}

/**
 * Busca as Ordens de Serviço (O.S.) mais recentes diretamente do Arkmeds (SOMENTE LEITURA)
 */
export async function fetchRecentArkmedsWorkOrders({ limit = 1500, forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedRecentOs && (now - cachedRecentOsTime) < 12 * 1000) {
    return cachedRecentOs;
  }

  const session = await getArkmedsSession();
  const headers = {
    'Cookie': session,
    'X-Requested-With': 'XMLHttpRequest',
    'Referer': `${BASE_URL}/ordem_servico/`,
    'User-Agent': 'Mozilla/5.0 (CalibraCheck-Arkmeds-Integration/1.0)'
  };

  // Descobre o total de registros para buscar o bloco mais recente (fim da lista)
  const headRes = await fetch(`${BASE_URL}/ordem_servico/apis/ordem_servico_list/?draw=1&start=0&length=1`, { headers });
  if (!headRes.ok) {
    throw new Error(`Falha ao consultar O.S. no Arkmeds (Status ${headRes.status})`);
  }
  const headJson = await headRes.json();
  const total = Number(headJson.recordsTotal || 0);
  const safeLimit = Math.min(Math.max(100, Number(limit) || 1000), 2000);
  const start = Math.max(0, total - safeLimit);

  const listRes = await fetch(`${BASE_URL}/ordem_servico/apis/ordem_servico_list/?draw=2&start=${start}&length=${safeLimit}`, { headers });
  if (!listRes.ok) {
    throw new Error(`Falha ao listar últimas O.S. no Arkmeds (Status ${listRes.status})`);
  }
  const listJson = await listRes.json();

  const orders = (listJson.data || []).map(os => {
    const estado = String(os.estado_str || '').trim();
    const estLow = estado.toLowerCase();
    const isClosed = estLow.includes('fechad') || estLow.includes('conclu') || estLow.includes('finaliz') || estLow.includes('encerr');
    const isCancelled = estLow.includes('cancel');
    const isExternalState = !isClosed && !isCancelled && isExternalArkmedsState(estado);
    const isOpen = !isClosed && !isCancelled;
    const osCat = classifyArkmedsOsCategory(os);
    const oficina = String(os.oficina_str || '').trim();
    const unitTag = detectHospitalUnitTag(oficina);

    return {
      id: os.id,
      numero: String(os.numero || os.id || ''),
      estado,
      isClosed,
      isOpen,
      isCancelled,
      isExternalState,
      oficina,
      unitTag,
      tipoServico: os.get_tipo_servico || '',
      osCategory: osCat.key,
      osCategoryLabel: osCat.shortLabel,
      equipamentoId: os.equipamento ? String(os.equipamento) : '',
      equipText: String(os.get_equipamento || '').trim(),
      responsavel: String(os.responsavel_str || os.get_resp_tecnico?.nome || '').trim(),
      executor: String(os.executor_str || '').trim(),
      problema: os.problema_str || '',
      dataCriacao: os.data_criacao_str || '',
      dataConclusao: os.data_conclusao_str || '',
      createdMs: parseBrDateMs(os.data_criacao_str),
      closedMs: parseBrDateMs(os.data_conclusao_str),
      pdfUrl: os.print_url ? `${BASE_URL}${os.print_url}` : null,
      visualUrl: `${BASE_URL}/ordem_servico/visual/${os.id}/`
    };
  });

  // Mais recentes primeiro
  orders.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));

  cachedRecentOs = {
    success: true,
    totalInArkmeds: total,
    fetchedCount: orders.length,
    fetchedAt: new Date().toISOString(),
    orders
  };
  cachedRecentOsTime = now;

  return cachedRecentOs;
}

/**
 * Extrai chaves normalizadas de correspondência entre equipamentos locais e do Arkmeds.
 */
export function getEquipmentMatchKeys(item) {
  if (!item) return [];
  const IGNORED = new Set(['n/a', 'na', 'ni', '-', 's/n', 'null', 'undefined']);
  const seen = new Set();
  const keys = [];
  for (const raw of [item.arkmedsId, item.tag, item.serie, item.patrimonio, item.codigoBarras]) {
    if (raw === undefined || raw === null) continue;
    const norm = String(raw).trim().toLowerCase();
    if (!norm || IGNORED.has(norm) || seen.has(norm)) continue;
    seen.add(norm);
    keys.push(norm);
  }
  return keys;
}

/**
 * Mescla a lista local de um plano com a lista ao vivo do Arkmeds (espelho 100%):
 * - Preserva 100% dos checks locais (calibração, preventiva, segurança, externa), datas, usuários, setor de retirada, observações e devolução.
 * - Atualiza metadados (nome, categoria, setor, validade, estado Arkmeds).
 * - Adiciona novos equipamentos que entraram no plano do Arkmeds.
 * - Remove equipamentos excluídos do plano no Arkmeds (quando removeMissing=true e o Arkmeds retornar lista não vazia).
 */
export function mergePlanEquipmentsWithArkmeds(localEquipments = [], arkPlanEquipments = [], { removeMissing = true, idPrefix = '' } = {}) {
  const localList = Array.isArray(localEquipments) ? localEquipments : [];
  const arkList = Array.isArray(arkPlanEquipments) ? arkPlanEquipments : [];

  const localByKey = new Map();
  for (const eq of localList) {
    for (const k of getEquipmentMatchKeys(eq)) {
      if (!localByKey.has(k)) {
        localByKey.set(k, eq);
      }
    }
  }

  const matchedLocal = new Set();
  const addedItems = [];
  const mergedFromArk = [];
  let keptCount = 0;

  arkList.forEach((arkEq, idx) => {
    let existing = null;
    for (const k of getEquipmentMatchKeys(arkEq)) {
      const candidate = localByKey.get(k);
      if (candidate && !matchedLocal.has(candidate)) {
        existing = candidate;
        break;
      }
    }

    if (existing) {
      matchedLocal.add(existing);
      keptCount++;
      mergedFromArk.push({
        ...existing,
        ...arkEq,
        id: existing.id || arkEq.id,
        serie: arkEq.serie || existing.serie || '',
        tag: arkEq.tag || existing.tag || '',
        codigoBarras: arkEq.codigoBarras || existing.codigoBarras || arkEq.tag || arkEq.serie || '',
        setor: arkEq.setor || existing.setor || 'Geral',
        checado: Boolean(existing.checado),
        check_calibracao: Boolean(existing.check_calibracao),
        data_calibracao: existing.data_calibracao || null,
        usuario_calibracao: existing.usuario_calibracao || null,
        check_preventiva: Boolean(existing.check_preventiva),
        data_preventiva: existing.data_preventiva || null,
        usuario_preventiva: existing.usuario_preventiva || null,
        check_seguranca: Boolean(existing.check_seguranca),
        data_seguranca: existing.data_seguranca || null,
        usuario_seguranca: existing.usuario_seguranca || null,
        check_externa: Boolean(existing.check_externa),
        data_externa: existing.data_externa || null,
        usuario_externa: existing.usuario_externa || null,
        motivo_externa: existing.motivo_externa || null,
        devolvido: Boolean(existing.devolvido),
        dataDevolucao: existing.dataDevolucao || null,
        usuarioDevolucao: existing.usuarioDevolucao || null,
        setor_retirada: existing.setor_retirada || arkEq.setor || existing.setor || 'Geral',
        observacao: existing.observacao || '',
        dataCheck: existing.dataCheck || null,
        conferidoPor: existing.conferidoPor || existing.tecnico || existing.usuarioCheck || null,
        tecnico: existing.tecnico || existing.usuarioCheck || null,
        usuarioCheck: existing.usuarioCheck || existing.conferidoPor || null
      });
    } else {
      const freshItem = {
        ...arkEq,
        id: idPrefix ? `${idPrefix}_eq_${Date.now()}_${idx + 1}` : arkEq.id,
        checado: false,
        check_calibracao: false,
        data_calibracao: null,
        usuario_calibracao: null,
        check_preventiva: false,
        data_preventiva: null,
        usuario_preventiva: null,
        check_seguranca: false,
        data_seguranca: null,
        usuario_seguranca: null,
        check_externa: false,
        data_externa: null,
        usuario_externa: null,
        motivo_externa: null,
        dataCheck: null
      };
      addedItems.push(freshItem);
      mergedFromArk.push(freshItem);
    }
  });

  const removedItems = localList.filter(eq => !matchedLocal.has(eq));
  const shouldRemove = Boolean(removeMissing && arkList.length > 0);
  const mergedEquipments = shouldRemove ? mergedFromArk : [...mergedFromArk, ...removedItems];

  return {
    mergedEquipments,
    addedItems,
    removedItems: shouldRemove ? removedItems : [],
    addedCount: addedItems.length,
    removedCount: shouldRemove ? removedItems.length : 0,
    keptCount
  };
}

/**
 * Compara ao vivo uma planilha/plano do sistema com o Plano Ativo e Ordens de Serviço (O.S.) do Arkmeds
 */
export async function comparePlanWithArkmedsLive({
  arkmedsPlanId = '',
  hospitalName = '',
  arkmedsUnitTag = '',
  localEquipments = [],
  planCreatedAt = null,
  forceRefresh = true,
  compareMode = 'padrao' // 'padrao' | 'total'
} = {}) {
  const mode = compareMode === 'total' ? 'total' : 'padrao';
  const targetUnitTag = arkmedsUnitTag === 'NONE' ? '' : (arkmedsUnitTag || detectHospitalUnitTag(hospitalName));

  // Executa sequencialmente para evitar colisão de sessão/CSRF no Django do Arkmeds
  const planResult = arkmedsPlanId
    ? await fetchArkmedsPlanEquipments(arkmedsPlanId).catch(() => null)
    : null;
  const osResult = await fetchRecentArkmedsWorkOrders({ limit: 1500, forceRefresh });

  const arkPlanEquipments = planResult?.equipments || [];
  const rawOrders = osResult?.orders || [];

  // Filtra O.S. somente do hospital ativo do plano (otimiza indexação e evita misturar unidades)
  const orders = targetUnitTag
    ? rawOrders.filter(o => !o.unitTag || o.unitTag === targetUnitTag)
    : rawOrders;

  // Indexa equipamentos do plano ao vivo do Arkmeds por arkmedsId, tag, série, patrimônio e código de barras
  const arkPlanByKey = new Map();
  for (const ae of arkPlanEquipments) {
    for (const k of getEquipmentMatchKeys(ae)) {
      if (!arkPlanByKey.has(k)) arkPlanByKey.set(k, ae);
    }
  }

  // Indexa O.S. recentes por equipamentoId e por tokens (tag/serie contidos em equipText)
  const osByEquipId = new Map();
  const tokenizedOrders = orders.map(os => {
    if (os.equipamentoId) {
      if (!osByEquipId.has(os.equipamentoId)) osByEquipId.set(os.equipamentoId, []);
      osByEquipId.get(os.equipamentoId).push(os);
    }
    return {
      os,
      upperText: ` ${os.equipText.toUpperCase()} `
    };
  });

  // Referência temporal mínima (30 dias antes da criação do plano, ou últimos 60 dias)
  const createdTime = planCreatedAt ? new Date(planCreatedAt).getTime() : 0;
  const recentWindowMs = createdTime > 0
    ? createdTime - (30 * 24 * 60 * 60 * 1000)
    : Date.now() - (60 * 24 * 60 * 60 * 1000);

  const localKeysSet = new Set();

  const items = localEquipments.map(eq => {
    const isBipado = Boolean(
      eq.checado || eq.check_calibracao || eq.check_preventiva || eq.check_seguranca || eq.check_externa
    );
    const isExterna = Boolean(eq.check_externa);

    const eqKeys = getEquipmentMatchKeys(eq);
    eqKeys.forEach(k => localKeysSet.add(k));

    // 1. Localiza item equivalente no plano vivo do Arkmeds
    let arkPlanMatch = null;
    for (const k of eqKeys) {
      const m = arkPlanByKey.get(k);
      if (m) {
        arkPlanMatch = m;
        break;
      }
    }

    // 2. Localiza O.S. recentes do equipamento no Arkmeds
    const matchedOrdersMap = new Map();
    const effectiveArkId = eq.arkmedsId || arkPlanMatch?.arkmedsId || '';
    if (effectiveArkId && osByEquipId.has(String(effectiveArkId))) {
      for (const os of osByEquipId.get(String(effectiveArkId))) {
        matchedOrdersMap.set(os.id, os);
      }
    }

    const searchTerms = [eq.tag, eq.serie, eq.patrimonio]
      .filter(t => t && String(t).trim().length >= 3 && String(t).trim().toUpperCase() !== 'N/A')
      .map(t => String(t).trim().toUpperCase());

    if (searchTerms.length > 0) {
      for (const entry of tokenizedOrders) {
        if (matchedOrdersMap.has(entry.os.id)) continue;
        for (const term of searchTerms) {
          if (entry.upperText.includes(` ${term} `) || entry.upperText.includes(term)) {
            matchedOrdersMap.set(entry.os.id, entry.os);
            break;
          }
        }
      }
    }

    const matchedOrders = Array.from(matchedOrdersMap.values())
      .filter(o => !o.isCancelled)
      .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));

    const hasExplicitCal = Boolean(eq.check_calibracao);
    const hasPrev = Boolean(eq.check_preventiva);
    const hasSeg = Boolean(eq.check_seguranca);
    const hasCal = hasExplicitCal || (Boolean(eq.checado) && !hasPrev && !hasSeg && !isExterna);
    const hasAnyLocalModality = hasCal || hasPrev || hasSeg;

    const localChecks = {
      calibracao: hasCal,
      preventiva: hasPrev,
      seguranca: hasSeg,
      externa: isExterna
    };

    // Regras do Modo Padrão vs Modo Total:
    // - Padrão: se bipado para 1/2/3 frentes, restringe estritamente às frentes bipadas; se pendente, apenas Cal/Prev/TSE;
    //   se Manutenção Externa, verifica estado externo no Arkmeds.
    // - Total: considera e exibe todas as O.S. do equipamento (incluindo corretivas, empréstimos e demais frentes).
    let expectedCategories = ['calibracao', 'preventiva', 'seguranca'];
    if (mode === 'total') {
      expectedCategories = ['calibracao', 'preventiva', 'seguranca', 'corretiva', 'outros'];
    } else if (hasAnyLocalModality && !isExterna) {
      expectedCategories = [
        hasCal ? 'calibracao' : null,
        hasPrev ? 'preventiva' : null,
        hasSeg ? 'seguranca' : null
      ].filter(Boolean);
    }

    const allowedOrders = mode === 'total'
      ? matchedOrders
      : matchedOrders.filter(o => {
          if (isExterna) {
            return o.isExternalState || ['calibracao', 'preventiva', 'seguranca'].includes(o.osCategory);
          }
          return expectedCategories.includes(o.osCategory);
        });

    const planOrders = allowedOrders.filter(o => ['calibracao', 'preventiva', 'seguranca'].includes(o.osCategory));
    const ordersForCompare = planOrders.length > 0 ? planOrders : allowedOrders;

    // Verifica também se a coluna "Última" do plano no Arkmeds indica execução recente
    const planUltimaMs = parseBrDateMs(arkPlanMatch?.ultimaData || '');
    const planEstadoLow = String(arkPlanMatch?.estadoArkmeds || '').toLowerCase();
    const isPlanEmDiaRecente = Boolean(planEstadoLow.includes('dia') && planUltimaMs >= recentWindowMs);
    const arkPlanCat = arkPlanMatch?.tipoServico ? classifyArkmedsOsCategory(arkPlanMatch.tipoServico).key : null;

    // Estado detalhado por frente de trabalho (Calibração | Preventiva | Teste de Segurança Elétrica)
    const buildModalityStatus = (modKey) => {
      const hiddenByPadrao = mode === 'padrao' && hasAnyLocalModality && !isExterna && !expectedCategories.includes(modKey);
      if (hiddenByPadrao) {
        return {
          modality: modKey,
          localChecked: false,
          arkStatus: 'sem_os',
          hiddenByPadrao: true,
          os: null,
          openOs: null,
          closedOs: null
        };
      }

      const modOrders = matchedOrders.filter(o => o.osCategory === modKey);
      const openMod = modOrders.find(o => o.isOpen) || null;
      const recentClosedMod = modOrders.find(o => o.isClosed && (o.closedMs >= recentWindowMs || o.createdMs >= recentWindowMs)) || null;
      const anyClosedMod = recentClosedMod || modOrders.find(o => o.isClosed) || null;
      const planMatchesMod = arkPlanCat === modKey && isPlanEmDiaRecente;

      let arkStatus = 'sem_os';
      if (openMod && (!recentClosedMod || Number(openMod.id) > Number(recentClosedMod.id))) {
        arkStatus = openMod.isExternalState ? 'externa' : 'aberta';
      } else if (recentClosedMod || planMatchesMod) {
        arkStatus = 'fechada';
      }

      const preferredOs = ((arkStatus === 'aberta' || arkStatus === 'externa') ? openMod : (recentClosedMod || anyClosedMod || openMod)) || modOrders[0] || null;
      return {
        modality: modKey,
        localChecked: localChecks[modKey],
        arkStatus,
        hiddenByPadrao: false,
        os: preferredOs,
        openOs: openMod,
        closedOs: recentClosedMod || anyClosedMod
      };
    };

    const arkModalities = {
      calibracao: buildModalityStatus('calibracao'),
      preventiva: buildModalityStatus('preventiva'),
      seguranca: buildModalityStatus('seguranca')
    };

    // Estado de Manutenção Externa no Arkmeds
    const externalOs = matchedOrders.find(o => o.isExternalState) || null;
    const hasArkExternalState = Boolean(externalOs);

    // O.S. aberta mais recente vs fechada mais recente dentro das ordens permitidas
    const openOs = ordersForCompare.find(o => o.isOpen) || null;
    const closedOs = ordersForCompare.find(o => o.isClosed && (o.closedMs >= recentWindowMs || o.createdMs >= recentWindowMs))
      || ordersForCompare.find(o => o.isClosed)
      || null;
    const latestOs = isExterna
      ? (externalOs || ordersForCompare[0] || matchedOrders[0] || null)
      : (ordersForCompare[0] || null);

    let osStatus = 'sem_os'; // 'fechada' | 'aberta' | 'externa' | 'sem_os'
    if (isExterna) {
      if (hasArkExternalState) {
        osStatus = 'externa';
      } else if (openOs) {
        osStatus = openOs.isExternalState ? 'externa' : 'aberta';
      } else if (closedOs && (closedOs.closedMs >= recentWindowMs || closedOs.createdMs >= recentWindowMs)) {
        osStatus = 'fechada';
      }
    } else if (hasArkExternalState && (!closedOs || Number(externalOs.id) > Number(closedOs.id))) {
      osStatus = 'externa';
    } else if (openOs && (!closedOs || (Number(openOs.id) > Number(closedOs.id)))) {
      osStatus = 'aberta';
    } else if (closedOs && (closedOs.closedMs >= recentWindowMs || closedOs.createdMs >= recentWindowMs || isPlanEmDiaRecente)) {
      osStatus = 'fechada';
    } else if (isPlanEmDiaRecente) {
      osStatus = 'fechada';
    }

    const corretivaOpenOs = mode === 'total'
      ? (matchedOrders.find(o => o.osCategory === 'corretiva' && o.isOpen) || null)
      : null;

    let comparisonStatus = 'pendente_ambos';
    if (isExterna) {
      if (hasArkExternalState) comparisonStatus = 'externa_confirmada';
      else if (osStatus === 'fechada') comparisonStatus = 'externa_fechada';
      else comparisonStatus = 'externa_sem_estado';
    } else if (hasArkExternalState) {
      comparisonStatus = 'externa_no_arkmeds';
    } else if (isBipado && osStatus === 'fechada') {
      comparisonStatus = 'synced_done';
    } else if (isBipado && osStatus !== 'fechada') {
      comparisonStatus = 'bipado_falta_os';
    } else if (!isBipado && osStatus === 'fechada') {
      comparisonStatus = 'os_fechada_falta_bipar';
    } else if (!isBipado && osStatus === 'aberta') {
      comparisonStatus = 'os_aberta_pendente';
    }

    return {
      equipmentId: eq.id,
      tag: eq.tag || eq.codigoBarras || '',
      serie: eq.serie || '',
      equipamento: eq.equipamento || '',
      categoria: eq.categoria || '',
      setor: eq.setor_retirada || eq.setor || 'Geral',
      isBipado,
      isExterna,
      hasArkExternalState,
      externalOs,
      expectedCategories,
      localChecks,
      conferidoPor: eq.conferidoPor || eq.usuario_calibracao || eq.tecnico || null,
      dataCheck: eq.dataCheck || eq.data_calibracao || null,
      osStatus,
      comparisonStatus,
      latestOs: latestOs || null,
      openOs: openOs || null,
      closedOs: closedOs || null,
      corretivaOpenOs,
      arkModalities,
      planOrders: planOrders.slice(0, 6),
      otherOrdersCount: matchedOrders.length - allowedOrders.length,
      totalOsFound: allowedOrders.length,
      missingInArkmeds: Boolean(arkPlanEquipments.length > 0 && !arkPlanMatch),
      arkPlanState: arkPlanMatch ? {
        ultimaData: arkPlanMatch.ultimaData || '',
        vencimento: arkPlanMatch.vencimento || '',
        estado: arkPlanMatch.estadoArkmeds || '',
        conformidade: arkPlanMatch.conformidadeArkmeds || '',
        tipoServico: arkPlanMatch.tipoServico || ''
      } : null
    };
  });

  // Detecta novos equipamentos que entraram no plano ativo do Arkmeds e ainda não estão na planilha local
  const newInArkmeds = arkPlanEquipments.filter(ae => {
    const keys = getEquipmentMatchKeys(ae);
    return !keys.some(k => localKeysSet.has(k));
  });

  // Detecta equipamentos que ainda estão na planilha local mas foram removidos do plano no Arkmeds
  const removedFromArkmeds = arkPlanEquipments.length > 0
    ? items
        .filter(i => i.missingInArkmeds)
        .map(i => ({
          id: i.equipmentId,
          tag: i.tag,
          serie: i.serie,
          equipamento: i.equipamento,
          setor: i.setor,
          isBipado: i.isBipado
        }))
    : [];

  const summary = {
    total: items.length,
    bipados: items.filter(i => i.isBipado).length,
    osFechadas: items.filter(i => i.osStatus === 'fechada').length,
    osAbertas: items.filter(i => i.osStatus === 'aberta').length,
    externas: items.filter(i => i.isExterna || i.hasArkExternalState).length,
    externasConfirmadas: items.filter(i => i.comparisonStatus === 'externa_confirmada').length,
    syncedDone: items.filter(i => i.comparisonStatus === 'synced_done').length,
    bipadoFaltaOs: items.filter(i => i.comparisonStatus === 'bipado_falta_os').length,
    osFechadaFaltaBipar: items.filter(i => i.comparisonStatus === 'os_fechada_falta_bipar').length,
    osAbertaPendente: items.filter(i => i.comparisonStatus === 'os_aberta_pendente').length,
    pendenteAmbos: items.filter(i => i.comparisonStatus === 'pendente_ambos').length,
    newInArkmedsCount: newInArkmeds.length,
    removedFromArkmedsCount: removedFromArkmeds.length,
    compareMode: mode,
    hospitalUnitTag: targetUnitTag || null,
    byServiceType: {
      calibracao: {
        fechadas: items.filter(i => i.arkModalities.calibracao.arkStatus === 'fechada').length,
        abertas: items.filter(i => i.arkModalities.calibracao.arkStatus === 'aberta').length,
        externas: items.filter(i => i.arkModalities.calibracao.arkStatus === 'externa').length
      },
      preventiva: {
        fechadas: items.filter(i => i.arkModalities.preventiva.arkStatus === 'fechada').length,
        abertas: items.filter(i => i.arkModalities.preventiva.arkStatus === 'aberta').length,
        externas: items.filter(i => i.arkModalities.preventiva.arkStatus === 'externa').length
      },
      seguranca: {
        fechadas: items.filter(i => i.arkModalities.seguranca.arkStatus === 'fechada').length,
        abertas: items.filter(i => i.arkModalities.seguranca.arkStatus === 'aberta').length,
        externas: items.filter(i => i.arkModalities.seguranca.arkStatus === 'externa').length
      }
    }
  };

  return {
    success: true,
    checkedAt: new Date().toISOString(),
    arkmedsPlanId: arkmedsPlanId || null,
    compareMode: mode,
    hospitalUnitTag: targetUnitTag || null,
    osWindowFetched: orders.length,
    totalOsInWindowUnfiltered: rawOrders.length,
    totalOsInArkmeds: osResult?.totalInArkmeds || 0,
    summary,
    items,
    newInArkmeds,
    removedFromArkmeds
  };
}
