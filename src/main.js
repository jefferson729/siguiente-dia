import './app.css';
import { Capacitor, registerPlugin } from '@capacitor/core';
const Alarma = registerPlugin('Alarma');
import { LocalNotifications } from '@capacitor/local-notifications';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { App } from '@capacitor/app';

const NATIVE = Capacitor.isNativePlatform();
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mins = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const toHM = m => p(Math.floor(m / 60) % 24) + ':' + p(m % 60);
const today = () => iso(new Date());
const tomorrow = () => iso(addD(new Date(), 1));
const fD = (s, o) => pd(s).toLocaleDateString('es-EC', o || { weekday: 'short', day: 'numeric', month: 'short' });
const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const strip = s => s.normalize('NFC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const nowM = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const numId = s => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return (Math.abs(h) % 2000000000) + 100; };

/* ---------- Datos: todo se guarda en el teléfono ---------- */
const DEF = { k: 'c', id: 'cfg', nombre: 'Jefferson', cierre: '21:00', ini: '07:00', fin: '19:00', dur: 60, av: 15, sonido: true, voz: true, ultimo: '', setup: false };
let items = new Map();
try { JSON.parse(localStorage.getItem('sd_items') || '[]').forEach(x => items.set(x.id, x)); } catch (e) {}
const cfg = () => ({ ...DEF, ...(items.get('cfg') || {}) });
const acts = () => [...items.values()].filter(x => x.k === 'a');
const gastos = () => [...items.values()].filter(x => x.k === 'g');
const keep = () => { try { localStorage.setItem('sd_items', JSON.stringify([...items.values()])); } catch (e) { toast('No se pudo guardar'); } };
function put(x) { items.set(x.id, x); keep(); render(); if (x.k !== 'g') reschedule(); }
function del(id) { const x = items.get(id); items.delete(id); keep(); render(); if (x && x.k !== 'g') reschedule(); }
const setCfg = o => put({ ...cfg(), ...o });
let view = 'agenda', day = nowM() >= mins(cfg().cierre) ? tomorrow() : today();
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2600); }

/*@PARSE@*/

/* ---------- Agenda automática ---------- */
function plan(dd) {
  const c = cfg(), L = acts().filter(a => a.d === dd), busy = [], out = [];
  for (const a of L.filter(a => a.h)) { const s = mins(a.h); busy.push([s, s + (a.dur || c.dur)]); out.push({ ...a, eh: a.h, sug: false }); }
  let cur = mins(c.ini);
  for (const a of L.filter(a => !a.h).sort((x, y) => (x.c || 0) - (y.c || 0))) {
    const du = a.dur || c.dur; let s = cur, hit;
    while ((hit = busy.find(b => s < b[1] && s + du > b[0]))) s = hit[1];
    busy.push([s, s + du]); cur = s + du; out.push({ ...a, eh: toHM(Math.min(s, 1439)), sug: true });
  }
  return out.sort((x, y) => mins(x.eh) - mins(y.eh));
}
const startOf = a => { const d = pd(a.d), [h, m] = a.eh.split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };
const avsOf = a => Array.isArray(a.avs) && a.avs.length ? a.avs : [+(a.av ?? cfg().av)];
const fAv = m => m === 0 ? 'a la hora' : m % 10080 === 0 ? (m / 10080 === 1 ? '1 semana' : m / 10080 + ' semanas') : m % 1440 === 0 ? (m / 1440 === 1 ? '1 día' : m / 1440 + ' días') : m % 60 === 0 ? (m / 60 === 1 ? '1 hora' : m / 60 + ' horas') : m + ' min';
const PRE = [0, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 4320, 10080];
const avTxt = a => avsOf(a).slice().sort((x, y) => y - x).map(fAv).map(x => x === 'a la hora' ? x : x + ' antes').join(', ');
const cuandoTxt = (a, rv) => rv === 0 ? `Es ahora, ${a.eh}` : rv >= 720 ? `Es el ${fD(a.d, { weekday: 'long', day: 'numeric', month: 'long' })} a las ${a.eh}` : `Empieza en ${fAv(rv)}, a las ${a.eh}`;
const addAct = (o, auto) => { const c = cfg(); const avs = [...new Set([...(o.avs || []), +c.av])].sort((a, b) => b - a); put({ k: 'a', id: 'a' + nid(), c: Date.now(), t: o.t, d: o.d, h: o.h || '', dur: o.dur || c.dur, avs, tipo: o.tipo || 'aviso', hecho: false, auto: !!auto }); };

