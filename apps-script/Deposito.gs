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
    if (typeof gravarBaixas_ === 'function') gravarBaixas_(ss, linhas, d.quem || '');
    else { const bx = ss.getSheetByName('Baixas'); bx.getRange(bx.getLastRow() + 1, 1, linhas.length, 5).setValues(linhas); }
  }
  const faltou = (d.faltaram || []).filter(x => x.item).map(x => [quando, d.quem || '', String(x.item), Number(x.qtd) || '', String(x.motivo || ''), id]);
  if (faltou.length) { const sf = aba_(ss, DEPF_ABA, DEPF_CAB); sf.getRange(sf.getLastRow() + 1, 1, faltou.length, 6).setValues(faltou); }
  props.setProperty('DEP_' + id, '1');
  return { ok: true, n: linhas.length };
}
// Aviso para a Gestão: hoje a equipe foi buscar e não tinha (o estoque do app pode estar errado, ou precisa comprar).
function avisosDeposito_(ss) {
  const sf = ss.getSheetByName(DEPF_ABA); if (!sf) return [];
  const hoje = hoje_(ss), nomes = linhas_(sf, 6).filter(r => r[0] instanceof Date && hoje_(ss, r[0]) === hoje && r[4] === 'Não tem no depósito').map(r => r[2]).filter((x, i, a) => a.indexOf(x) === i);
  return nomes.length ? [{ tipo: 'critico', icone: '!', titulo: 'Não tinha no depósito: ' + nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : ''), sub: 'veja no Histórico do dia', ir: 'historico', gestao: true }] : [];
}
