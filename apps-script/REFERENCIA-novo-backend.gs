/**
 * Mecatri – Área do Cliente (backend).
 * Cole este código em Extensões > Apps Script da planilha "Mecatri - Controle de Clientes"
 * e publique como Aplicativo da Web (executar como você, acesso: qualquer pessoa).
 * Abas: Clientes, Laudos, Roadmap, Linha do tempo, Régua, Critérios, Precificação, Config.
 */
const SITE = "https://www.mecatriengenharia.com.br/cliente";
const MESES_APOS_VENCIMENTO = 6;

function doGet(e) {
  const p = e.parameter || {};
  let r;
  try {
    r = ({ entrar: entrar, validar: validar, dados: dados, sair: sair }[p.acao] || (() => ({ ok: false })))(p);
  } catch (err) { r = { ok: false, erro: String(err) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

const ss = () => SpreadsheetApp.getActive();
const tabela = nome => { const v = ss().getSheetByName(nome).getDataRange().getValues(); const h = v.shift(); return v.filter(l => l[0] !== "").map(l => Object.fromEntries(h.map((c, i) => [String(c).trim(), l[i]]))); };
const props = () => PropertiesService.getScriptProperties();
const norm = s => String(s || "").trim().toLowerCase();
const iso = d => d instanceof Date ? Utilities.formatDate(d, "America/Sao_Paulo", "yyyy-MM-dd") : String(d || "");
const br = d => d instanceof Date ? Utilities.formatDate(d, "America/Sao_Paulo", "dd/MM/yyyy") : String(d || "");
const addMeses = (d, m) => { const x = new Date(d); x.setMonth(x.getMonth() + m); return x; };

function config() { const o = {}; tabela("Config").forEach(l => o[l["Chave"]] = l["Valor"]); return o; }
const admins = () => String(config()["Admins (e-mails)"] || "").split(/[,;\s]+/).map(norm).filter(Boolean);
const emailsDe = c => String(c["E-mails com acesso"] || "").split(/[,;\s]+/).map(norm).filter(Boolean);

function acessoAte(nome) {
  const v = tabela("Laudos").filter(l => l["Cliente"] === nome && l["Emissão"] instanceof Date)
    .map(l => addMeses(l["Emissão"], Number(l["Validade (meses)"]) || 12));
  if (!v.length) return null;
  return addMeses(new Date(Math.max.apply(null, v)), MESES_APOS_VENCIMENTO);
}

function entrar(p) {
  const email = norm(p.email), msg = "Se este e-mail estiver cadastrado, você recebe o link agora. Confira também o spam.";
  const eh = admins().indexOf(email) >= 0;
  const cli = tabela("Clientes").find(c => emailsDe(c).indexOf(email) >= 0);
  if (!eh && !cli) return { ok: true, msg };
  if (!eh) { const ate = acessoAte(cli["Cliente"]); if (ate && ate < new Date()) return { ok: true, msg }; }
  const t = Utilities.getUuid();
  CacheService.getScriptCache().put("t_" + t, email, 900);
  MailApp.sendEmail({ to: email, subject: "Seu acesso à Área do Cliente Mecatri", name: "Mecatri Engenharia",
    htmlBody: `<p>Clique para entrar (vale por 15 minutos, uso único):</p><p><a href="${SITE}?t=${t}">Acessar a Área do Cliente</a></p>` });
  return { ok: true, msg };
}

function validar(p) {
  const c = CacheService.getScriptCache(), email = c.get("t_" + p.t);
  if (!email) return { ok: false };
  c.remove("t_" + p.t);
  const s = Utilities.getUuid();
  props().setProperty("s_" + s, JSON.stringify({ email, exp: Date.now() + 30 * 864e5 }));
  return { ok: true, s };
}

function sessao(s) {
  const raw = props().getProperty("s_" + s); if (!raw) return null;
  const o = JSON.parse(raw); if (o.exp < Date.now()) { props().deleteProperty("s_" + s); return null; }
  return o.email;
}
function sair(p) { props().deleteProperty("s_" + p.s); return { ok: true }; }

function dados(p) {
  const email = sessao(p.s); if (!email) return { ok: false };
  const eh = admins().indexOf(email) >= 0, clientes = tabela("Clientes");
  let cli = eh ? (clientes.find(c => c["Cliente"] === p.cliente) || clientes[0]) : clientes.find(c => emailsDe(c).indexOf(email) >= 0);
  if (!cli) return { ok: false };
  const nome = cli["Cliente"], ate = acessoAte(nome);
  if (!eh && ate && ate < new Date()) return { ok: false };
  const hoje = new Date(), em60 = new Date(hoje.getTime() + 60 * 864e5);
  const laudos = tabela("Laudos").filter(l => l["Cliente"] === nome).map(l => {
    const e = l["Emissão"] instanceof Date ? l["Emissão"] : null, v = e ? addMeses(e, Number(l["Validade (meses)"]) || 12) : null;
    return { servico: l["Serviço"], equipamento: l["Equipamento"], doc: l["Documento"], link: l["Link do PDF no Drive"] || "", emissao: br(e), vence: br(v),
      status: !v ? "Proposta / a fazer" : v < hoje ? "Vencido" : v < em60 ? "Vence em 60 dias" : "Em dia" };
  });
  const modelo = String(cli["Régua (modelo)"] || "Padrão");
  const regua = tabela("Régua").filter(r => r["Modelo"] === modelo).sort((a, b) => a["Nível"] - b["Nível"]);
  const crit = tabela("Critérios").filter(c => c["Cliente"] === nome);
  const peso = crit.reduce((s, c) => s + Number(c["Peso"] || 0), 0), ok = crit.filter(c => norm(c["Atendido? (Sim/Não)"]) === "sim").reduce((s, c) => s + Number(c["Peso"] || 0), 0);
  const pct = peso ? 100 * ok / peso : 0;
  const nivel = regua.reduce((n, r) => pct >= Number(r["% de critérios p/ atingir"]) ? Number(r["Nível"]) : n, 1);
  const cfg = config();
  const out = { ok: true, admin: eh, cliente: nome, plano: cli["Plano"], inicio: iso(cli["Parceria desde"]).slice(0, 7),
    pasta: cli["Pasta do Drive"], acessoAte: br(ate), acessoAteIso: iso(ate), nivel, nivelInicial: Number(cli["Nível inicial"]) || 1,
    regua: regua.map(r => ({ nome: r["Nome"], descricao: r["Descrição"] })), criterios: crit.map(c => ({ criterio: c["Critério"], ok: norm(c["Atendido? (Sim/Não)"]) === "sim" })),
    laudos, mensagemPlano: cfg["Mensagem final (plano mensal)"] || "",
    roadmap: tabela("Roadmap").filter(r => r["Cliente"] === nome).map(r => ({ etapa: r["Etapa"], acao: r["Ação"], nivel: r["Leva ao nível"], status: r["Status"], previsao: br(r["Previsão"]) })),
    linha: tabela("Linha do tempo").filter(r => r["Cliente"] === nome).map(r => ({ data: br(r["Data"]), tipo: r["Tipo"], titulo: r["Título"], descricao: r["Descrição"] })) };
  if (eh) {
    out.clientes = clientes.map(c => c["Cliente"]);
    out.preco = tabela("Precificação").find(r => r["Cliente"] === nome) || null;
  }
  return out;
}
