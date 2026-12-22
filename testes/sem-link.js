// Usado pelo robô de publicação: põe uma condição nos e-mails de contagem do Código.gs, que só tinham um link (e os dias).
// Quando o app manda a lista em imagem, esses não saem. Não mostra nada do código no registro. Uso: node testes/sem-link.js <pasta>
const fs = require('fs'), path = require('path'), pasta = process.argv[2];
const TROCAS = [
  ['estoque', 'function processarContagem_', "'Contagem de estoque recebida'", "if (!(ehEquipe && typeof CONTAGEM_PELO_APP !== 'undefined' && CONTAGEM_PELO_APP)) "],
  ['embalagens', 'function aoReceberEmbalagens_', "'Contagem de embalagens recebida'", "if (!(typeof EMBALAGENS_PELO_APP !== 'undefined' && EMBALAGENS_PELO_APP)) "]
];
for (const [nome, funcao, assunto, SE] of TROCAS) {
  let fez = 'não achei o e-mail (nada mudou)';
  for (const f of fs.readdirSync(pasta).filter(x => /\.(gs|js)$/.test(x))) {
    const c = path.join(pasta, f), s = fs.readFileSync(c, 'utf8'), ini = s.indexOf(funcao); if (ini < 0) continue;
    if (s.includes(SE)) { fez = 'já estava'; break; }
    const prox = s.indexOf('\nfunction ', ini + 1), fim = prox < 0 ? s.length : prox;
    const re = new RegExp("\\n([ \\t]*)MailApp\\.sendEmail\\((?=[^;]{0,200}?" + assunto + ")", 'g'); re.lastIndex = ini;
    const m = re.exec(s); if (!m || m.index > fim) break;
    fs.writeFileSync(c, s.slice(0, m.index) + '\n' + m[1] + SE + s.slice(m.index + 1 + m[1].length)); fez = 'condição colocada'; break;
  }
  console.log('E-mail da contagem de ' + nome + ': ' + fez + '.');
}
