// Manda un "timbre" al celular; el celular arma el texto del día con lo que guardó la app.
const fs = require('fs');
const path = require('path');
const webpush = require(path.join(__dirname, 'node_modules', 'web-push'));

function chile(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const get = t => +parts.find(p => p.type === t).value;
  return { day: get('day'), min: get('hour') * 60 + get('minute') };
}

function slotFor(min) {
  if (min >= 8 * 60 + 45 && min < 9 * 60 + 55) return 'am';
  if (min >= 21 * 60 + 45 && min < 22 * 60 + 55) return 'pm';
  return null;
}

function output(k, v) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
}

async function main() {
  const now = chile(new Date());
  let slot = (process.env.SLOT || '').trim();
  if (!slot) {
    slot = slotFor(now.min);
    if (!slot) { console.log('No es la hora de ningún aviso en Chile; no se manda nada.'); return; }
  }
  if (!['am', 'pm', 'test'].includes(slot)) { console.log('Aviso desconocido: ' + slot); process.exitCode = 1; return; }
  if (slot === 'am' && now.day === 1 && !process.env.SLOT) output('keepalive', 'yes');

  const raw = (process.env.AVISOS || '').trim();
  if (!raw) { console.log('Todavía no está el secreto AVISOS: falta pegar el código de la app.'); return; }
  let cfg;
  try { cfg = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')); } catch (e) { cfg = null; }
  if (!cfg || !cfg.s || !cfg.pub || !cfg.priv) { console.log('El código AVISOS no se pudo leer: vuelve a copiarlo desde la app.'); process.exitCode = 1; return; }

  webpush.setVapidDetails('https://barbara973.github.io/mi-pauta/', cfg.pub, cfg.priv);
  try {
    const r = await webpush.sendNotification(cfg.s, JSON.stringify({ slot }), { TTL: 4 * 3600, urgency: 'high' });
    console.log('Aviso ' + slot + ' enviado (' + r.statusCode + ').');
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) console.log('El celular ya no recibe avisos con este código: actívalos de nuevo en la app y pega el código nuevo.');
    else console.log('No se pudo mandar el aviso: ' + (e.statusCode || '') + ' ' + (e.body || e.message));
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { chile, slotFor };
