/**
 * "Estou ciente": tira da tela inicial os avisos que só informam (caixa sobrou ou faltou, preço subiu, rendimento da massa, contagem feita, não tinha no depósito).
 * Aviso que depende de alguém agir (estoque, contas, entregas, pendências, checklists) não tem o botão: some quando for resolvido.
 * Cada aviso traz ciente: [chaves]. Vale por pessoa e fica na aba "Avisos vistos" da Planilha de Compras. Se o fato mudar, a chave muda e o aviso volta.
 */
const CI_ABA = 'Avisos vistos', CI_CAB = ['DATA', 'QUEM', 'AVISO', 'CHAVE', 'ID'], CI_LE = 500, CI_MAX = 200;

function ciChave_(tipo, partes) { return (tipo + '|' + partes.join('|')).replace(/\s+/g, ' ').trim().slice(0, CI_MAX); }
// { chave: true } do que essa pessoa já viu (as últimas marcações bastam: os avisos são de poucos dias).
function vistos_(ss, p) {
  const sh = ss.getSheetByName(CI_ABA), n = sh ? sh.getLastRow() - 1 : 0, v = {}; if (n < 1) return v;
  const le = Math.min(n, CI_LE);
  sh.getRange(n + 2 - le, 1, le, CI_CAB.length).getValues().forEach(r => { if (String(r[4]) === p.id) v[String(r[3])] = true; });
  return v;
}
// d = { token, titulo, chaves }
function ciente_(d) {
  const p = pessoaDoToken_(d.token); if (!p || p.papel === 'Equipe') return semPin_();
  const ss = planilha_(), ja = vistos_(ss, p), titulo = String(d.titulo || '').replace(/^[=+\-@\s]+/, '').slice(0, 200);
  const novas = (Array.isArray(d.chaves) ? d.chaves : []).map(String).filter((c, i, a) => /^(caixa|preco|massa|deposito|contagem|envelope)\|/.test(c) && c.length <= CI_MAX && !ja[c] && a.indexOf(c) === i).slice(0, 60);
  if (novas.length) { const sh = aba_(ss, CI_ABA, CI_CAB); novas.forEach(c => sh.appendRow([new Date(), p.nome, titulo, c, p.id])); }
  return { ok: true };
}