/* ---------- Alarmas del sistema (funcionan con la app cerrada) ---------- */
let schedT = null;
const reschedule = () => { clearTimeout(schedT); schedT = setTimeout(doSched, 700); };
async function doSched() {
  if (!NATIVE) return;
  try {
    const pend = await LocalNotifications.getPending();
    if (pend.notifications.length) await LocalNotifications.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    const c = cfg(), now = Date.now(), list = [];
    for (const dd of [...new Set(acts().map(a => a.d))].filter(d => d >= today()).sort()) {
      for (const a of plan(dd)) {
        if (a.hecho) continue;
        const st = startOf(a);
        for (const rv of avsOf(a)) {
          const at = st - rv * 6e4; if (at <= now + 3000) continue;
          const call = a.tipo === 'llamada', cu = cuandoTxt(a, rv);
          list.push({ id: numId(a.id + '@' + rv) % 1000000, at, tipo: call ? 'llamada' : 'aviso', title: a.t, body: cu,
            speak: call ? `Hola ${c.nombre}. Te llamo para recordarte: ${a.t}. ${cu}.` : `${c.nombre}, recordatorio: ${a.t}. ${cu}.`,
            speak2: call ? `Repito: ${a.t}. ${cu}.` : '' });
        }
      }
    }
    list.sort((x, y) => x.at - y.at);
    try { await Alarma.programar({ items: list.slice(0, 400) }); } catch (e) { console.warn('alarma nativa', e); }
    const [ch, cm] = c.cierre.split(':').map(Number);
    const out = [{ id: 1, title: 'Cierre del día', body: `${c.nombre}, ¿cuánto gastaste hoy y qué vas a hacer mañana?`, channelId: 'cierre', smallIcon: 'ic_stat_sd', iconColor: '#FFB38A', schedule: { on: { hour: ch, minute: cm }, allowWhileIdle: true }, extra: { type: 'cierre' } }];
    await LocalNotifications.schedule({ notifications: out });
  } catch (e) { console.warn('sched', e); }
}
async function setupNative() {
  if (!NATIVE) return;
  try {
    await LocalNotifications.createChannel({ id: 'avisos', name: 'Recordatorios', description: 'Avisos de tus actividades', importance: 4, visibility: 1, vibration: true, lights: true, lightColor: '#FFB38A' });
    await LocalNotifications.createChannel({ id: 'llamadas', name: 'Llamadas importantes', description: 'Suena como llamada para lo importante', importance: 5, visibility: 1, vibration: true, sound: 'ring.wav', lights: true, lightColor: '#FF8A7A' });
    await LocalNotifications.createChannel({ id: 'cierre', name: 'Cierre del día', description: 'Pregunta nocturna por gastos y actividades de mañana', importance: 4, visibility: 1, vibration: true });
    await LocalNotifications.registerActionTypes({ types: [{ id: 'rec', actions: [{ id: 'ok', title: 'Listo' }, { id: 'snooze', title: 'Posponer 10 min' }] }] });
    LocalNotifications.addListener('localNotificationReceived', n => {
      const x = n.extra || {};
      if (x.type === 'cierre') { if ($('#ov').hidden) openCierre(); }
      else if (x.type === 'act') { const a = items.get(x.id); if (a && $('#ring').hidden) { const e = plan(a.d).find(z => z.id === a.id); if (e) ring(e, e.tipo === 'llamada', x.rv || 0, true); } }
    });
    LocalNotifications.addListener('localNotificationActionPerformed', async ({ actionId, notification: n }) => {
      const x = n.extra || {};
      if (x.type === 'cierre') { openCierre(); return; }
      if (x.type !== 'act') return;
      await stopRepeats(x.id, x.rv);
      if (actionId === 'snooze') snoozeN(n);
      else if (actionId === 'tap') { const a = items.get(x.id); if (a) { view = 'agenda'; day = a.d; render(); } }
    });
    App.addListener('backButton', () => {
      if (!$('#ring').hidden) { stopRing(); return; }
      if (!$('#ov').hidden) { close(); return; }
      if (view !== 'agenda') { view = 'agenda'; render(); return; }
      App.minimizeApp();
    });
    App.addListener('resume', () => { render(); reschedule(); });
    if (!cfg().setup) setTimeout(openSetup, 400); else reschedule();
  } catch (e) { console.warn('setup', e); }
}
async function stopRepeats(id, rv) { if (!NATIVE) return; try { await LocalNotifications.cancel({ notifications: [1, 2].map(k => ({ id: numId(id + '@' + rv + 'r' + k) })) }); } catch (e) {} }
async function snoozeN(n) { if (!NATIVE) return; try { await LocalNotifications.schedule({ notifications: [{ id: numId('sn' + Date.now()), title: n.title, body: 'Pospuesto: ' + n.body, channelId: n.channelId || 'avisos', actionTypeId: 'rec', smallIcon: 'ic_stat_sd', extra: n.extra, schedule: { at: new Date(Date.now() + 6e5), allowWhileIdle: true } }] }); toast('Te aviso en 10 minutos'); } catch (e) {} }
async function permisos() {
  if (!NATIVE) return { notif: 'granted', exact: 'granted' };
  let notif = 'denied', exact = 'granted';
  try { notif = (await LocalNotifications.checkPermissions()).display; } catch (e) {}
  try { exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm; } catch (e) {}
  let pant = true; try { pant = (await Alarma.puedePantallaCompleta()).ok; } catch (e) {}
  return { notif, exact, pant };
}

