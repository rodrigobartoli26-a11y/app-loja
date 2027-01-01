/**
 * Fotos do Histórico (e das outras telas) abertas dentro do app: o celular não precisa escolher a conta do Google,
 * porque quem busca no Drive é o servidor (conta da loja). Só a Gestão, e só arquivo de dentro de "02 - Entrada".
 * Nada fica público.
 */
const FOTO_APP_MAX = 8 * 1024 * 1024;
function daEntrada_(arquivo) {
  let nivel = [arquivo];
  for (let i = 0; i < 4 && nivel.length; i++) {
    const acima = [];
    for (const x of nivel) for (const it = x.getParents(); it.hasNext();) { const p = it.next(); if (p.getName() === '02 - Entrada') return true; acima.push(p); }
    nivel = acima;
  }
  return false;
}
function fotoApp_(id) {
  let f = null; try { if (/^[\w-]{20,}$/.test(String(id))) f = DriveApp.getFileById(String(id)); } catch (e) { /* apagado */ }
  if (!f || f.isTrashed() || !daEntrada_(f)) return { ok: false, erro: 'Não achei essa foto.' };
  const b = f.getBlob(), mime = String(b.getContentType()), bytes = b.getBytes();
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(mime) || bytes.length > FOTO_APP_MAX) return { ok: false, erro: 'O app não consegue abrir esse arquivo.' };
  return { ok: true, mime: mime, dados: Utilities.base64Encode(bytes) };
}
