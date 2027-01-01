/**
 * Embalagens (Gestão): contagem das embalagens da franquia (Caixa Mix, Leal, Copozan) em PACOTES.
 * Mesmo cálculo da planilha "Pedido de Embalagens" da franquia, na aba "Embalagens" (A:L, linhas 5 a 40).
 * "Chegou desde a última contagem" vem sozinho das notas (aba Preços) ou do Recebimento (aba Baixas);
 * é só informativo: Rodrigo conta o estoque atual. Grava com aoReceberEmbalagens_ do Código.gs.
 */
const EMB_INI = 5, EMB_FIM = 40;
// Nome na aba Embalagens → nome do item no Cadastro (como o Recebimento grava a entrada).
const EMB_CADASTRO = {
  'Cone Crepe G': 'Cone Crepe G Pack c/50', 'Cone Crepe P': 'Cone Crepe P Pack c/50',
  'Delivery Crepe G': 'Delivery Crepe G Pack c/50', 'Delivery Crepe P': 'Delivery Crepe P Pack c/50',
  'Emb. Tapioca': 'Emb. Tapioca Pack c/50', 'Delivery Tapioca': 'Delivery Tapioca Pack c/50',
  'Copos Café 180ml': 'Copos de Cafe Meu Crepe c/50', 'Tampas Copos Café 180ml': 'Tampa Copo Cafe - Pacote c/100',
  'Etiquetas Delivery': 'Etiquetas Delivery Meu Crepe c/1000', 'Guardanapos Emba c/2 40x11,5': 'Guardanapo Meu Crepe cx c/1000',
  'Saco Kraft SOS KNT 73x40 70g': 'Saco Kraft Delivery Meu Crepe Pack c/50', 'Forro de Bandeja 25x35': 'Papel Forro Bandeja Barra Gordura Pack c/400',
  'Copos Suco PP 440ml': 'Copos Suco Meu Crepe Pack c/50', 'Tampa Copos Suco PP 440ml': 'Tampa Copo 400ml Suco Pack c/50 Maratá'
};

function dadosEmbalagens_() {
  const ss = planilha_(), sh = ss.getSheetByName('Embalagens');
  if (!sh) return { ok: false, erro: 'Aba Embalagens não encontrada.' };
  const d2 = sh.getRange('D2').getValue();
  const desde = d2 instanceof Date ? d2 : null;
  // Chegou desde a última contagem (em pacotes = unidade do Cadastro):
  // 1º as notas lançadas na aba Preços (N data, Q item do Cadastro, Z qtd em un. do Cadastro);
  // se o item não tiver nota lá, usa as entradas do Recebimento do app (aba Baixas, Tipo Entrada).
  const porNota = {}, porApp = {};
  const shP = ss.getSheetByName('Preços');
  if (shP && desde && shP.getLastRow() >= 5) {
    shP.getRange(5, 14, shP.getLastRow() - 4, 13).getValues().forEach(r => {
      if (!(r[0] instanceof Date) || r[0] <= desde || !r[3]) return;
      porNota[r[3]] = (porNota[r[3]] || 0) + (Number(r[12]) || 0);
    });
  }
  const shB = ss.getSheetByName('Baixas');
  if (shB && desde && shB.getLastRow() > 1) {
    shB.getRange(2, 1, shB.getLastRow() - 1, 5).getValues().forEach(r => {
      if (String(r[4]) !== 'Entrada' || !(r[0] instanceof Date) || r[0] <= desde) return;
      porApp[r[2]] = (porApp[r[2]] || 0) + (Number(r[3]) || 0);
    });
  }
  const chegou = {};
  Object.keys(porApp).forEach(k => { chegou[k] = porApp[k]; });
  Object.keys(porNota).forEach(k => { chegou[k] = porNota[k]; });
  // Pedido: fornecedor e unidade do Cadastro (é assim que o Recebimento dá a entrada) e o que já está a caminho.
  const cadF = {}, curto = {};
  ss.getSheetByName('Cadastro').getRange('A2:P301').getValues().forEach(r => { if (r[0]) cadF[r[0]] = String(r[2] || ''); if (r[10]) curto[r[10]] = String(r[15] || r[10]); });
  const pf = ss.getSheetByName(PF_ABA), vals = pf ? linhas_(pf, 8) : [], caminho = {};
  vals.forEach(r => { if (r[6] === 'Aguardando entrega') caminho[r[3]] = (caminho[r[3]] || 0) + (Number(r[4]) || 0); });
  const itens = sh.getRange(EMB_INI, 1, EMB_FIM - EMB_INI + 1, 12).getValues().filter(r => String(r[0]).trim()).map(r => {
    const porPct = Number(r[11]) || 1, cad = EMB_CADASTRO[r[0]] || '';
    return { item: r[0], medida: String(r[1]), forn: String(r[2]), porPct: porPct,
      ultima: Math.round((Number(r[6]) || 0) / porPct * 10) / 10, dias: typeof r[8] === 'number' ? Math.round(r[8]) : null,
      chegou: cad && chegou[cad] ? Math.round(chegou[cad] * 10) / 10 : 0,
      ant: Number(r[4]) || 0, ent: Number(r[5]) || 0, custo: Number(r[3]) || 0, min: Number(r[10]) || 0,
      cad: cad || String(r[0]), fornPed: cadF[cad] || String(r[2]), caminho: caminho[cad || r[0]] || 0 };
  });
  // Pedidos de embalagens feitos depois da última contagem (para mostrar "feito" e deixar reabrir enquanto não chegou).
  const nomes = {}, feitos = {};
  itens.forEach(i => { nomes[i.cad] = 1; });
  itens.forEach(i => {
    if (feitos[i.fornPed] !== undefined) return;
    const u = ultimoPedido_(vals, i.fornPed);
    const n = u ? vals.filter(r => r[7] === u.id && nomes[r[3]]).length : 0;
    feitos[i.fornPed] = u && n && desde && u.data >= desde ? { n: n, travado: u.travado } : null;
  });
  const d1 = sh.getRange('B2').getValue();
  return { ok: true, itens: itens, feitos: feitos, curto: curto, antes: d1 instanceof Date ? hoje_(ss, d1) : '', desde: desde ? hoje_(ss, desde) : '' };
}

