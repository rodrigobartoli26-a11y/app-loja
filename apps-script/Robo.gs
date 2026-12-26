/**
 * Recebe dos robôs do GitHub (integrations/) o que veio da Getnet e do iFood e preenche a planilha "Gestão do mês":
 *  - Conciliação, coluna E ("Getnet, C6 ou iFood"): crédito, débito (com o vale) e iFood. O Pix é do C6 e continua à mão.
 *  - Extratos: "Repasse iFood" esperado. O "Real" continua vindo do extrato do banco.
 * Nunca muda o que foi escrito à mão: só preenche célula vazia, ou atualiza o que o próprio robô escreveu (a nota da célula diz o valor dele).
 * Entrada: ROBO_CHAVE (GitHub Secret). Aqui só existe o resumo dela (RoboChave.gs, criado na publicação). Sem ele, tudo é recusado.
 * O registro do GitHub é público: a resposta só tem contagens (e, em roboArquivos_, o arquivo que o próprio robô guardou; ele nunca imprime).
 */
const RB_MAX = 200; // dias ou repasses por envio

function roboPode_(chave) {
  if (typeof ROBO_CHAVE_SHA256 === 'undefined' || !/^[0-9a-f]{64}$/.test(ROBO_CHAVE_SHA256) || typeof chave !== 'string' || chave.length < 30) return false;
  const h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, chave, Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  let dif = 0; for (let i = 0; i < 64; i++) dif |= h.charCodeAt(i) ^ ROBO_CHAVE_SHA256.charCodeAt(i);
  return dif === 0;
}

// Valores chegam em centavos.
function roboCerto_(d) {
  const v = x => Number.isInteger(x) && x >= 0 && x < 1e8, dia = x => typeof x === 'string' && ISO_.test(x), rep = d && d.repasses || [];
  if (!d || ['getnet', 'ifood'].indexOf(d.fonte) < 0 || !Array.isArray(d.dias) || !Array.isArray(rep) || d.dias.length > RB_MAX || rep.length > RB_MAX) return false;
  return d.dias.every(x => x && dia(x.d) && (d.fonte === 'ifood' ? v(x.ifood) : v(x.credito) && v(x.debito) && v(x.vale))) &&
    (d.fonte === 'ifood' || !rep.length) && rep.every(x => x && dia(x.d) && dia(x.ini) && dia(x.fim) && v(x.esperado));
}

const rbNota_ = (fonte, v) => 'Robô ' + (fonte === 'getnet' ? 'Getnet' : 'iFood') + ': ' + v.toFixed(2);
const rbDele_ = (nota, atual) => { const m = /^Robô (?:Getnet|iFood): (\d+\.\d\d)$/.exec(String(nota)); return !!m && typeof atual === 'number' && Math.abs(Number(m[1]) - atual) < 0.005; };

// Devolve 'gravados', 'iguais' ou 'manuais'.
function rbCelula_(cel, atual, nota, novo, fonte, gravar) {
  const aviso = /^Conferir: (Getnet|iFood) diz /.test(nota);
  if (atual !== '' && !ccMuda_(atual, novo)) { if (gravar && aviso) cel.setNote(''); return 'iguais'; }
  // Escrito à mão e diferente: o valor fica. Só a nota (se não houver outra) diz quanto veio no arquivo.
  if (atual !== '' && !rbDele_(nota, atual)) { if (gravar && (!nota || aviso)) cel.setNote('Conferir: ' + (fonte === 'getnet' ? 'Getnet' : 'iFood') + ' diz ' + novo.toFixed(2)); return 'manuais'; }
  if (gravar) cel.setValue(novo).setNote(rbNota_(fonte, novo));
  return 'gravados';
}

// Cópia dos arquivos da Getnet no Drive da loja (02 - Entrada › Getnet arquivos): a caixa postal deles esvazia depois que o arquivo é baixado.
const RB_NOME = /^\d{8}-[0-9a-f]{16}\.txt\.gz$/;
function roboArquivos_(a) {
  const nomes = l => Array.isArray(l) && l.length > 0 && l.length <= 10 && l.every(n => typeof n === 'string' && RB_NOME.test(n));
  try {
    const pasta = pastaEntrada_('Getnet arquivos');
    if (a.fazer === 'listar') { lgRobo_('Getnet'); const l = [], f = pasta.getFiles(); while (f.hasNext()) { const n = f.next().getName(); if (RB_NOME.test(n) && l.indexOf(n) < 0) l.push(n); } return { ok: true, nomes: l.sort() }; }
    if (a.fazer === 'guardar' && nomes([a.nome]) && typeof a.conteudo === 'string' && a.conteudo.length < 3e7) {
      if (!pasta.getFilesByName(a.nome).hasNext()) pasta.createFile(Utilities.newBlob(Utilities.base64Decode(a.conteudo), 'application/gzip', a.nome));
      return { ok: true };
    }
    if (a.fazer === 'ler' && nomes(a.nomes)) return { ok: true, conteudos: a.nomes.map(n => { const f = pasta.getFilesByName(n); if (!f.hasNext()) throw new Error('Arquivo guardado não encontrado'); return Utilities.base64Encode(f.next().getBlob().getBytes()); }) };
    return { ok: false, motivo: 'dados' };
  } catch (e) { console.error(e); return { ok: false, motivo: 'erro' }; }
}

