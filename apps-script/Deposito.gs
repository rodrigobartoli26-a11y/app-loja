/* ===================== BUSCAR NO DEPÓSITO (tela do app) =====================
 * A lista é montada e conferida no celular. Ao concluir, só o que foi marcado vira Baixa na aba Baixas.
 * Usa gravarBaixas_ do Código.gs (grava e avisa por e-mail item crítico abaixo do mínimo).
 */
const DEPF_ABA = 'Depósito - não pegou';
const DEPF_CAB = ['Data', 'Quem', 'Item', 'Pediu', 'Motivo', 'ID'];
// dados = { quem, quando, itens: [{ item, qtd }], faltaram: [{ item, qtd, motivo }] }
function gravarDeposito_(id, d) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DEP_' + id)) return { ok: true, repetido: true };
  const ss = planilha_(), quando = d.quando ? new Date(d.quando) : new Date();
  const linhas = (d.itens || []).filter(x => x.item && Number(x.qtd) > 0).map(x => [quando, d.quem || '', String(x.item), Number(x.qtd), 'Baixa']);
  if (linhas.length) {
    const bx = ss.getSheetByName('Baixas'), antes = bx.getLastRow();
    // Já gravou e falhou depois (e-mail de estoque baixo): segue, senão o celular manda de novo e a retirada sai em dobro.
    if (typeof gravarBaixas_ === 'function') try { gravarBaixas_(ss, linhas, d.quem || ''); } catch (e) { if (bx.getLastRow() < antes + linhas.length) throw e; console.error(e); }
    else bx.getRange(bx.getLastRow() + 1, 1, linhas.length, 5).setValues(linhas);
    props.setProperty('DEP_' + id, '1');
  }
  const faltou = (d.faltaram || []).filter(x => x.item).map(x => [quando, d.quem || '', String(x.item), Number(x.qtd) || '', String(x.motivo || ''), id]);
  if (faltou.length) { const sf = aba_(ss, DEPF_ABA, DEPF_CAB); sf.getRange(sf.getLastRow() + 1, 1, faltou.length, 6).setValues(faltou); }
  props.setProperty('DEP_' + id, '1');
  try { avisarFaltouDeposito_(ss, quando, d.quem || '', faltou); } catch (e) { /* sem e-mail: o aviso continua na tela inicial */ }
  return { ok: true, n: linhas.length };
}
// Um e-mail por lista, só quando algum item NÃO TEM no depósito ("não precisa mais" não conta).
function avisarFaltouDeposito_(ss, quando, quem, faltou) {
  const nome = nomesApp_(), txt = r => '• ' + nome(r[2]) + (r[3] !== '' ? ' (pediu ' + String(r[3]).replace('.', ',') + ')' : '');
  const semItem = faltou.filter(r => r[4] === 'Não tem no depósito'), outros = faltou.filter(r => r[4] !== 'Não tem no depósito');
  if (!semItem.length) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Não tinha no depósito: ' + semItem.slice(0, 3).map(r => nome(r[2])).join(', ') + (semItem.length > 3 ? ' e mais ' + (semItem.length - 3) : ''),
    quem + ' foi buscar em ' + Utilities.formatDate(quando, ss.getSpreadsheetTimeZone(), 'dd/MM HH:mm') + ' e não tinha no depósito:\n\n' + semItem.map(txt).join('\n') +
    (outros.length ? '\n\nTambém não pegou, por outro motivo:\n' + outros.map(r => txt(r) + ' – ' + r[4]).join('\n') : '') +
    '\n\nPode ser estoque errado no app ou item para comprar.');
}
// Aviso para a Gestão: hoje a equipe foi buscar e não tinha (o estoque do app pode estar errado, ou precisa comprar).
function avisosDeposito_(ss, vi) {
  const sf = ss.getSheetByName(DEPF_ABA); if (!sf) return [];
  const hoje = hoje_(ss), chave = n => ciChave_('deposito', [hoje, n]), nomes = linhas_(sf, 6).filter(r => r[0] instanceof Date && hoje_(ss, r[0]) === hoje && r[4] === 'Não tem no depósito').map(r => String(r[2])).filter((x, i, a) => a.indexOf(x) === i && !vi[chave(x)]);
  return nomes.length ? [{ tipo: 'critico', icone: '!', titulo: 'Não tinha no depósito: ' + nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : ''), sub: 'veja no Histórico do dia', ir: 'historico', gestao: true, ciente: nomes.map(chave) }] : [];
}