// d = { quem, atual: {item: pacotes}, chegou: {item: pacotes}, imagem }
// Com a imagem, o Código.gs não manda o e-mail dele (só tinha os dias e um link); vai a lista com as quantidades.
var EMBALAGENS_PELO_APP = false;
function gravarEmbalagens_(id, d) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('EMB_' + id)) return { ok: true, repetido: true };
  if (typeof aoReceberEmbalagens_ !== 'function') return { ok: false, erro: 'Função de embalagens não encontrada no Código.gs.' };
  const nv = {};
  Object.keys(d.atual || {}).forEach(k => { nv[k] = [String(d.atual[k])]; });
  Object.keys(d.chegou || {}).forEach(k => { if (Number(d.chegou[k])) nv['Chegou – ' + k] = [String(d.chegou[k])]; });
  const ss = planilha_(), sh = ss.getSheetByName('Embalagens'), d2 = sh.getRange('D2').getValue();
  const img = /^data:image\/jpeg;base64,/.test(String(d.imagem)) ? d.imagem : '';
  EMBALAGENS_PELO_APP = !!img;
  if (d2 instanceof Date && hoje_(ss, d2) === hoje_(ss)) {
    // Contou de novo no mesmo dia (correção): troca só o estoque atual. Passar pelo caminho normal zeraria os dias e o consumo.
    const tab = sh.getRange(EMB_INI, 1, EMB_FIM - EMB_INI + 1, 12).getValues();
    tab.forEach((r, k) => { const v = d.atual && r[0] ? d.atual[r[0]] : null; if (v !== null && v !== undefined && v !== '') sh.getRange(EMB_INI + k, 7).setValue(Math.round(Number(v) * (Number(r[11]) || 1))); });
  } else try { aoReceberEmbalagens_(ss, nv); } catch (e) {
    const dia = sh.getRange('D2').getValue(); // última coisa gravada: se já é hoje, só o e-mail falhou
    if (!(dia instanceof Date && hoje_(ss, dia) === hoje_(ss))) throw e; console.error(e);
  }
  props.setProperty('EMB_' + id, '1');
  // A contagem já está gravada: falha no e-mail não pode fazer o celular mandar de novo.
  if (img) try { enviarEmailLista_('Contagem de embalagens – ' + (d.quem || ''), 'Quanto tem, para quantos dias dá e quanto pedir. Para ajustar e enviar aos fornecedores, abra Embalagens no app.', img, 'Contagem de embalagens'); } catch (e) { console.error(e); }
  return { ok: true };
}

// Quem conta e pede embalagem é o Rodrigo (31/12). A supervisora só quando ele ligar em Ajustes › Horários.
function podeEmbalagens_(p) { return p.papel === 'Gestão' || p.papel === 'Supervisora' && ajustes_().supEmbalagens === true; }

// Aviso para a Gestão: embalagem com menos de 60 dias em estoque (regra da franquia) ou contagem velha (> 35 dias).
function avisosEmbalagens_(ss) {
  const sh = ss.getSheetByName('Embalagens'); if (!sh) return [];
  const av = [], d2 = sh.getRange('D2').getValue();
  const comprar = sh.getRange(EMB_INI, 1, EMB_FIM - EMB_INI + 1, 9).getValues().filter(r => r[0] && typeof r[8] === 'number' && r[8] < 60).map(r => r[0]);
  if (comprar.length) av.push({ icone: 'E', titulo: 'Embalagens: comprar ' + comprar.slice(0, 2).join(', ') + (comprar.length > 2 ? ' e mais ' + (comprar.length - 2) : ''), sub: 'menos de 60 dias em estoque', ir: 'embalagens', gestao: true });
  if (d2 instanceof Date && (Date.now() - d2.getTime()) / 864e5 > 35) av.push({ icone: 'E', titulo: 'Contar as embalagens', sub: 'última contagem há ' + Math.round((Date.now() - d2.getTime()) / 864e5) + ' dias', ir: 'embalagens', gestao: true });
  return av;
}
