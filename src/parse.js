/* ---------- Voz → actividad ---------- */
const MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DIAS=['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];
const NUM={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,media:.5};
const NW='un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce';
const num=x=>/^\d+$/.test(x)?+x:(NUM[x]||0);
const QL='am|pm|a\\.m\\.|p\\.m\\.|de la manana|de la tarde|de la noche|de la madrugada|en la manana|en la tarde|en la noche|del dia';
const adj=(h,q)=>{q=q||'';if(/pm|p\.m|tarde|noche/.test(q)){if(h<12)h+=12}else if(/am|a\.m|manana|madrugada|dia/.test(q)){if(h===12)h=0}else if(h>=1&&h<=6)h+=12;return h};
function parseAct(raw,base){
  const o=raw.normalize('NFC').trim(),n=strip(o),cut=[];
  const take=re=>{const m=re.exec(n);if(m&&!cut.some(c=>m.index<c[1]&&m.index+m[0].length>c[0])){cut.push([m.index,m.index+m[0].length]);return m}return null};
  let h=null,mi=0,dur=null,d=null,m;
  if(m=take(new RegExp(`\\b(?:a eso de |desde |tipo )?a las? (\\d{1,2}|${NW})(?:[:h.](\\d{2})| y (media|cuarto))?(?: ?(${QL}))?(?=\\W|$)`))){h=adj(num(m[1]),m[4]);mi=m[2]?+m[2]:m[3]==='media'?30:m[3]==='cuarto'?15:0}
  else if(m=take(new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))? ?(${QL})(?=\\W|$)`))){h=adj(+m[1],m[3]);mi=m[2]?+m[2]:0}
  else if(m=take(/\b(\d{1,2}):(\d{2})\b/)){h=+m[1];mi=+m[2]}
  else if(m=take(/\b(?:al |a )?medio ?dia\b/)){h=12}
  else if(m=take(/\b(?:en|por|durante) la (manana|tarde|noche)\b/)){h={manana:8,tarde:15,noche:19}[m[1]]}
  if(m=take(new RegExp(`\\b(?:por|durante) (\\d+|${NW}|media) (horas?|minutos?|min)\\b`))){const k=num(m[1]);dur=/^h/.test(m[2])?Math.round(k*60):k}
  const avs=[];let ra=new RegExp(`\\b(?:y )?(?:recuerdame|recordarme|avisame|avisarme|con aviso|aviso|recordatorio)?(?: de| con)? ?(\\d+|${NW}|media) (minutos?|min|horas?|dias?|semanas?) antes\\b`);
  for(let j=0;j<4&&(m=take(ra));j++){const k=num(m[1]);avs.push(Math.round(k*(/^h/.test(m[2])?60:/^d/.test(m[2])?1440:/^s/.test(m[2])?10080:1)))}
  if(m=take(/\b(?:recuerdame|avisame)? ?(?:el|un) dia antes\b/))avs.push(1440);
  if(m=take(/\b(?:recuerdame|avisame)? ?(?:una|la) semana antes\b/))avs.push(10080);
  const t0=new Date();t0.setHours(0,0,0,0);
  if(m=take(/\bpasado manana\b/))d=addD(t0,2);
  else if(m=take(/\b(?:para )?manana\b/))d=addD(t0,1);
  else if(m=take(/\b(?:para )?hoy\b/))d=t0;
  else if(m=take(new RegExp(`\\b(?:en|dentro de) (\\d+|${NW}) (dias?|semanas?|mes|meses|anos?)\\b`))){const k=num(m[1]);d=new Date(t0);if(/^d/.test(m[2]))d.setDate(d.getDate()+k);else if(/^s/.test(m[2]))d.setDate(d.getDate()+7*k);else if(/^m/.test(m[2]))d.setMonth(d.getMonth()+k);else d.setFullYear(d.getFullYear()+k)}
  else if(m=take(new RegExp(`\\b(?:el |para el )?(\\d{1,2}) de (${MES.join('|')})(?: (?:de|del) (\\d{4}))?\\b`))){d=new Date(m[3]?+m[3]:t0.getFullYear(),MES.indexOf(m[2]),+m[1]);if(!m[3]&&d<t0)d.setFullYear(d.getFullYear()+1)}
  else if(m=take(/\b(?:el |para el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)){let y=m[3]?+m[3]:t0.getFullYear();if(y<100)y+=2000;d=new Date(y,+m[2]-1,+m[1]);if(!m[3]&&d<t0)d.setFullYear(y+1)}
  else if(m=take(new RegExp(`\\b(?:el |este |para el )?(?:proximo )?(${DIAS.join('|')})(?: proximo| que viene)?\\b`))){const w=DIAS.indexOf(m[1]);d=addD(t0,((w-t0.getDay()+7)%7)||7)}
  cut.sort((a,b)=>b[0]-a[0]);let t=o;for(const c of cut)t=t.slice(0,c[0])+' '+t.slice(c[1]);
  t=t.replace(/\s+/g,' ').trim();
  for(let i=0;i<4;i++)t=t.replace(/^(?:[,.;:-]|y|e|luego|despu[eé]s|tengo que|tengo|debo|voy a|hay que|que|para|el|la)\s+/i,'').replace(/\s+(?:y|a|el|la|de|para|,|\.)$/i,'').replace(/[,.;]+$/,'').trim();
  const tipo=/\b(alarma|despertar|importante|urgente|llamame|llamarme)\b/.test(n)?'llamada':'aviso';
  return{t:cap(t)||'Actividad',d:d?iso(d):base,h:h!=null&&h<24?p(h)+':'+p(mi%60):'',dur,tipo,avs:avs.length?avs:null};
}
const splitActs=s=>s.split(/\n|;|\.\s+|,\s*(?:luego|despues|después)\s+|\s+y\s+(?:luego|despues|después)\s+|\s+luego\s+|\s+despu[eé]s\s+/i).map(x=>x.trim()).filter(x=>x.length>1);

/* ---------- Voz → gasto ---------- */
const CATS=[['Combustible',/diesel|gasolina|combustible|tanqueo|galon/],['Alimentación',/almuerzo|comida|desayuno|merienda|cena|cola|agua de|cafe|snack/],['Materiales',/cemento|arena|ripio|varilla|hierro|material|bloque|piedra|clavo|alambre|tubo/],['Sueldos y jornales',/sueldo|jornal|obrero|peon|ayudante|maestro|operador|chofer|pago a/],['Vehículos',/llanta|aceite|repuesto|mecanic|mantenimiento|filtro|bateria|lavada|mixer|volqueta|retro/],['Transporte',/pasaje|taxi|peaje|bus|parqueo|flete/],['Servicios',/luz|internet|telefono|recarga|saldo|plan|agua potable/]];
const catOf=s=>{const n=strip(s);for(const[c,r]of CATS)if(r.test(n))return c;return 'Otros'};
function parseGastos(raw){return raw.split(/\n|;|,(?!\d)|\s+y\s+(?=\$?\s?\d)|\s+tambien\s+|\s+también\s+/i).map(s=>s.trim()).filter(Boolean).map(s=>{const m=s.match(/(\d+(?:[.,]\d{1,2})?)/);if(!m)return null;let d=strip(s).replace(m[0],' ').replace(/\b(gaste|pague|compre|dolares|dolar|usd|centavos|ctvs|me costo|costo|fue)\b|\$/g,' ').replace(/\s+/g,' ').trim().replace(/^(en|de|por|un|una|el|la)\s+/,'').trim();return{m:parseFloat(m[1].replace(',','.')),desc:cap(d)||'Gasto',cat:catOf(s)}}).filter(x=>x&&x.m>0)}