/* ---------- Voz ---------- */
let webRec = null;
async function micGo(b) {
  const tgt = b.dataset.mic;
  if (NATIVE) {
    try {
      const av = await SpeechRecognition.available();
      if (!av.available) { toast('El dictado no está disponible en este teléfono'); return; }
      let pm = await SpeechRecognition.checkPermissions();
      if (pm.speechRecognition !== 'granted') pm = await SpeechRecognition.requestPermissions();
      if (pm.speechRecognition !== 'granted') { toast('Activa el permiso del micrófono'); return; }
      b.classList.add('live');
      // Sin internet el teléfono usa su paquete de español sin conexión; si es-EC no está, prueba es-US y es-ES.
      let r = null, err = null;
      for (const language of ['es-EC', 'es-US', 'es-ES']) {
        try { r = await SpeechRecognition.start({ language, maxResults: 1, prompt: 'Te escucho…', partialResults: false, popup: true }); err = null; break; }
        catch (e) { err = e; if (/cancel/i.test(String(e && e.message))) break; }
      }
      b.classList.remove('live');
      const text = r && r.matches && r.matches[0]; if (text) appendTo(tgt, text);
      else if (err) toast(navigator.onLine ? 'No te escuché bien, intenta otra vez' : 'Sin internet: descarga el español sin conexión (ver Ajustes) o usa el micrófono del teclado');
    } catch (e) { b.classList.remove('live'); toast(navigator.onLine ? 'No te escuché bien, intenta otra vez' : 'Sin internet: descarga el español sin conexión (ver Ajustes)'); }
    return;
  }
  const W = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!W) { toast('Usa el micrófono del teclado'); return; }
  if (webRec) { webRec.stop(); return; }
  webRec = new W(); webRec.lang = 'es-EC'; b.classList.add('live');
  webRec.onresult = e => appendTo(tgt, e.results[0][0].transcript);
  webRec.onend = () => { webRec = null; b.classList.remove('live'); };
  webRec.start();
}
function appendTo(tgt, text) { const el = document.getElementById(tgt); if (!el) return; el.value = (el.value ? el.value + (tgt === 'cm' ? '\n' : ' ') : '') + text; el.dispatchEvent(new Event('input', { bubbles: true })); }
const say = txt => { if (!cfg().voz) return; if (NATIVE) TextToSpeech.speak({ text: txt, lang: 'es-ES', rate: 1, pitch: 1, volume: 1, category: 'ambient' }).catch(() => {}); else try { const u = new SpeechSynthesisUtterance(txt); u.lang = 'es-ES'; speechSynthesis.speak(u); } catch (e) {} };
const hush = () => { if (NATIVE) TextToSpeech.stop().catch(() => {}); else try { speechSynthesis.cancel(); } catch (e) {} };

