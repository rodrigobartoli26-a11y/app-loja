/**
 * Financeiro › Importar boletos do C6 (só Gestão, com PIN).
 * Lê prints da "Central de Boletos" do C6 pelo OCR do Google e compara com "Contas à Pagar" (Lançamentos pendentes).
 * Aqui só lê e confere. Quem grava é contaPagar_ (op 'boletos'), depois de a pessoa escolher e confirmar.
 */
const BOL_ORIGEM = 'App manual C6 '; // começa com CP_MANUAL (Financeiro.gs), escrito aqui porque este arquivo carrega antes
// Textos da própria tela do C6, que não são nome de fornecedor.
const BOL_TELA = /^(CENTRAL DE BOLETOS|A PAGAR|VENCIDOS|OCULTOS|FILTROS|OCULTAR BOLETOS|PAGAR|PAGAR VARIOS|DESOCULTAR|A PAGAR VENCIDOS|VENCIDOS OCULTOS|A PAGAR VENCIDOS OCULTOS)$/;

// d = { token, dataUrl } → { ok, reconheceu, itens: [{ nome, valor, venc, vencido }], cortados: [{ nome, valor }] }
function lerBoletos_(d) {
  if (!ehDonoToken_(d.token)) return semPin_();
  if (typeof Drive === 'undefined') return { ok: false, erro: 'Leitura de foto ainda não ligada no Apps Script.' };
  const partes = String(d.dataUrl || '').split(','), mime = (partes[0].match(/data:(image\/[\w.+-]+)/) || [])[1];
  if (!mime || !partes[1]) return { ok: false, erro: 'Escolha uma imagem.' };
  const blob = Utilities.newBlob(Utilities.base64Decode(partes[1]), mime, 'leitura-boletos');
  const doc = Drive.Files.create({ name: 'leitura temporária de boletos', mimeType: 'application/vnd.google-apps.document', parents: [pastaFechamentos_().getId()] }, blob, { ocrLanguage: 'pt' });
  let texto = '';
  try { texto = DocumentApp.openById(doc.id).getBody().getText(); }
  finally { try { DriveApp.getFileById(doc.id).setTrashed(true); } catch (e) { /* fica na pasta */ } }
  return Object.assign({ ok: true }, analisarBoletos_(texto, hoje_(planilha_())));
}

// Cada boleto na tela é: nome, "R$ valor", "Vence em dd/mm/aaaa". O 1º pode vir sem o começo e o último sem o vencimento (print cortado).
// Se a ordem não for essa, não arrisca: devolve reconheceu = false, para nunca juntar o valor de um com a data do outro.
function analisarBoletos_(texto, hoje) {
  const partes = []; let nome = [];
  String(texto).split(/\r?\n/).forEach(linha => {
    let l = linha.replace(/[•·←]/g, ' ').replace(/\s+/g, ' ').trim();
    const u = fechSem_(l), dt = u.match(/VENCE(?:U)?\s+EM\s+(\d{2})\/(\d{2})\/(\d{4})/), rel = u.match(/VENCE\s+(HOJE|AMANHA)/);
    if (dt || rel) {
      const venc = dt ? dt[3] + '-' + dt[2] + '-' + dt[1] : rel[1] === 'HOJE' ? hoje : lembSoma_(hoje, { d: 1 });
      partes.push({ venc: venc, vencido: /VENCEU/.test(u) }); nome = [];
      return;
    }
    const rs = l.indexOf('R$'), v = rs >= 0 ? fechValores_(l.slice(rs))[0] : undefined;
    if (rs >= 0) l = l.slice(0, rs).trim();
    const t = fechSem_(l).replace(/[^A-Z0-9 ]/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.replace(/[^A-Z]/g, '').length >= 3 && !BOL_TELA.test(t)) nome.push(l);
    if (v > 0) { partes.push({ valor: v, nome: nome.slice(-2).join(' ').slice(0, 80) }); nome = []; }
  });
  const boa = /CENTRAL DE BOLETOS/.test(fechSem_(texto)) || partes.some(p => p.venc);
  if (partes.length && partes[0].venc) partes.shift(); // começo cortado
  const cortados = []; if (partes.length && partes[partes.length - 1].valor) { const c = partes.pop(); cortados.push({ nome: c.nome, valor: c.valor }); }
  const itens = [];
  for (let i = 0; i < partes.length; i += 2) {
    const a = partes[i], b = partes[i + 1];
    if (!a.valor || !b || !b.venc || !a.nome) return { reconheceu: false, itens: [], cortados: [] };
    itens.push({ nome: a.nome, valor: a.valor, venc: b.venc, vencido: b.vencido });
  }
  return { reconheceu: boa && (itens.length > 0 || cortados.length > 0), itens: itens, cortados: cortados };
}

