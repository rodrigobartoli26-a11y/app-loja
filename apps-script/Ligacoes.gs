/**
 * Ligações: até que dia cada ponta (Degust, Getnet, C6, Santander, iFood) tem dados, e o que está para vencer (certificado, senha).
 * Quem calcula é a planilha "Gestão do mês", aba Ligações (atraso aceito na coluna D). O app mostra em Financeiro › Conferência e avisa a Gestão na tela inicial.
 * A única coisa que o app escreve lá é o dia em que o robô rodou (coluna C): se ele parar, a situação vira "Robô parado".
 */
const LG_ABA = 'Ligações', LG_OK = 'Em dia';

function ligacoes_(g) {
  const sh = g.getSheetByName(LG_ABA); if (!sh) return [];
  let validade = false; const out = [];
  sh.getRange('A4:F20').getValues().forEach(r => {
    const n = String(r[0]), s = String(r[4]); if (n === 'Validade') { validade = true; return; }
    if (n && s) out.push({ n: n, d: gsIso_(g, r[1]), robo: validade ? '' : gsIso_(g, r[2]), s: s[0] === '#' ? 'Não calculou' : s, ok: s === LG_OK, como: String(r[5]), val: validade });
  });
  return out;
}

// O robô falou com o app hoje. Falha aqui não pode parar o robô.
function lgRobo_(nome) {
  try {
    const g = SpreadsheetApp.openById(GS_ID), sh = g.getSheetByName(LG_ABA); if (!sh) return;
    const i = sh.getRange('A4:A10').getValues().findIndex(r => r[0] === nome);
    if (i >= 0) sh.getRange(i + 4, 3).setValue(dataLanc_(g, hoje_(g)));
  } catch (e) { console.error(e); }
}

// Um aviso para os dados e outro para as validades. Só a Gestão recebe. Mudou a situação ou a data, o "Estou ciente" deixa de valer.
function avisosLigacoes_() {
  const ruins = ligacoes_(SpreadsheetApp.openById(GS_ID)).filter(x => !x.ok), dm = d => d.slice(8) + '/' + d.slice(5, 7);
  const av = (l, titulo, sub) => l.length ? [{ icone: '!', titulo: titulo + l.map(x => x.n).join(', '), sub: l.map(sub).join('. ') + '.', dono: true, ligacao: true, ciente: l.map(x => ciChave_('ligacao', [x.n, x.s, x.d])) }] : [];
  return av(ruins.filter(x => !x.val), 'Dados parados: ', x => x.n + ': ' + (x.s === 'Robô parado' ? 'o robô não roda desde ' + dm(x.robo) : x.d ? 'só até ' + dm(x.d) : 'sem dados'))
    .concat(av(ruins.filter(x => x.val), 'Renovar: ', x => (x.s === 'Vencido' ? 'venceu em ' : 'vence em ') + (x.d ? dm(x.d) : '?') + ', ' + x.como));
}
