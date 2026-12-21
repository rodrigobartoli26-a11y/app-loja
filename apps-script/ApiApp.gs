/**
 * API do app novo (PWA no GitHub Pages). Arquivo NOVO dentro do mesmo projeto Apps Script
 * da Planilha de Compras (usa planilha_() que já existe lá).
 *
 * Instalar (uma vez):
 *  1) No Apps Script: + Arquivo > Script > nome "ApiApp" > colar este código.
 *  2) No doGet() que já existe, colocar como PRIMEIRA linha:
 *       if (e && e.parameter && e.parameter.acao) return apiGet_(e);
 *     e trocar "function doGet()" por "function doGet(e)".
 *  3) Implantar > Gerenciar implantações > lápis > Nova versão. Copiar a URL do App da Web
 *     para APPS_SCRIPT_URL em js/config.js do app.
 *
 * Sem senhas nem credenciais aqui. Bancos e iFood NÃO passam por este script (ver /integrations).
 */

function apiGet_(e) {
  if (e.parameter.acao === 'itens') {
    const cad = planilha_().getSheetByName('Cadastro');
    const itens = cad.getRange(2, 1, cad.getLastRow() - 1, 1).getValues()
      .map(r => String(r[0]).trim()).filter(String);
    return json_({ ok: true, itens: itens });
  }
  return json_({ ok: false, erro: 'acao desconhecida' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.acao === 'descarte') return json_(gravarDescarte_(req.id, req.dados));
    return json_({ ok: false, erro: 'acao desconhecida' });
  } catch (err) {
    return json_({ ok: false, erro: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Aba "Descartes": Data | Quem | Item | Peso (kg) | Motivo | Foto | ID
function gravarDescarte_(id, d) {
  const ss = planilha_();
  let sh = ss.getSheetByName('Descartes');
  if (!sh) {
    sh = ss.insertSheet('Descartes');
    sh.appendRow(['Data', 'Quem', 'Item', 'Peso (kg)', 'Motivo', 'Foto', 'ID']);
    sh.getRange('A1:G1').setFontWeight('bold').setBackground('#272B12').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  // Mesmo envio chegando 2x (internet caiu no meio): não duplica.
  const n = sh.getLastRow();
  if (n > 1 && sh.getRange(2, 7, n - 1, 1).getValues().some(r => r[0] === id)) return { ok: true, repetido: true };

  const quando = d.quando ? new Date(d.quando) : new Date();
  let link = '';
  if (d.foto) {
    const dataTxt = Utilities.formatDate(quando, Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
    const blob = Utilities.newBlob(Utilities.base64Decode(String(d.foto).split(',')[1]), 'image/jpeg',
      dataTxt + ' Descarte ' + d.item + '.jpg');
    link = pastaDescartes_().createFile(blob).getUrl();
  }
  sh.appendRow([quando, d.quem, d.item, Number(d.pesoKg), d.motivo, link, id]);
  return { ok: true };
}

// Drive "02 - Entrada/Descartes" (cria a subpasta se não existir).
function pastaDescartes_() {
  const ps = DriveApp.getFoldersByName('02 - Entrada');
  const entrada = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  const sub = entrada.getFoldersByName('Descartes');
  return sub.hasNext() ? sub.next() : entrada.createFolder('Descartes');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Rodar UMA vez pelo editor (Executar) se aparecer "Você não tem permissão para chamar DriveApp":
// força o Google a pedir a permissão do Drive. Marcar todas as caixinhas e Permitir.
function autorizarDrive() {
  DriveApp.createFolder('teste permissao').setTrashed(true); // pede a permissão completa (criar pasta/arquivo)
}
