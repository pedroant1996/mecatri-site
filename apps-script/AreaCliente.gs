/**
 * Mecatri – Área do Cliente v2 (arquivo extra do projeto "mecatri-laudos").
 * Não mexe no bot do Telegram nem nos lembretes. Usa do Código.gs: ABA, C, sessao_, acessoPorEmail_, linhas_, norm_.
 *
 * O que este arquivo acrescenta:
 *  - Admin: e-mails em ADMINS_PORTAL (ou na propriedade do script ADMINS, separados por vírgula)
 *    entram e escolhem a empresa no seletor "Ver como cliente".
 *  - Validade do acesso: último vencimento de laudo + 6 meses. Depois disso o cliente não entra.
 *  - Download seguro: cada laudo leva o número da linha (id). O arquivo da coluna "arquivo" da Carteira
 *    só é entregue se a linha for do mesmo cliente da sessão. O PDF continua privado no Drive.
 *  - Régua por cliente (opcional): abas "Régua" (Modelo, Nível, Nome, Descrição) e "Critérios"
 *    (Cliente, Critério, Atendido? (Sim/Não)); coluna "Régua (modelo)" na aba Clientes.
 *  - Precificação (opcional, só admin): aba "Precificação" com coluna Cliente.
 */
const ADMINS_PORTAL = ['mecatriengenharia@gmail.com'];
const MESES_APOS_VENCIMENTO = 6;

function ehAdmin_(email) {
  const extra = String(PropertiesService.getScriptProperties().getProperty('ADMINS') || '').split(/[,;\s]+/);
  return ADMINS_PORTAL.concat(extra).map(x => String(x).trim().toLowerCase()).filter(Boolean).indexOf(String(email).trim().toLowerCase()) >= 0;
}

// Resolve qual cliente a sessão pode ver. Admin escolhe pelo parâmetro `cliente`.
function clienteDaSessao_(s, pedido) {
  const se = sessao_(s);
  if (!se) return null;
  const admin = ehAdmin_(se.email);
  if (admin) {
    const nomes = linhas_(SpreadsheetApp.getActive(), 'Clientes').map(r => String(r['Cliente']));
    const c = nomes.find(n => norm_(n) === norm_(pedido)) || nomes[0];
    return c ? { email: se.email, cliente: c, admin: true, nomes } : null;
  }
  const a = acessoPorEmail_(se.email);
  return a ? { email: se.email, cliente: a.cliente, admin: false } : null;
}

// Laudos da Carteira com o número da linha (id) para o download.
function laudosComId_(cliente) {
  const sh = SpreadsheetApp.getActive().getSheetByName(ABA);
  const v = sh.getDataRange().getValues();
  const tz = 'America/Sao_Paulo', fd = d => d instanceof Date ? Utilities.formatDate(d, tz, 'dd/MM/yyyy') : (d || '');
  const out = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    if (!r[0] || norm_(r[C.cliente - 1]) !== norm_(cliente)) continue;
    const tem = !!idDoDrive_(r[C.arquivo - 1]);
    out.push({ id: tem ? String(i + 1) : '', servico: r[C.servico - 1], equipamento: r[C.equip - 1], doc: r[C.doc - 1],
      emissao: fd(r[C.emissao - 1]), vence: fd(r[C.vence - 1]), dias: r[C.dias - 1], status: r[C.status - 1],
      _venceData: r[C.vence - 1] instanceof Date ? r[C.vence - 1] : null });
  }
  return out;
}

function acessoAte_(laudos) {
  const ds = laudos.map(l => l._venceData).filter(Boolean);
  if (!ds.length) return null;
  const m = new Date(Math.max.apply(null, ds));
  m.setMonth(m.getMonth() + MESES_APOS_VENCIMENTO);
  return m;
}

