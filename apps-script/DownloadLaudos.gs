/**
 * Mecatri – Download seguro dos laudos pela Área do Cliente.
 * ARQUIVO NOVO para o projeto "mecatri-laudos" (Arquivos > + > Script > "DownloadLaudos").
 * Não altera o bot do Telegram nem os lembretes. Usa a constante C e a aba ABA ("Carteira") que já existem no Código.gs.
 *
 * Regra de segurança: o site só manda o número da linha (id). O script confere que essa linha
 * é do mesmo cliente da sessão antes de devolver o arquivo. O arquivo continua PRIVADO no Drive:
 * quem baixa é o script, em nome da conta da Mecatri, e entrega só para o dono.
 *
 * Coluna usada: C.arquivo da aba Carteira (link do PDF no Drive ou só o ID do arquivo).
 */

// Extrai o ID de um link do Drive (…/d/ID/…, ?id=ID) ou aceita o ID puro.
function idDoDrive_(v) {
  const s = String(v || '').trim();
  const m = s.match(/\/d\/([\w-]{20,})/) || s.match(/[?&]id=([\w-]{20,})/) || s.match(/^([\w-]{20,})$/);
  return m ? m[1] : '';
}

// Para usar dentro de dadosCliente_: devolve o id (linha) de cada laudo que tem arquivo.
function idLaudo_(linhaPlanilha, valorArquivo) {
  return idDoDrive_(valorArquivo) ? String(linhaPlanilha) : '';
}

// Devolve o arquivo do laudo da linha `id`, só se a linha for do cliente `nomeCliente`.
function arquivoLaudo_(nomeCliente, id) {
  const linha = parseInt(id, 10);
  const sh = SpreadsheetApp.getActive().getSheetByName(ABA);
  if (!linha || linha < 2 || linha > sh.getLastRow()) return { ok: false };
  const v = sh.getRange(linha, 1, 1, sh.getLastColumn()).getValues()[0];
  const norm = s => String(s || '').trim().toLowerCase();
  if (norm(v[C.cliente - 1]) !== norm(nomeCliente)) return { ok: false }; // não é deste cliente
  const fid = idDoDrive_(v[C.arquivo - 1]);
  if (!fid) return { ok: false };
  const f = DriveApp.getFileById(fid), b = f.getBlob();
  if (b.getBytes().length > 25 * 1024 * 1024) return { ok: false, erro: 'Arquivo grande demais' };
  return { ok: true, nome: f.getName(), mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) };
}