/* ---------- Vistas ---------- */
const MIC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const PEN = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
const micB = t => `<button class="mic" data-mic="${t}" aria-label="Dictar por voz">${MIC}</button>`;
const actRow = a => { const c = cfg(); return `<li class="it${a.hecho ? ' done' : ''}"><div class="h">${esc(a.eh)}<small>${a.sug ? 'sugerida' : (a.dur || c.dur) + ' min'}</small></div><div><div class="tt">${esc(a.t)}</div><div class="meta"><span class="tag${a.tipo === 'llamada' ? ' call' : ''}">${a.tipo === 'llamada' ? 'Te llama' : 'Notificación'} · ${esc(avTxt(a))}</span></div></div><div class="acts"><button class="ic" data-done="${a.id}" aria-label="Marcar hecha"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 12l5 5L20 6"/></svg></button><button class="ic" data-ed="${a.id}" aria-label="Editar">${PEN}</button></div></li>`; };
function vAgenda() {
  const c = cfg(), t0 = new Date(); let chips = '';
  for (let i = 0; i < 14; i++) { const s = iso(addD(t0, i)), n = acts().filter(a => a.d === s).length; chips += `<button class="day${s === day ? ' on' : ''}" data-day="${s}"><small>${i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : fD(s, { weekday: 'short' })}</small><b>${pd(s).getDate()}</b>${n ? '<i></i>' : '<small>&nbsp;</small>'}</button>`; }
  const L = plan(day);
  return `${permBanner}<div class="days" id="days">${chips}</div>
  <div class="row"><label class="prev" for="jump">Otra fecha (días o meses adelante):</label><input type="date" id="jump" value="${day}" min="${today()}" style="flex:0 1 180px"></div>
  <div class="comp"><div class="row"><input id="qa" placeholder="Ej.: a las 8 reunión en la Prefectura" autocomplete="off">${micB('qa')}<button class="btn" id="qaB">Agendar</button></div><div class="prev" id="qaP">Escribe o dicta. Ej.: «el 15 de enero a las 10 entregar informe, avísame 2 días antes».</div></div>
  <h2>${day === today() ? 'Hoy' : day === tomorrow() ? 'Mañana' : cap(fD(day, { weekday: 'long' }))}, ${fD(day, { day: 'numeric', month: 'long' })}</h2>
  ${L.length ? `<ul class="list">${L.map(actRow).join('')}</ul>` : `<p class="empty">Nada agendado para este día. Lo que escribas sin hora se acomoda solo entre las ${esc(c.ini)} y las ${esc(c.fin)}.</p>`}`;
}
function vProx() {
  const t = today(), L = acts().filter(a => a.d >= t).sort((a, b) => (a.d + (a.h || '99')).localeCompare(b.d + (b.h || '99')));
  if (!L.length) return '<h2>Próximas actividades</h2><p class="empty">Aún no hay actividades futuras. Agenda con días o meses de anticipación desde la pestaña Agenda.</p>';
  let out = '<h2>Próximas actividades</h2>', mk = '';
  for (const a of L) { const m = a.d.slice(0, 7); if (m !== mk) { mk = m; out += `<div class="dh"><span>${cap(pd(a.d).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }))}</span></div>`; } out += `<div class="g"><span><b>${fD(a.d)}</b> · ${a.h ? esc(a.h) : 'sin hora'} — ${esc(a.t)}<br><small style="color:var(--mut)">${esc(avTxt(a))}</small></span><button class="ic" data-ed="${a.id}" aria-label="Editar">${PEN}</button></div>`; }
  return out;
}
function vGastos() {
  const t = today(), mo = t.slice(0, 7), G = gastos();
  const hoy = G.filter(g => g.d === t).reduce((s, g) => s + g.m, 0), mes = G.filter(g => g.d.startsWith(mo)), tm = mes.reduce((s, g) => s + g.m, 0);
  const by = {}; mes.forEach(g => by[g.cat] = (by[g.cat] || 0) + g.m);
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]), mx = cats.length ? cats[0][1] : 1;
  const days = [...new Set(G.map(g => g.d))].sort().reverse().slice(0, 31);
  return `<div class="big"><div><span>Gastado hoy</span><b>${money(hoy)}</b></div><div><span>Este mes</span><b>${money(tm)}</b></div></div>
  <div class="comp"><div class="row"><input id="ga" placeholder="Ej.: 25 diésel, 5,50 almuerzo y 2 peaje" autocomplete="off">${micB('ga')}</div><div class="row" style="margin-top:8px"><input type="date" id="gd" value="${t}" max="${t}" style="flex:0 1 180px"><button class="btn" id="gaB">Registrar</button></div><div class="prev" id="gaP">Puedes dictar varios gastos juntos.</div></div>
  <h2>En qué se va el dinero este mes</h2>${cats.length ? cats.map(([c, v]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${Math.max(3, v / mx * 100)}%"></i><span>${money(v)}</span></div>`).join('') : '<p class="empty">Sin gastos este mes.</p>'}
  <div class="row" style="margin:14px 0"><button class="btn pe" id="wa">Enviar resumen de hoy (WhatsApp)</button><button class="btn alt" id="csv">Exportar para Excel</button></div>
  <h2>Registro</h2>${days.length ? days.map(d => { const L = G.filter(g => g.d === d); return `<div class="dh"><span>${cap(fD(d, { weekday: 'long', day: 'numeric', month: 'short' }))}</span><span>${money(L.reduce((s, g) => s + g.m, 0))}</span></div>` + L.map(g => `<div class="g"><span>${esc(g.desc)} <span class="tag">${esc(g.cat)}</span></span><span class="row"><span class="am">${money(g.m)}</span><button class="ic" data-gd="${g.id}" aria-label="Borrar gasto">×</button></span></div>`).join(''); }).join('') : '<p class="empty">Todavía no registras gastos. Cada noche, en el cierre del día, te preguntaré cuánto gastaste.</p>'}`;
}
const resumen = d => { const L = gastos().filter(g => g.d === d); return `Gastos del ${fD(d, { weekday: 'long', day: 'numeric', month: 'long' })}:\n` + (L.length ? L.map(g => `• ${g.desc} (${g.cat}): ${money(g.m)}`).join('\n') : 'Sin gastos') + `\nTotal: ${money(L.reduce((s, g) => s + g.m, 0))}`; };
function vAjustes() {
  const c = cfg(); const f = (k, l, t, x) => `<label><span>${l}</span><input data-cf="${k}" type="${t}" value="${esc(c[k])}" ${x || ''}></label>`;
  return `<h2>Ajustes</h2><div class="set">
  ${f('nombre', 'Tu nombre', 'text')}${f('cierre', 'Hora del cierre del día (te pregunta qué harás mañana)', 'time')}${f('ini', 'Empieza tu jornada', 'time')}${f('fin', 'Termina tu jornada', 'time')}${f('dur', 'Duración normal de una actividad (min)', 'number', 'min="5" step="5"')}${f('av', 'Recordatorio por defecto (min antes)', 'number', 'min="0" step="5"')}
  <label><span>Leer los avisos en voz alta</span><select data-cf="voz"><option value="1"${c.voz ? ' selected' : ''}>Sí</option><option value="0"${c.voz ? '' : ' selected'}>No</option></select></label></div>
  <div class="row" style="margin-top:16px"><button class="btn" id="test">Probar llamada en 30 s</button><button class="btn alt" id="testA">Probar aviso con voz</button><button class="btn alt" id="testC">Abrir el cierre del día</button><button class="btn alt" id="perm">Revisar permisos</button></div>
  <h2>Respaldo</h2><p class="prev" style="margin-top:0">Todo se guarda solo en este teléfono. Haz un respaldo de vez en cuando y guárdalo en Drive o envíatelo por WhatsApp.</p>
  <div class="row"><button class="btn alt" id="bk">Crear respaldo</button><label class="btn alt" style="display:inline-grid;place-items:center">Restaurar respaldo<input type="file" id="rs" accept=".json,application/json,text/plain" hidden></label></div>
  <p class="note">Asistente Next Day funciona sin internet. Las alarmas las programa el propio teléfono, así que suenan aunque la app esté cerrada. Si tu teléfono cierra apps para ahorrar batería (Xiaomi, Huawei, Samsung), en Ajustes del teléfono › Batería pon Asistente Next Day como «Sin restricciones».</p><p class="note"><b>Para el dictado y la voz sin internet</b> (se hace una sola vez, con internet): 1) Abre la app <b>Google</b> › tu foto › Configuración › Voz › <b>Reconocimiento de voz sin conexión</b> y descarga <b>Español</b>. 2) En Ajustes del teléfono › Sistema › Idioma › <b>Salida de texto a voz</b> › Motor de Google › Instalar datos de voz › descarga <b>Español</b>. Después el dictado y la lectura en voz de las llamadas funcionan sin datos ni wifi. Si el dictado no responde, usa el micrófono del teclado.</p><div class="about" style="margin:22px 0 10px;padding:14px;border:1px solid var(--line);border-radius:14px;font-size:13px;line-height:1.5;color:var(--mut)"><b style="color:var(--ink);font-size:15px">Asistente Next Day</b><br>Aplicación creada por el <b style="color:var(--ink)">Ing. Jefferson Aldair Carvajal Pérez</b>.<br>© 2026 Todos los derechos reservados. Obra protegida por derechos de autor según el Código Orgánico de la Economía Social de los Conocimientos, Creatividad e Innovación (Ecuador). Se prohíbe su copia, clonación, modificación, ingeniería inversa, distribución o venta sin autorización escrita del autor. Solo el autor puede venderla o autorizar su venta.</div>`;
}
let permBanner = '';
async function refreshPerm() { const r = await permisos(); permBanner = (r.notif !== 'granted' || r.exact !== 'granted' || r.pant === false) ? '<button class="unlock" id="perm">Faltan permisos para que las alarmas suenen a tiempo. Toca aquí para activarlos.</button>' : ''; render(); }
function render() {
  const a = $('#app'); const f = document.activeElement && document.activeElement.id, el = f && document.getElementById(f), val = el && el.value;
  a.innerHTML = view === 'agenda' ? vAgenda() : view === 'prox' ? vProx() : view === 'gastos' ? vGastos() : vAjustes();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  if (f === 'qa' || f === 'ga') { const n = document.getElementById(f); if (n) { n.value = val; n.focus(); } }
  const on = $('.day.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/* ---------- Hojas: editor, permisos, cierre ---------- */
function sheet(h) { $('#sh').innerHTML = h; $('#ov').hidden = false; }
function close() { $('#ov').hidden = true; $('#sh').innerHTML = ''; }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov') close(); });
function openEdit(id) {
  const a = items.get(id); if (!a) return; const c = cfg();
  sheet(`<h3>Editar actividad</h3><p class="sub">${esc(fD(a.d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p>
  <div class="set"><label><span>Qué</span><input id="eT" value="${esc(a.t)}"></label><label><span>Fecha</span><input id="eD" type="date" value="${a.d}"></label><label><span>Hora (vacía = la acomodo yo)</span><input id="eH" type="time" value="${a.h}"></label><label><span>Duración (min)</span><input id="eU" type="number" min="5" step="5" value="${a.dur || c.dur}"></label>
  <div style="padding:10px 0;border-bottom:1px solid var(--line)"><span>Recordatorios (marca los que quieras)</span><div class="row" style="margin-top:8px">${PRE.map(v => `<label class="chk"><input type="checkbox" data-av="${v}"${avsOf(a).includes(v) ? ' checked' : ''}> ${fAv(v)}</label>`).join('')}</div></div>
  <label><span>Cómo avisar</span><select id="eY"><option value="aviso">Notificación</option><option value="llamada"${a.tipo === 'llamada' ? ' selected' : ''}>Como llamada (insiste 3 veces)</option></select></label></div>
  <div class="row" style="margin-top:16px"><button class="btn" id="eS">Guardar</button><button class="btn alt" id="eX">Cancelar</button><button class="btn alt" id="eDel" style="color:var(--red);margin-left:auto">Borrar</button></div>`);
  $('#eS').onclick = () => { put({ ...a, t: $('#eT').value.trim() || a.t, d: $('#eD').value || a.d, h: $('#eH').value, dur: +$('#eU').value || c.dur, avs: [...$('#sh').querySelectorAll('[data-av]:checked')].map(x => +x.dataset.av).sort((x, y) => y - x), av: null, tipo: $('#eY').value }); close(); };
  $('#eX').onclick = close; $('#eDel').onclick = () => { del(a.id); close(); toast('Actividad borrada'); };
}
async function openSetup() {
  sheet(`<h3>Bienvenido a Asistente Next Day</h3><p class="sub">Para que las alarmas suenen a la hora exacta, aunque la app esté cerrada, el teléfono necesita estos permisos.</p>
  <div class="g"><span><b>1.</b> Mostrar notificaciones</span><button class="btn" id="p1">Permitir</button></div>
  <div class="g"><span><b>2.</b> Alarmas exactas</span><button class="btn" id="p2">Permitir</button></div>
  <div class="g"><span><b>3.</b> Pantalla de llamada (para que la llamada aparezca aunque el teléfono esté bloqueado)</span><button class="btn" id="p4">Permitir</button></div>
  <div class="g"><span><b>4.</b> Micrófono para dictar (se pide al usar la voz)</span></div>
  <div class="row" style="margin-top:16px"><button class="btn pe" id="p3">Listo</button></div><p class="sub" style="margin-top:14px;font-size:12px">Creada por el Ing. Jefferson Aldair Carvajal Pérez. © 2026 Todos los derechos reservados.</p>`);
  $('#p1').onclick = async () => { try { await LocalNotifications.requestPermissions(); } catch (e) {} refreshPerm(); toast('Hecho'); };
  $('#p2').onclick = async () => { try { await LocalNotifications.changeExactNotificationSetting(); } catch (e) {} refreshPerm(); };
  $('#p4').onclick = async () => { try { const r = await Alarma.puedePantallaCompleta(); if (r.ok) toast('Ya está permitido'); else await Alarma.abrirPantallaCompleta(); } catch (e) { toast('Ya está permitido'); } refreshPerm(); };
  $('#p3').onclick = () => { setCfg({ setup: true }); close(); refreshPerm(); reschedule(); };
}
let cz = { paso: 1, lista: [] };
function openCierre() { cz = { paso: 1, lista: [] }; drawCierre(); say(`${cfg().nombre}, es hora del cierre del día. ¿Cuánto gastaste hoy?`); }
function drawCierre() {
  const c = cfg(), t = today(), m = tomorrow(), st = `<div class="steps">${[1, 2, 3].map(i => `<i class="${i <= cz.paso ? 'on' : ''}"></i>`).join('')}</div>`;
  if (cz.paso === 1) {
    const L = gastos().filter(g => g.d === t);
    sheet(`${st}<h3>¿Cuánto gastaste hoy y en qué?</h3><p class="sub">Dicta o escribe, por ejemplo: «30 diésel, 6 almuerzo, 45 jornal del ayudante».</p>
    ${L.length ? L.map(g => `<div class="g"><span>${esc(g.desc)} <span class="tag">${esc(g.cat)}</span></span><span class="am">${money(g.m)}</span></div>`).join('') + `<div class="g"><b>Total de hoy</b><b class="am">${money(L.reduce((s, g) => s + g.m, 0))}</b></div>` : ''}
    <div class="row" style="margin-top:10px"><input id="cg" placeholder="Monto y en qué">${micB('cg')}<button class="btn alt" id="cgB">Añadir</button></div>
    <div class="row" style="margin-top:16px"><button class="btn" id="n1">${L.length ? 'Listo, seguir' : 'Hoy no gasté nada'}</button><button class="btn alt" id="cx">Más tarde</button></div>`);
    const add = () => { const G = parseGastos($('#cg').value); if (!G.length) { toast('No encontré un monto'); return; } G.forEach(g => put({ k: 'g', id: 'g' + nid(), d: t, ...g })); drawCierre(); };
    $('#cgB').onclick = add; $('#cg').onkeydown = e => { if (e.key === 'Enter') add(); };
    $('#n1').onclick = () => { if ($('#cg').value.trim()) add(); cz.paso = 2; drawCierre(); say('¿Qué actividades vas a hacer mañana?'); };
    $('#cx').onclick = close;
  } else if (cz.paso === 2) {
    sheet(`${st}<h3>¿Qué vas a hacer mañana?</h3><p class="sub">${cap(fD(m, { weekday: 'long', day: 'numeric', month: 'long' }))}. Una actividad por línea, con hora si la sabes. Lo que no tenga hora lo acomodo desde las ${esc(c.ini)}.</p>
    <div class="row" style="align-items:start"><textarea id="cm" placeholder="a las 7 despachar hormigón en Chimbo&#10;a las 10 audiencia en la Fiscalía&#10;revisar planilla de la Prefectura&#10;llamar al proveedor de cemento">${esc(cz.txt || '')}</textarea>${micB('cm')}</div>
    <div class="row" style="margin-top:16px"><button class="btn" id="n2">Organizar mi día</button><button class="btn alt" id="b2">Atrás</button></div>`);
    $('#n2').onclick = () => { cz.txt = $('#cm').value; cz.lista = splitActs(cz.txt).map(s => parseAct(s, m)); if (!cz.lista.length) { toast('Escribe al menos una actividad'); return; } cz.paso = 3; drawCierre(); };
    $('#b2').onclick = () => { cz.paso = 1; drawCierre(); };
  } else {
    const pv = cz.lista.map((o, i) => `<div class="g"><span><b>${o.d === m ? (o.h || '—') : fD(o.d) + ' ' + (o.h || '')}</b> ${esc(o.t)}${o.tipo === 'llamada' ? ' <span class="tag call">Te llama</span>' : ''}${o.avs ? ' <span class="tag">' + esc(o.avs.map(fAv).join(', ')) + ' antes</span>' : ''}</span><button class="ic" data-rm="${i}" aria-label="Quitar">×</button></div>`).join('');
    sheet(`${st}<h3>Así queda tu mañana</h3><p class="sub">Revisa. Las que no tienen hora se ubican solas en los huecos libres.</p>${pv}
    <div class="row" style="margin-top:16px"><button class="btn" id="n3">Guardar agenda</button><button class="btn alt" id="b3">Corregir</button></div>`);
    $('#sh').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { cz.lista.splice(+b.dataset.rm, 1); drawCierre(); });
    $('#b3').onclick = () => { cz.paso = 2; drawCierre(); };
    $('#n3').onclick = () => { cz.lista.forEach(o => addAct({ ...o }, true)); setCfg({ ultimo: today() }); day = m; view = 'agenda'; close(); render(); const L = plan(m); say(L.length ? `Listo. Mañana empiezas a las ${L[0].eh} con ${L[0].t}.` : 'Listo.'); toast('Agenda de mañana guardada'); };
  }
}

/* ---------- Pantalla de aviso dentro de la app ---------- */
function stopRing() { $('#ring').hidden = true; hush(); }
function ring(a, llamada, rv) {
  const r = $('#ring'), c = cfg(), cuando = cuandoTxt(a, rv || 0);
  r.innerHTML = `<div><div class="bell"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${llamada ? 'M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z' : 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0'}"/></svg></div>
  <p class="who">${llamada ? 'Asistente Next Day te está llamando' : 'Recordatorio'}</p><h3>${esc(a.t)}</h3><p class="who">${esc(cuando)}</p>
  <div class="bt"><div><button id="rOk" style="background:#2e9e62">${llamada ? 'Contestar' : 'Listo'}</button><small>Entendido</small></div><div><button id="rSn" style="background:#c8453a">10 min</button><small>Posponer</small></div></div></div>`;
  r.hidden = false; say(`${c.nombre}, recordatorio: ${a.t}. ${cuando}.`);
  $('#rOk').onclick = () => { stopRing(); stopRepeats(a.id, rv || 0); };
  $('#rSn').onclick = () => { stopRing(); stopRepeats(a.id, rv || 0); if (NATIVE) snoozeN({ title: a.t, body: cuando, channelId: llamada ? 'llamadas' : 'avisos', extra: { type: 'act', id: a.id, rv: rv || 0 } }); };
}

/* ---------- Eventos ---------- */
async function share(text) { try { await Share.share({ title: 'Asistente Next Day', text, dialogTitle: 'Enviar con…' }); } catch (e) { try { await navigator.clipboard.writeText(text); toast('Copiado'); } catch (x) {} } }
async function shareFile(name, data) {
  if (!NATIVE) { const u = URL.createObjectURL(new Blob([data])); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); return; }
  try { const r = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding: Encoding.UTF8 }); await Share.share({ title: name, files: [r.uri], dialogTitle: 'Guardar o enviar' }); } catch (e) { if (!String(e && e.message).includes('cancel')) toast('No se pudo exportar'); }
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.v) { view = b.dataset.v; render(); scrollTo(0, 0); }
  else if (b.dataset.day) { day = b.dataset.day; render(); }
  else if (b.dataset.done) { const a = items.get(b.dataset.done); if (a) put({ ...a, hecho: !a.hecho }); }
  else if (b.dataset.ed) openEdit(b.dataset.ed);
  else if (b.dataset.gd) { del(b.dataset.gd); toast('Gasto borrado'); }
  else if (b.dataset.mic) micGo(b);
  else if (b.id === 'qaB') addQuick();
  else if (b.id === 'gaB') addG();
  else if (b.id === 'openC' || b.id === 'testC') openCierre();
  else if (b.id === 'perm') openSetup();
  else if (b.id === 'test' || b.id === 'testA') {
    const llamada = b.id === 'test';
    if (!NATIVE) { ring({ t: 'Prueba de alarma', eh: toHM(nowM()), id: 'x', d: today() }, llamada, 0); return; }
    try { await Alarma.prueba({ segundos: 30, tipo: llamada ? 'llamada' : 'aviso', title: llamada ? 'Prueba de llamada' : 'Prueba de aviso', body: 'Si escuchas esto, funciona.', speak: llamada ? `Hola ${cfg().nombre}. Esta es una prueba de Asistente Next Day. Las llamadas funcionan.` : `${cfg().nombre}, esta es una prueba de aviso con voz.` }); toast('Bloquea el teléfono y espera 30 segundos'); } catch (x) { toast('Revisa los permisos'); }
  }
  else if (b.id === 'wa') share(resumen(today()));
  else if (b.id === 'csv') { const rows = [['Fecha', 'Descripción', 'Categoría', 'Monto']].concat(gastos().sort((a, b) => a.d.localeCompare(b.d)).map(g => [g.d, g.desc, g.cat, g.m.toFixed(2).replace('.', ',')])); shareFile('gastos_siguiente_dia.csv', '﻿' + rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(';')).join('\r\n')); }
  else if (b.id === 'bk') shareFile(`respaldo_siguiente_dia_${today()}.json`, JSON.stringify({ app: 'siguiente-dia', v: 1, items: [...items.values()] }));
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'qa') { const v = t.value.trim(), P = $('#qaP'); if (!v) { P.textContent = 'Escribe o dicta lo que vas a hacer.'; return; } const o = parseAct(v, day); P.innerHTML = `→ <b>${esc(cap(fD(o.d, { weekday: 'long', day: 'numeric', month: 'short' })))}</b> · <b>${o.h || 'hora automática'}</b> · ${esc(o.t)}${o.tipo === 'llamada' ? ' · te llama' : ''}${o.avs ? ' · aviso ' + esc(o.avs.map(fAv).join(', ')) + ' antes' : ''}`; }
  else if (t.id === 'ga') { const G = parseGastos(t.value); $('#gaP').innerHTML = G.length ? G.map(g => `<b>${money(g.m)}</b> ${esc(g.desc)} (${esc(g.cat)})`).join(' · ') : 'Escribe el monto y en qué.'; }
  else if (t.dataset.cf) { const k = t.dataset.cf; let v = t.value; if (k === 'dur' || k === 'av') v = Math.max(0, +v || 0); if (k === 'voz') v = v === '1'; clearTimeout(t._t); t._t = setTimeout(() => { if (cfg()[k] !== v && v !== '') setCfg({ [k]: v }); }, 600); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'jump' && e.target.value) { day = e.target.value; render(); }
  if (e.target.id === 'rs' && e.target.files[0]) {
    const fr = new FileReader();
    fr.onload = () => { try { const j = JSON.parse(fr.result); if (j.app !== 'siguiente-dia' || !Array.isArray(j.items)) throw 0; j.items.forEach(x => { if (x && typeof x.id === 'string') items.set(x.id, x); }); keep(); render(); reschedule(); toast('Respaldo restaurado: ' + j.items.length + ' registros'); } catch (x) { toast('Ese archivo no es un respaldo válido'); } };
    fr.readAsText(e.target.files[0]);
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'qa') addQuick(); if (e.key === 'Enter' && e.target.id === 'ga') addG(); });
function addQuick() { const i = $('#qa'), v = i.value.trim(); if (!v) return; const L = splitActs(v).map(s => parseAct(s, day)); L.forEach(o => addAct(o)); i.value = ''; day = L[0].d; render(); toast(L.length > 1 ? L.length + ' actividades agendadas' : 'Agendado para ' + fD(L[0].d) + (L[0].h ? ' a las ' + L[0].h : '')); }
function addG() { const i = $('#ga'), G = parseGastos(i.value), d = $('#gd').value || today(); if (!G.length) { toast('No encontré un monto'); return; } G.forEach(g => put({ k: 'g', id: 'g' + nid(), d, ...g })); i.value = ''; toast('Gasto registrado'); }

/* ---------- Arranque ---------- */
render();
setupNative().then(refreshPerm);
if (!NATIVE) setInterval(() => { const c = cfg(); if (nowM() >= mins(c.cierre) && c.ultimo !== today() && $('#ov').hidden && !openCierre.done) { openCierre.done = true; openCierre(); } }, 30000);

/* Pantalla de autoría al abrir */
setTimeout(() => { const sp = document.getElementById('splash'); if (sp) { sp.style.opacity = '0'; setTimeout(() => sp.remove(), 600); } }, 2500);