function robo_(r) {
  if (!roboPode_(r.chave)) return { ok: false, motivo: 'chave' };
  if (r.arquivos) return roboArquivos_(r.arquivos);
  const d = r.dados; if (!roboCerto_(d)) return { ok: false, motivo: 'dados' };
  const gravar = d.gravar === true, out = { ok: true, gravados: 0, iguais: 0, manuais: 0, semLinha: 0, faltaVale: 0, repasses: 0, repassesManuais: 0 };
  const lock = LockService.getUserLock(); // a mesma trava de Conciliacao.gs
  if (!lock.tryLock(30000)) return { ok: false, motivo: 'ocupado' };
  try {
    const ss = planilha_(), hoje = hoje_(ss), g = SpreadsheetApp.openById(GS_ID), mes = gsIso_(g, gsRegras_(g)('Mês do DRE').v).slice(0, 7);
    if (gravar && mes) { ccGravar_(g, ss, hoje, mes); SpreadsheetApp.flush(); } // cria as linhas dos dias novos, como ao abrir a Conferência
    rbDias_(g, ss, hoje, d, gravar, out);
    if (d.fonte === 'ifood') rbRepasses_(g, d.repasses || [], gravar, out);
    return out;
  } catch (e) { console.error(e); return { ok: false, motivo: 'erro' }; } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

function rbDias_(g, ss, hoje, d, gravar, out) {
  const sh = g.getSheetByName('Conciliação'), n = gsLivre_(sh, 4) - 4, por = {}; if (n <= 0 || !d.dias.length) return;
  const val = sh.getRange(4, 1, n, 5).getValues(), notas = sh.getRange(4, 5, n, 1).getNotes();
  val.forEach((r, i) => { const x = gsIso_(g, r[0]); if (x) por[x + '|' + r[1]] = i; });
  const fech = d.fonte === 'getnet' ? ccFechamentos_(ss, d.dias.map(x => x.d).sort()[0], hoje) : {};
  d.dias.forEach(x => (d.fonte === 'ifood' ? [['iFood', x.ifood]] : [['Crédito', x.credito], ['Débito', x.debito + x.vale]]).forEach(f => {
    const i = por[x.d + '|' + f[0]]; if (i === undefined) { out.semLinha++; return; }
    // O caixa teve vale e o arquivo não trouxe: gravar só o débito apareceria como diferença. Fica "falta dado".
    const c = fech[x.d]; if (f[0] === 'Débito' && !x.vale && c && (Number(c[12]) > 0 || Number(c[17]) > 0)) { out.faltaVale++; return; }
    out[rbCelula_(sh.getRange(i + 4, 5), val[i][4], notas[i][0], f[1] / 100, d.fonte, gravar)]++;
  }));
}

function rbRepasses_(g, lista, gravar, out) {
  if (!lista.length) return;
  const sh = g.getSheetByName('Extratos'), livre = gsLivre_(sh, 4), por = {}; if (livre <= 4) throw new Error('A linha 4 da aba Extratos foi apagada');
  const notas = sh.getRange(4, 4, livre - 4, 1).getNotes();
  sh.getRange(4, 1, livre - 4, CC_E_N).getValues().forEach((r, i) => { if (r[1] === 'Repasse iFood') por[gsIso_(g, r[0])] = { i: i, v: r[3] }; });
  let nova = livre; const dm = s => s.slice(8) + '/' + s.slice(5, 7);
  lista.forEach(x => {
    const v = x.esperado / 100, ja = por[x.d];
    if (ja) { const q = rbCelula_(sh.getRange(ja.i + 4, 4), ja.v, notas[ja.i][0], v, 'ifood', gravar); if (q === 'gravados') out.repasses++; if (q === 'manuais') out.repassesManuais++; return; }
    out.repasses++; if (!gravar) return;
    if (nova > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
    const det = 'Vendas de ' + (x.ini.slice(5, 7) === x.fim.slice(5, 7) ? x.ini.slice(8) : dm(x.ini)) + ' a ' + dm(x.fim);
    sh.getRange(nova, 1, 1, 4).setValues([[dataLanc_(g, x.d), 'Repasse iFood', det, v]]); sh.getRange(nova, CC_E_N).setValue(GS_APP); sh.getRange(nova, 4).setNote(rbNota_('ifood', v));
    sh.getRange(4, 6, 1, 2).copyTo(sh.getRange(nova, 6, 1, 2), SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false); nova++;
  });
}
