/* ===================== BUSCAR NO DEPÓSITO (tela do app) =====================
 * A lista é montada e conferida no celular. Ao concluir, só o que foi marcado vira Baixa na aba Baixas.
 * Usa gravarBaixas_ do Código.gs (grava e avisa por e-mail item crítico abaixo do mínimo).
 */
// dados = { quem, quando, itens: [{ item, qtd }] }
function gravarDeposito_(id, d) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DEP_' + id)) return { ok: true, repetido: true };
  const ss = planilha_(), quando = d.quando ? new Date(d.quando) : new Date();
  const linhas = (d.itens || []).filter(x => x.item && Number(x.qtd) > 0).map(x => [quando, d.quem || '', String(x.item), Number(x.qtd), 'Baixa']);
  if (linhas.length) {
    if (typeof gravarBaixas_ === 'function') gravarBaixas_(ss, linhas, d.quem || '');
    else { const bx = ss.getSheetByName('Baixas'); bx.getRange(bx.getLastRow() + 1, 1, linhas.length, 5).setValues(linhas); }
  }
  props.setProperty('DEP_' + id, '1');
  return { ok: true, n: linhas.length };
}