function dadosPortal_(s, pedido) {
  const q = clienteDaSessao_(s, pedido);
  if (!q) return { ok: false, erro: 'sessao' };
  const ss = SpreadsheetApp.getActive(), c = q.cliente, mesmo = x => norm_(x) === norm_(c);
  const tz = 'America/Sao_Paulo', fd = d => d instanceof Date ? Utilities.formatDate(d, tz, 'dd/MM/yyyy') : (d || '');
  const laudos = laudosComId_(c);
  const ate = acessoAte_(laudos);
  if (!q.admin && ate && ate < new Date()) return { ok: false, erro: 'expirado' };
  laudos.forEach(l => delete l._venceData);
  const cli = linhas_(ss, 'Clientes').find(r => mesmo(r['Cliente'])) || {};
  const modelo = String(cli['Régua (modelo)'] || '').trim();
  const regua = modelo ? linhas_(ss, 'Régua').filter(r => norm_(r['Modelo']) === norm_(modelo))
    .sort((a, b) => a['Nível'] - b['Nível']).map(r => ({ nome: r['Nome'], descricao: r['Descrição'] })) : [];
  const out = {
    ok: true, admin: q.admin, cliente: c, email: q.email,
    nivel: Number(cli['Nível atual'] || 0), nivelInicial: Number(cli['Nível inicial'] || 0),
    inicio: fd(cli['Início da parceria']), plano: cli['Plano'] || '', pasta: cli['Pasta do cliente'] || '',
    acessoAte: ate ? fd(ate) : '', acessoAteIso: ate ? Utilities.formatDate(ate, tz, 'yyyy-MM-dd') : '',
    laudos, regua,
    criterios: linhas_(ss, 'Critérios').filter(r => mesmo(r['Cliente'])).map(r => ({ criterio: r['Critério'], ok: norm_(r['Atendido? (Sim/Não)']) === 'sim' })),
    roadmap: linhas_(ss, 'Roadmap').filter(r => mesmo(r['Cliente'])).map(r => ({
      etapa: r['Etapa'], acao: r['Ação'], nivel: r['Leva ao nível'], status: r['Status'], previsao: fd(r['Previsão']) })),
    linha: linhas_(ss, 'Linha do tempo').filter(r => mesmo(r['Cliente']))
      .sort((a, b) => new Date(b['Data']) - new Date(a['Data']))
      .map(r => ({ data: fd(r['Data']), tipo: r['Tipo'], titulo: r['Título'], descricao: r['Descrição'] }))
  };
  if (q.admin) {
    out.clientes = q.nomes;
    const p = linhas_(ss, 'Precificação').find(r => mesmo(r['Cliente']));
    if (p) { delete p['Cliente']; Object.keys(p).forEach(k => { if (p[k] instanceof Date) p[k] = fd(p[k]); }); }
    out.preco = p || null;
  }
  return out;
}

function arquivoPortal_(s, id, pedido) {
  const q = clienteDaSessao_(s, pedido);
  if (!q) return { ok: false, erro: 'sessao' };
  if (!q.admin) { const ate = acessoAte_(laudosComId_(q.cliente)); if (ate && ate < new Date()) return { ok: false, erro: 'expirado' }; }
  return arquivoLaudo_(q.cliente, id);
}

// Extrai o ID de um link do Drive (…/d/ID/…, ?id=ID) ou aceita o ID puro.
function idDoDrive_(v) {
  const s = String(v || '').trim();
  const m = s.match(/\/d\/([\w-]{20,})/) || s.match(/[?&]id=([\w-]{20,})/) || s.match(/^([\w-]{20,})$/);
  return m ? m[1] : '';
}

// Devolve o arquivo do laudo da linha `id`, só se a linha for do cliente `nomeCliente`.
function arquivoLaudo_(nomeCliente, id) {
  const linha = parseInt(id, 10);
  const sh = SpreadsheetApp.getActive().getSheetByName(ABA);
  if (!linha || linha < 2 || linha > sh.getLastRow()) return { ok: false };
  const v = sh.getRange(linha, 1, 1, sh.getLastColumn()).getValues()[0];
  if (norm_(v[C.cliente - 1]) !== norm_(nomeCliente)) return { ok: false };
  const fid = idDoDrive_(v[C.arquivo - 1]);
  if (!fid) return { ok: false };
  let f;
  try { f = DriveApp.getFileById(fid); } catch (e) { return { ok: false, erro: 'sem_acesso' }; }
  const b = f.getBlob(), bytes = b.getBytes();
  if (bytes.length > 25 * 1024 * 1024) return { ok: false, erro: 'grande' };
  return { ok: true, nome: f.getName(), mime: b.getContentType(), b64: Utilities.base64Encode(bytes) };
}

// Teste no editor: selecione testarPortal e clique em Executar.
function testarPortal() {
  linhas_(SpreadsheetApp.getActive(), 'Clientes').forEach(r => {
    const c = r['Cliente'], ls = laudosComId_(c), ate = acessoAte_(ls), com = ls.filter(l => l.id);
    const res = com.map(l => { const a = arquivoLaudo_(c, l.id); return 'linha ' + l.id + ': ' + (a.ok ? 'OK ' + a.nome : a.erro || 'falhou'); });
    Logger.log(c + ' | laudos ' + ls.length + ' | com arquivo ' + com.length + ' | acesso ate ' + ate + ' | ' + res.join(' ; '));
  });
  Logger.log('outro cliente bloqueado: ' + JSON.stringify(arquivoLaudo_('Cliente que nao existe', '2')));
}