function bolDias_(a, b) { return Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 864e5)); }
// Palavras que identificam o fornecedor (sem Ltda, Comércio etc.).
function bolPalavras_(t) { return normal_(t).split(' ').filter(p => p.length >= 4 && ['ltda', 'comercio', 'empresarial', 'servicos', 'distribuidora', 'boleto'].indexOf(p) < 0); }

// Situação de cada boleto: 'ja' (mesmo valor e vencimento na lista), 'paga', 'naoAut', 'parecida', 'fixa' (conta fixa da planilha da franquia) ou 'nova'.
// Cada conta da planilha só casa com um boleto: dois boletos iguais precisam de duas contas.
function conferirBoletos_(itens) {
  const x = abaContas_(), na = x.lanc.getSheetByName(CP_NA_ABA), contas = contas_(x.lanc, x.cp), naoAut = na ? contas_(x.lanc, na) : [], usada = {};
  let fixas = []; try { fixas = contasFixas_(); } catch (e) { console.error(e); } // sem a cópia da franquia, segue sem esta conferência
  const mesmo = (c, b) => Math.abs(c.valor - b.valor) < 0.005 && c.venc === b.venc;
  const out = itens.map(b => {
    const c = contas.find(k => !usada[k.chave] && mesmo(k, b));
    if (!c) return Object.assign({}, b, { sit: '' });
    usada[c.chave] = true;
    return Object.assign({}, b, { sit: c.temPgto ? 'paga' : 'ja', com: c.oque });
  });
  out.forEach(b => {
    if (b.sit) return;
    const pal = bolPalavras_(b.nome), n = naoAut.find(c => mesmo(c, b) || bolPalavras_(c.oque).some(p => pal.indexOf(p) >= 0));
    if (n) { b.sit = 'naoAut'; b.com = n.oque; return; }
    const p = contas.find(c => !usada[c.chave] && Math.abs(c.valor - b.valor) < 0.005 && (!c.venc || bolDias_(c.venc, b.venc) <= 5));
    if (p) { usada[p.chave] = true; b.sit = 'parecida'; b.com = p.oque; b.comVenc = p.venc; return; }
    const f = fixas.find(c => Math.abs(c.valor - b.valor) < 0.005 || bolPalavras_(c.oque).some(p => pal.indexOf(p) >= 0));
    if (f) { b.sit = 'fixa'; b.com = f.oque; return; }
    b.sit = 'nova';
  });
  return out;
}

// Confere o que veio do celular antes de usar.
function bolLimpos_(l) {
  return (Array.isArray(l) ? l : []).slice(0, 100).map(b => ({ nome: String(b.nome || '').replace(/^[=+\-@\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 80),
    valor: Math.round(Number(b.valor) * 100) / 100, venc: String(b.venc), vencido: !!b.vencido })).filter(b => b.nome && b.valor > 0 && ISO_.test(b.venc));
}

// Grava os escolhidos. Reenvio do mesmo pedido (mesmo id) não duplica; o que já está igual na lista fica de fora.
function incluirBoletos_(x, id, itens, hoje) {
  const antes = contas_(x.lanc, x.cp); let n = 0;
  if (antes.some(c => c.origem.indexOf(BOL_ORIGEM + id + '-') === 0)) return 0;
  conferirBoletos_(itens).forEach((b, i) => {
    if (b.sit === 'ja' || b.sit === 'paga') return;
    novaConta_(x.lanc, x.cp, ['SDI', dataLanc_(x.lanc, hoje), dataLanc_(x.lanc, b.venc), b.nome + ' (boleto no C6)', '', b.valor, '', '', BOL_ORIGEM + id + '-' + i, '', '']);
    SpreadsheetApp.flush(); n++;
  });
  return n;
}
