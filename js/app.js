import { db, nuevoId, pedirAlmacenamientoPersistente, ALMACENES } from './db.js';
import { RECETAS_CREADOR, TUTORIALES } from './creador.js';
import { catalogoBase, NUTRIENTES } from './catalogo.js';
import { calcularObjetivos, explicacionFormulas, aguaRecomendada, NIVELES_ACTIVIDAD, OBJETIVOS, PROVISIONAL } from './formulas.js';
import { ICONOS } from './iconos.js';
import { dibujoDe } from './dibujos.js';

// =========================================================
// Estado en memoria
// =========================================================
const estado = {
  alimentos: [],
  comidas: [],
  perfil: null,
  cocinaPestana: 'cocina',
  cocinaBusqueda: '',
  recetas: [],
  recetasPestana: 'mias',
  recetaBorrador: null, // receta que se está creando o editando
  compra: [],           // lista de la compra: { id, texto, alimentoId, hecho, super }
  compraBusqueda: '',
  compraAbierta: false, // si se ve la lista de "Tus productos" para añadir
  nombreNuevo: '',      // nombre con el que se abre "Nuevo alimento" desde la compra
};

let plato = null; // comida que se está armando

const MOMENTOS = {
  salado: [['desayuno', 'Desayuno'], ['comida', 'Comida'], ['cena', 'Cena']],
  dulce: [['desayuno', 'Desayuno'], ['postre', 'Postre'], ['merienda', 'Merienda']],
};
const NOMBRE_MOMENTO = { desayuno: 'Desayuno', comida: 'Comida', cena: 'Cena', postre: 'Postre', merienda: 'Merienda' };
const COLUMNAS = [['carbos', 'Carbos'], ['proteina', 'Proteína'], ['grasas', 'Grasas']];

// =========================================================
// Utilidades
// =========================================================
const $ = (sel) => document.querySelector(sel);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r = (n) => Math.round(n || 0);
const r1 = (n) => Math.round((n || 0) * 10) / 10;
const coma = (n) => r1(n).toLocaleString('es-ES'); // 1,5 en vez de 1.5

function fechaISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function lunesDeEstaSemana() {
  const d = new Date();
  const dia = (d.getDay() + 6) % 7; // lunes = 0
  d.setDate(d.getDate() - dia);
  return fechaISO(d);
}
const alimentoPorId = (id) => estado.alimentos.find(a => a.id === id);

// Foto del alimento o, si no tiene, su dibujo.
const figura = (a) => a.foto
  ? `<img class="figura" src="${a.foto}" alt="">`
  : `<span class="figura dibujo" aria-hidden="true">${dibujoDe(a.nombre)}</span>`;
const hojaReal = `<span class="hoja-real" role="img" aria-label="Comida real" title="Comida real">${ICONOS.hoja}</span>`;

// Cantidad en la unidad del alimento (gramos o piezas) -> gramos
function aGramos(alimento, cantidad) {
  return alimento.gramosPieza > 0 ? cantidad * alimento.gramosPieza : cantidad;
}
function unidad(alimento) { return alimento.gramosPieza > 0 ? 'ud' : 'g'; }

function nutrientesDe(alimento, cantidad) {
  const g = aGramos(alimento, cantidad);
  const res = {};
  for (const [k] of NUTRIENTES) res[k] = ((alimento.valores[k] || 0) * g) / 100;
  return res;
}
function sumar(items) {
  const total = {};
  for (const [k] of NUTRIENTES) total[k] = 0;
  for (const { id, cant } of items) {
    const a = alimentoPorId(id);
    if (!a) continue;
    const n = nutrientesDe(a, cant);
    for (const k in n) total[k] += n[k];
  }
  return total;
}
function comidasDeHoy() {
  const hoy = fechaISO();
  return estado.comidas.filter(c => c.fecha === hoy).sort((a, b) => a.ts - b.ts);
}
function usosEstaSemana(idAlimento) {
  const lunes = lunesDeEstaSemana();
  let n = 0;
  for (const c of estado.comidas) {
    if (c.fecha >= lunes && c.items && c.items.some(i => i.id === idAlimento)) n++;
  }
  return n;
}
function momentoSugerido(grupo) {
  const h = new Date().getHours();
  if (grupo === 'salado') return h < 11 ? 'desayuno' : h < 17 ? 'comida' : 'cena';
  if (h < 11) return 'desayuno';
  if (h >= 14 && h < 16) return 'postre';
  if (h >= 20) return 'postre';
  return 'merienda';
}

function toast(texto, textoBoton, alPulsar) {
  document.querySelectorAll('.aviso-toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'aviso-toast';
  t.textContent = texto;
  if (textoBoton) {
    const b = document.createElement('button');
    b.textContent = textoBoton;
    b.onclick = () => { t.remove(); alPulsar(); };
    t.appendChild(b);
  }
  document.body.appendChild(t);
  setTimeout(() => t.remove(), textoBoton ? 5000 : 2400);
}

// Ventana emergente con botones. Devuelve el índice del botón pulsado (o -1 si se cierra).
async function preguntar(titulo, html, botones) {
  return (await ventana(titulo, html, botones)).i;
}

// Igual que preguntar, pero si la ventana tiene campos devuelve también lo escrito.
function ventana(titulo, html, botones) {
  return new Promise(resolve => {
    const capa = document.createElement('div');
    capa.className = 'capa-modal';
    capa.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <h2>${titulo}</h2><form onsubmit="return false">${html}</form>
      <div class="acciones">${botones.map((b, i) =>
        `<button type="button" class="btn ${b.clase || ''}" data-i="${i}">${b.texto}</button>`).join('')}</div></div>`;
    capa.addEventListener('click', e => {
      if (e.target === capa) { capa.remove(); resolve({ i: -1 }); return; }
      const b = e.target.closest('[data-i]');
      if (b) {
        const datos = Object.fromEntries(new FormData(capa.querySelector('form')));
        capa.remove();
        resolve({ i: Number(b.dataset.i), datos });
      }
    });
    document.body.appendChild(capa);
  });
}

async function heComidoFuera() {
  const h = new Date().getHours();
  const sugerido = h < 11 ? 'desayuno' : h < 17 ? 'comida' : h < 20 ? 'merienda' : 'cena';
  const { i, datos } = await ventana('He comido fuera', `
    <p class="suave">No cuenta macros ni micros, pero lleva la cuenta de las veces que comes fuera.</p>
    <div class="campo"><label>¿Qué comida?</label>
      <select name="momento">${['desayuno', 'comida', 'merienda', 'cena'].map(m =>
        `<option value="${m}" ${m === sugerido ? 'selected' : ''}>${NOMBRE_MOMENTO[m]}</option>`).join('')}</select></div>
    <div class="campo"><label>¿Dónde? <span class="suave">(opcional)</span></label><input name="lugar" placeholder="Restaurante, casa de un amigo…"></div>
    <div class="campo"><label>Notas personales <span class="suave">(opcional)</span></label>
      <textarea name="notas" rows="3" placeholder="Ej.: me he inflado a proteína, el sitio estaba decente…"></textarea></div>`,
    [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Guardar' }]);
  if (i !== 1) return;
  const comida = {
    id: nuevoId(), fecha: fechaISO(), ts: Date.now(), fuera: true, momento: datos.momento,
    lugar: String(datos.lugar || '').trim(), notas: String(datos.notas || '').trim(), items: [],
  };
  await db.guardar('comidas', comida);
  estado.comidas.push(comida);
  toast('Apuntado');
  enrutar();
}

function vecesFueraEsteMes() {
  const mes = fechaISO().slice(0, 7);
  return estado.comidas.filter(c => c.fuera && c.fecha.startsWith(mes)).length;
}

function infoComidaReal() {
  preguntar('ⓘ ¿Qué es "comida real"?',
    `<p>Alimentos frescos o mínimamente procesados: verduras, frutas, legumbres, carne, pescado, huevos,
     frutos secos, aceite de oliva virgen extra, lácteos naturales sin azúcar añadido…</p>
     <p>Quedan fuera los ultraprocesados: bollería, refrescos, snacks, embutidos de baja calidad, productos con azúcares añadidos o harinas refinadas.</p>
     <div class="provisional">Criterios provisionales: se cerrarán con la investigación.</div>`,
    [{ texto: 'Entendido' }]);
}

async function infoHonestidad() {
  const resp = await preguntar('ⓘ Sé honesto contigo mismo',
    `<p>No marques como comida real un alimento ultraprocesado o no tan beneficioso: tú eres el único que sale perjudicado de esta decisión.</p>
     <p>Si dudas, consulta la definición para decidir de manera objetiva.</p>`,
    [{ texto: '¿Definición?', clase: 'secundario' }, { texto: 'Entendido' }]);
  if (resp === 0) infoComidaReal();
}

// =========================================================
// Carga inicial
// =========================================================
async function cargar() {
  pedirAlmacenamientoPersistente();
  estado.alimentos = await db.todos('alimentos');
  // Añade los alimentos del catálogo base que aún no tenga el cliente (sin tocar los que ya editó).
  const existentes = new Set(estado.alimentos.map(a => a.id));
  const nuevos = catalogoBase().filter(a => !existentes.has(a.id));
  if (nuevos.length) {
    await db.guardarVarios('alimentos', nuevos);
    estado.alimentos.push(...nuevos);
  }
  estado.comidas = await db.todos('comidas');
  const perfil = await db.obtener('ajustes', 'perfil');
  estado.perfil = perfil || null;
  const prefs = await db.obtener('ajustes', 'preferencias');
  estado.ocultarConsejos = !!(prefs && prefs.ocultarConsejos);
  estado.ajustesAgua = (await db.obtener('ajustes', 'agua')) || { id: 'agua', objetivoManual: 0, desde: 9, hasta: 21, cada: 2 };
  estado.agua = Object.fromEntries((await db.todos('agua')).map(a => [a.id, a.ml]));

  // El registro se guarda 6 meses: se borra lo más antiguo.
  const limite = fechaISO(new Date(new Date().setMonth(new Date().getMonth() - 6)));
  for (const c of estado.comidas.filter(c => c.fecha < limite)) await db.borrar('comidas', c.id);
  estado.comidas = estado.comidas.filter(c => c.fecha >= limite);
  for (const f of Object.keys(estado.agua).filter(f => f < limite)) { await db.borrar('agua', f); delete estado.agua[f]; }
  estado.limiteRegistro = limite;

  // Planes (meal prep y "comeré fuera"). Los de días ya pasados se descartan.
  estado.planes = await db.todos('planes');
  const hoy = fechaISO();
  for (const p of estado.planes.filter(p => p.fecha < hoy)) await db.borrar('planes', p.id);
  estado.planes = estado.planes.filter(p => p.fecha >= hoy);

  estado.recetas = await db.todos('recetas');
  estado.compra = ((await db.obtener('ajustes', 'compra')) || {}).items || [];
}

// =========================================================
// Planes: meal prep semanal y "comeré fuera"
// =========================================================
const ORDEN_MOMENTO = { desayuno: 0, comida: 1, postre: 2, merienda: 3, cena: 4 };
const ARTICULO = { desayuno: 'el', comida: 'la', cena: 'la', postre: 'el', merienda: 'la' };

function fechaCorta(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}
const planesDe = (fecha) => estado.planes.filter(p => p.fecha === fecha)
  .sort((a, b) => ORDEN_MOMENTO[a.momento] - ORDEN_MOMENTO[b.momento]);
const nombresDe = (items) => (items || []).map(i => alimentoPorId(i.id)?.nombre).filter(Boolean);

async function borrarPlan(id) {
  await db.borrar('planes', id);
  estado.planes = estado.planes.filter(p => p.id !== id);
}

async function planearFuera(fecha) {
  const { i, datos } = await ventana('Comeré fuera', `
    <p class="suave">Apúntalo para tenerlo en cuenta al planear tu semana. Ese día te preguntaré si al final fue así.</p>
    <div class="campo"><label>¿Qué comida?</label>
      <select name="momento">${['desayuno', 'comida', 'merienda', 'cena'].map(m =>
        `<option value="${m}" ${m === 'comida' ? 'selected' : ''}>${NOMBRE_MOMENTO[m]}</option>`).join('')}</select></div>
    <div class="campo"><label>Motivo</label><input name="motivo" placeholder="Ej.: cena de empresa"></div>`,
    [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Guardar' }]);
  if (i !== 1) return;
  const plan = { id: nuevoId(), fecha, momento: datos.momento, fuera: true, motivo: String(datos.motivo || '').trim(), items: [] };
  await db.guardar('planes', plan);
  estado.planes.push(plan);
  toast('Apuntado ✓');
  enrutar();
}

// "Sí, tal cual": lo planeado pasa a ser lo comido hoy.
async function cumplirPlan(id) {
  const p = estado.planes.find(x => x.id === id);
  if (!p) return;
  const comida = p.fuera
    ? { id: nuevoId(), fecha: fechaISO(), ts: Date.now(), fuera: true, momento: p.momento, lugar: '', notas: p.motivo || '', items: [] }
    : { id: nuevoId(), fecha: fechaISO(), ts: Date.now(), grupo: p.grupo, momento: p.momento, items: p.items };
  await db.guardar('comidas', comida);
  estado.comidas.push(comida);
  await borrarPlan(id);
  toast('¡Apuntado!');
  enrutar();
}

// Tarjeta en Inicio: "Hoy planeaste comer esto…"
function tarjetaPlanHoy(p) {
  const momento = NOMBRE_MOMENTO[p.momento].toLowerCase();
  if (p.fuera) {
    return `<div class="tarjeta tarjeta-plan">
      <p style="margin-top:0">Hoy tenías apuntado comer fuera en ${ARTICULO[p.momento]} <b>${momento}</b>${p.motivo ? `: <span class="texto-plan">${esc(p.motivo)}</span>` : ''}. ¿Ha sido así?</p>
      <div class="acciones-fila">
        <button class="btn" data-accion="plan-si" data-id="${p.id}">Sí</button>
        <button class="btn secundario" data-accion="plan-descartar" data-id="${p.id}">Al final no</button>
      </div></div>`;
  }
  const kcal = r(sumar(p.items).kcal);
  return `<div class="tarjeta tarjeta-plan">
    <p style="margin-top:0">Hoy planeaste comer esto para ${ARTICULO[p.momento]} <b>${momento}</b> <span class="suave">(${kcal} kcal)</span>:</p>
    <p class="texto-plan">${nombresDe(p.items).map(esc).join(', ')}</p>
    <p>¿Ha sido así o has cambiado el menú?</p>
    <div class="acciones-fila">
      <button class="btn" data-accion="plan-si" data-id="${p.id}">Sí, tal cual</button>
      <button class="btn secundario" data-accion="ir" data-ruta="#/confirmar/${p.id}">He cambiado algo</button>
      <button class="chip" data-accion="plan-descartar" data-id="${p.id}" aria-label="Descartar plan">✕</button>
    </div></div>`;
}

// Fila de un plan en el detalle de un día
function filaPlan(p) {
  const detalle = p.fuera ? esc(p.motivo || 'Sin motivo') : esc(nombresDe(p.items).join(', '));
  const info = p.fuera ? 'comeré fuera' : `planeado · ${r(sumar(p.items).kcal)} kcal`;
  return `<div class="fila">
      <div class="principal">
        <div class="nombre texto-plan">${NOMBRE_MOMENTO[p.momento]} <span class="suave">· ${info}</span></div>
        <div class="suave">${detalle}</div>
      </div>
      <button class="chip" data-accion="plan-borrar" data-id="${p.id}" aria-label="Borrar plan">✕</button>
    </div>`;
}

// =========================================================
// Agua
// =========================================================
const VASO_ML = 250;
const CONSEJOS_AGUA = [
  'Ten una botella o un vaso de agua siempre a la vista: lo que ves, lo bebes.',
  'Empieza el día con un vaso de agua al levantarte.',
  'Acompaña cada comida con un vaso de agua.',
  'Si entrenas o hace calor, necesitas beber más de lo habitual.',
  'Una orina de color amarillo claro suele indicar que vas bien hidratado.',
  'No esperes a tener sed: con la edad la sensación de sed avisa más tarde.',
  'Las frutas y verduras también aportan agua (sandía, naranja, pepino, tomate…).',
];

function objetivoAgua() {
  if (estado.ajustesAgua.objetivoManual > 0) return estado.ajustesAgua.objetivoManual;
  return aguaRecomendada(estado.perfil); // ver formulas.js
}
const aguaDe = (fecha) => estado.agua[fecha] || 0;

async function sumarAgua(ml) {
  const hoy = fechaISO();
  const nuevo = Math.max(0, aguaDe(hoy) + ml);
  estado.agua[hoy] = nuevo;
  await db.guardar('agua', { id: hoy, ml: nuevo });
  enrutar();
}

function consejoDelDia() {
  const d = new Date();
  const diaDelAno = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  return CONSEJOS_AGUA[diaDelAno % CONSEJOS_AGUA.length];
}

async function mostrarConsejosAgua() {
  const resp = await preguntar('💧 Consejos para beber agua',
    `<ul style="padding-left:20px;line-height:1.5">${CONSEJOS_AGUA.map(c => `<li>${c}</li>`).join('')}</ul>
     <p class="suave">Objetivo diario: ${objetivoAgua()} ml${estado.ajustesAgua.objetivoManual > 0 ? ' (puesto por ti)' : ' (cálculo provisional: 35 ml por kg de peso, +500 ml si tomas creatina; lo ves en Perfil y fórmulas)'}.</p>`,
    [{ texto: 'Poner recordatorios', clase: 'secundario' }, { texto: 'Entendido' }]);
  if (resp === 0) location.hash = '#/ajustes';
}

// Crea un archivo de calendario (.ics) con avisos diarios. El calendario del móvil avisa aunque la app esté cerrada.
function descargarRecordatoriosAgua() {
  const { desde, hasta, cada } = estado.ajustesAgua;
  const manana = new Date(); manana.setDate(manana.getDate() + 1);
  const dia = fechaISO(manana).replace(/-/g, '');
  const sello = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Macrito//ES', 'CALSCALE:GREGORIAN'];
  for (let min = desde * 60; min <= hasta * 60; min += cada * 60) {
    const hh = String(Math.floor(min / 60)).padStart(2, '0');
    const mm = String(min % 60).padStart(2, '0');
    lineas.push('BEGIN:VEVENT', `UID:agua-${hh}${mm}-${sello}@macrito`, `DTSTAMP:${sello}`,
      `DTSTART:${dia}T${hh}${mm}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY', 'SUMMARY:💧 Bebe agua',
      'DESCRIPTION:Recordatorio de Macrito: bebe un vaso de agua.',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Bebe un vaso de agua', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  lineas.push('END:VCALENDAR');
  const blob = new Blob([lineas.join('\r\n')], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'recordatorios-agua.ics';
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// =========================================================
// Marco: cabecera + contenido + barra inferior
// =========================================================
function pintar({ titulo, volver, contenido, pestana, sinBarra, extra = '' }) {
  document.body.dataset.pestana = pestana || '';
  const scroll = window.scrollY;
  const mismaVista = document.body.dataset.vista === titulo;
  document.body.dataset.vista = titulo;
  $('#app').innerHTML = `
    <header class="cabecera">
      ${volver ? `<button class="volver" data-accion="volver" aria-label="Volver">‹</button>` : ''}
      <h1>${titulo}</h1>
    </header>
    <main>${contenido}</main>
    ${sinBarra ? '' : barraNavegacion(pestana)}
    ${extra}`;
  window.scrollTo(0, mismaVista ? scroll : 0);
}

function barraNavegacion(activa) {
  const items = [['inicio', 'Inicio'], ['cocina', 'Cocina'], ['recetas', 'Recetas'], ['registro', 'Registro'], ['mas', 'Más']];
  return `<nav class="barra-nav"><span class="burbuja-nav" aria-hidden="true"></span>${items.map(([id, nombre]) =>
    `<a href="#/${id}" draggable="false" class="${activa === id ? 'activa' : ''}">${ICONOS[id]}<span>${nombre}</span></a>`).join('')}</nav>`;
}

function barraProgreso(nombre, llevas, objetivo, color, unidadTxt = 'g') {
  const pct = objetivo ? Math.min(100, (llevas / objetivo) * 100) : 0;
  const falta = objetivo - llevas;
  const txtFalta = !objetivo ? '' : falta > 0 ? `te faltan <b>${r(falta)}</b> ${unidadTxt}` : `<b>+${r(-falta)}</b> ${unidadTxt} de más`;
  return `<div class="progreso">
    <div class="etiqueta"><span><b>${nombre}</b> ${r(llevas)}${objetivo ? ' / ' + r(objetivo) : ''} ${unidadTxt}</span><span class="suave">${txtFalta}</span></div>
    <div class="barra"><div class="relleno" style="width:${pct}%;background:${color}"></div></div></div>`;
}

// Una comida en una lista (Inicio y detalle de un día). "delDia" = todas las comidas de ese día.
function filaComida(c, delDia) {
  const foto = c.foto ? `<img class="foto-comida" src="${c.foto}" alt="Foto de la comida">` : '';
  const botonFoto = `<label class="chip btn-archivo">${ICONOS.camara} ${c.foto ? 'Cambiar foto' : 'Foto'}
      <input type="file" accept="image/*" data-accion="foto-comida" data-id="${c.id}" aria-label="Foto de la comida"></label>`;
  let titulo, detalle = '', botonPostre = '';
  if (c.fuera) {
    titulo = `${NOMBRE_MOMENTO[c.momento]} <span class="suave">· fuera de casa${c.lugar ? ' (' + esc(c.lugar) + ')' : ''}</span>`;
    detalle = c.notas ? esc(c.notas) : '';
  } else {
    const n = sumar(c.items || []);
    titulo = `${NOMBRE_MOMENTO[c.momento] || c.momento} <span class="suave">· ${r(n.kcal)} kcal · P ${r(n.proteina)} · C ${r(n.carbos)} · G ${r(n.grasas)}</span>`;
    detalle = esc((c.items || []).map(i => alimentoPorId(i.id)?.nombre).filter(Boolean).join(', '));
    const tienePostre = delDia.some(o => o.momento === 'postre' && o.ts > c.ts);
    if ((c.momento === 'comida' || c.momento === 'cena') && !tienePostre && c.fecha === fechaISO()) {
      botonPostre = `<a class="chip" href="#/armar/dulce/postre" style="text-decoration:none">+ Añadir postre</a>`;
    }
  }
  return `<div class="fila" style="align-items:flex-start">
      ${foto}
      <div class="principal">
        <div class="nombre">${titulo}</div>
        ${detalle ? `<div class="suave">${detalle}</div>` : ''}
        <div class="acciones-fila">${botonPostre}${botonFoto}</div>
      </div>
      <button class="chip" data-accion="borrar-comida" data-id="${c.id}" aria-label="Borrar">✕</button>
    </div>`;
}

// =========================================================
// INICIO
// =========================================================
function vistaInicio() {
  const objetivos = calcularObjetivos(estado.perfil);
  const hoy = comidasDeHoy();
  const total = sumar(hoy.flatMap(c => c.items || []));
  const fecha = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

  let resumen;
  if (!objetivos) {
    resumen = `<div class="tarjeta"><p><b>Completa tu perfil</b> para calcular cuánto necesitas comer al día.</p>
      <a class="btn bloque" href="#/perfil" style="text-align:center;text-decoration:none">Ir a mi perfil</a></div>`;
  } else {
    resumen = `<div class="tarjeta">
      ${barraProgreso('Calorías', total.kcal, objetivos.kcal, 'var(--color-kcal)', 'kcal')}
      ${barraProgreso('Proteína', total.proteina, objetivos.proteina, 'var(--color-proteina)')}
      ${barraProgreso('Carbos', total.carbos, objetivos.carbos, 'var(--color-carbos)')}
      ${barraProgreso('Grasas', total.grasas, objetivos.grasas, 'var(--color-grasas)')}
      ${PROVISIONAL ? '<div class="provisional">Objetivos calculados con fórmulas provisionales.</div>' : ''}
    </div>`;
  }

  const momentoSal = NOMBRE_MOMENTO[momentoSugerido('salado')];
  const momentoDul = NOMBRE_MOMENTO[momentoSugerido('dulce')];

  const listaHoy = hoy.length ? hoy.map(c => filaComida(c, hoy)).join('') : '<div class="vacio">Aún no has registrado nada hoy.</div>';
  const mlHoy = aguaDe(fechaISO());
  const tarjetaAgua = `<div class="tarjeta">
      ${barraProgreso('💧 Agua', mlHoy, objetivoAgua(), 'var(--color-agua)', 'ml')}
      <div class="fila-agua">
        <button class="btn secundario" data-accion="agua" data-valor="-${VASO_ML}" aria-label="Quitar un vaso" ${mlHoy ? '' : 'disabled'}>−</button>
        <button class="btn" data-accion="agua" data-valor="${VASO_ML}" style="flex:1">+ 1 vaso (${VASO_ML} ml)</button>
        <button class="boton-info" data-accion="consejos-agua" aria-label="Consejos para beber agua">i</button>
      </div>
      <div class="suave" style="margin-top:8px">Consejo: ${consejoDelDia()}</div>
    </div>`;

  pintar({
    titulo: 'Hoy', pestana: 'inicio',
    contenido: `
      <div class="suave" style="margin:2px 2px 0">${fecha.charAt(0).toUpperCase() + fecha.slice(1)}</div>
      ${planesDe(fechaISO()).length ? `<div class="seccion-titulo texto-plan">Planeado para hoy</div>${planesDe(fechaISO()).map(tarjetaPlanHoy).join('')}` : ''}
      <div class="seccion-titulo">Tu día</div>
      ${resumen}
      ${tarjetaAgua}
      <div class="seccion-titulo">Añadir</div>
      <div class="botones-grandes">
        <button class="boton-grande salado" data-accion="ir" data-ruta="#/armar/salado">Salado<span>${momentoSal}</span></button>
        <button class="boton-grande dulce" data-accion="ir" data-ruta="#/armar/dulce">Dulce<span>${momentoDul}</span></button>
      </div>
      <button class="boton-fuera" data-accion="fuera">${ICONOS.fuera} He comido fuera</button>
      <div class="suave" style="text-align:center;margin-top:6px">Este mes has comido fuera ${vecesFueraEsteMes()} ${vecesFueraEsteMes() === 1 ? 'vez' : 'veces'}${hoy.some(c => c.fuera) ? ' · lo de hoy fuera no cuenta en las barras' : ''}</div>
      <div class="seccion-titulo">Comidas de hoy <small>${hoy.length} ${hoy.length === 1 ? 'registrada' : 'registradas'}</small></div>
      <div class="tarjeta">${listaHoy}</div>`,
  });
}

// =========================================================
// ARMAR PLATO
// =========================================================
// extra.planFecha: se está planeando una comida para ese día (meal prep).
// extra.desdePlan: se está confirmando lo planeado para hoy (sus alimentos salen marcados en morado).
function iniciarPlato(grupo, momento, extra = {}) {
  plato = {
    grupo,
    momento: momento || momentoSugerido(grupo),
    items: new Map(),        // id -> cantidad (en la unidad del alimento)
    vista: 'todo',           // solo en desayuno: 'todo' | 'salado' | 'dulce'
    orden: 'macro',          // 'macro' | 'frecuencia' | 'alfabetico'
    soloReal: false,
    abiertos: new Set(['carbos', 'proteina', 'grasas', 'carbos-cocina', 'proteina-cocina', 'grasas-cocina']),
    planFecha: extra.planFecha || null,
    desdePlan: extra.desdePlan || null,
    desdeReceta: extra.desdeReceta || null,       // "Usar receta"
    recetaBorrador: extra.recetaBorrador || null, // eligiendo los ingredientes de una receta
    fijos: new Set(),        // alimentos que venían del plan o de la receta (salen en morado)
  };
  const precarga = extra.desdePlan || extra.desdeReceta || extra.recetaBorrador;
  if (precarga) {
    for (const it of precarga.items || []) {
      if (!alimentoPorId(it.id)) continue;
      plato.items.set(it.id, it.cant);
      if (!extra.recetaBorrador) plato.fijos.add(it.id);
    }
    if (plato.items.size) for (const [c] of COLUMNAS) plato.abiertos.add(c + '-sugerencias');
  }
}

function prepararPlato(grupo, momento, extra = {}) {
  const clave = [grupo, extra.planFecha || '', extra.desdePlan ? extra.desdePlan.id : '',
    extra.desdeReceta ? 'r' + extra.desdeReceta.id : '', extra.recetaBorrador ? 'b' + extra.recetaBorrador.id : ''].join('|');
  if (!plato || plato.clave !== clave) {
    iniciarPlato(grupo, momento, extra);
    plato.clave = clave;
  }
}

function alimentosVisibles() {
  let grupos;
  if (plato.momento === 'desayuno' || plato.recetaBorrador) {
    grupos = plato.vista === 'todo' ? ['salado', 'dulce', 'ambos'] : [plato.vista, 'ambos'];
  } else {
    grupos = [plato.grupo, 'ambos'];
  }
  return estado.alimentos.filter(a => grupos.includes(a.grupo) && (!plato.soloReal || a.real));
}

function ordenar(lista, columna) {
  const copia = [...lista];
  if (plato.orden === 'alfabetico') copia.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  else if (plato.orden === 'frecuencia') copia.sort((a, b) => usosEstaSemana(b.id) - usosEstaSemana(a.id) || a.nombre.localeCompare(b.nombre, 'es'));
  else copia.sort((a, b) => (b.valores[columna] || 0) - (a.valores[columna] || 0));
  return copia;
}

function opcionAlimento(a, columna) {
  const sel = plato.items.has(a.id);
  const usos = usosEstaSemana(a.id);
  const cant = plato.items.get(a.id);
  const u = unidad(a);
  let bloqueCantidad = '';
  if (sel) {
    const opciones = [0.5, 1, 2].map(m => {
      const v = r1(a.racion * m);
      return `<button data-accion="cantidad" data-id="${a.id}" data-valor="${v}" class="${cant === v ? 'activa' : ''}">${m === 0.5 ? '½' : m}</button>`;
    }).join('');
    const equivale = a.gramosPieza > 0
      ? `${r1(a.racion)} ${a.racion === 1 ? 'unidad' : 'unidades'} (${r(a.racion * a.gramosPieza)} g)`
      : `${r1(a.racion)} g`;
    bloqueCantidad = `<div class="cantidad">
      <div class="suave" style="width:100%">1 ración = ${equivale}</div>
      ${opciones}
      <span style="white-space:nowrap"><input type="number" inputmode="decimal" min="0" step="any" value="${cant}" data-accion="cantidad-manual" data-id="${a.id}" aria-label="Cantidad"> <span class="suave">${u}</span></span>
      ${usos >= 3 ? `<div class="suave" style="width:100%">Llevas ${usos} esta semana: no está mal variar, así no lo aborreces y tienes más diversidad de micronutrientes.</div>` : ''}
    </div>`;
  }
  const opcion = `<div class="alimento-opcion ${sel ? 'seleccionado' : ''} ${plato.fijos.has(a.id) ? 'fijo' : ''}" data-accion="elegir" data-id="${a.id}">
      <div class="check">${sel ? '✓' : ''}</div>
      ${a.real ? hojaReal : ''}
      ${figura(a)}
      <div class="principal">
        <div class="nombre">${esc(a.nombre)}</div>
        <div class="dato">${coma(a.valores[columna])} g<span class="suave">/100 g</span></div>
        ${usos ? `<span class="etiqueta-mini usos">${usos}× semana</span>` : ''}
      </div>
      ${!a.enCocina ? `<button class="chip boton-casa" data-accion="a-cocina" data-id="${a.id}" title="Añadir a mi cocina">+ Tengo en casa</button>` : ''}
    </div>`;
  // Casilla de la cuadrícula: al elegirla ocupa todo el ancho y muestra las raciones.
  // En "En tu cocina" se puede deslizar a la izquierda para quitarlo (aparece la papelera).
  return `<div class="opcion ${sel ? 'elegida' : ''}">${a.enCocina ? envolverDeslizable(a.id, opcion) : opcion}${bloqueCantidad}</div>`;
}

function envolverDeslizable(id, html) {
  return `<div class="deslizable">
    <button class="papelera" data-accion="quitar-cocina" data-id="${id}" aria-label="Quitar de mi cocina">${ICONOS.papelera}</button>
    <div class="contenido-deslizable">${html}</div></div>`;
}

function vistaArmar() {
  const grupo = plato.grupo;
  const visibles = alimentosVisibles();

  const columnas = COLUMNAS.map(([col, nombre]) => {
    const deColumna = visibles.filter(a => a.columnas.includes(col));
    const enCocina = ordenar(deColumna.filter(a => a.enCocina), col);
    const sugerencias = ordenar(deColumna.filter(a => !a.enCocina), col);
    const elegidos = deColumna.filter(a => plato.items.has(a.id)).length;
    return `<details class="columna ${col}" data-col="${col}" ${plato.abiertos.has(col) ? 'open' : ''}>
      <summary><span>${nombre}</span><span style="font-size:14px;font-weight:600">${elegidos ? elegidos + ' elegido' + (elegidos > 1 ? 's' : '') : ''}</span></summary>
      <div class="dentro">
        <details class="subdesplegable" data-col="${col}-cocina" ${plato.abiertos.has(col + '-cocina') ? 'open' : ''}>
          <summary>En tu cocina (${enCocina.length})</summary>
          ${enCocina.length ? `<div class="cuadricula-alimentos">${enCocina.map(a => opcionAlimento(a, col)).join('')}</div>` + '<div class="suave" style="margin:6px 0 8px">Desliza un alimento hacia la izquierda para quitarlo de tu cocina.</div>' : '<div class="suave" style="padding:4px 0 10px">Aún no tienes alimentos aquí. Mira las sugerencias y pulsa "+ Tengo en casa".</div>'}
        </details>
        <details class="subdesplegable" data-col="${col}-sugerencias" ${plato.abiertos.has(col + '-sugerencias') ? 'open' : ''}>
          <summary>Sugerencias (${sugerencias.length})</summary>
          <div class="cuadricula-alimentos">${sugerencias.map(a => opcionAlimento(a, col)).join('')}</div>
        </details>
      </div>
    </details>`;
  }).join('');

  const items = [...plato.items].map(([id, cant]) => ({ id, cant }));
  const t = sumar(items);
  const objetivos = calcularObjetivos(estado.perfil);
  let lineaFalta = '';
  if (objetivos) {
    const yaDelDia = plato.planFecha
      ? sumar(estado.planes.filter(p => p.fecha === plato.planFecha).flatMap(p => p.items || []))
      : sumar(comidasDeHoy().flatMap(c => c.items || []));
    const falta = objetivos.kcal - yaDelDia.kcal - t.kcal;
    const cuando = plato.planFecha ? 'ese día' : 'hoy';
    lineaFalta = `<br><span class="suave" style="color:inherit;opacity:.8">Tras esto ${falta >= 0 ? 'te faltarán ' + r(falta) : 'te pasarás ' + r(-falta)} kcal ${cuando}</span>`;
  }
  let titulo = grupo === 'salado' ? 'Plato salado' : 'Dulce';
  let avisoModo = '';
  if (plato.planFecha) {
    titulo = 'Planear · ' + fechaCorta(plato.planFecha);
    avisoModo = `<div class="consejo consejo-plan">Estás <b>planeando</b> lo que comerás el ${fechaCorta(plato.planFecha)}. Ese día te preguntaré si lo cumpliste.</div>`;
  } else if (plato.desdePlan) {
    titulo = 'Lo que planeaste';
    avisoModo = `<div class="consejo consejo-plan">Los alimentos <span class="texto-plan">subrayados en morado</span> son los que planeaste. Quita los que no hayas comido y marca lo que sí comiste.</div>`;
  } else if (plato.desdeReceta) {
    titulo = esc(plato.desdeReceta.nombre);
    avisoModo = `<div class="consejo consejo-plan">Los ingredientes <span class="texto-plan">subrayados en morado</span> son los de la receta. Déjalo así, ajusta las cantidades o añade más.</div>`;
  } else if (plato.recetaBorrador) {
    titulo = 'Ingredientes';
    avisoModo = `<div class="consejo">Marca los ingredientes de tu receta y la cantidad <b>para 1 plato</b> (tu ración). Puedes mezclar salado y dulce.</div>`;
    lineaFalta = '';
  }

  const momentos = plato.recetaBorrador ? '' : MOMENTOS[grupo].map(([id, nombre]) =>
    `<button class="chip ${plato.momento === id ? 'activa' : ''}" data-accion="momento" data-valor="${id}">${nombre}</button>`).join('');
  const filtroDesayuno = (plato.momento === 'desayuno' || plato.recetaBorrador) ? `<div class="chips">
      ${[['todo', 'Todo'], ['salado', 'Solo salado'], ['dulce', 'Solo dulce']].map(([v, n]) =>
        `<button class="chip ${plato.vista === v ? 'activa' : ''}" data-accion="vista" data-valor="${v}">${n}</button>`).join('')}
    </div>` : '';
  const ordenes = [['macro', 'Más macro'], ['frecuencia', 'Más usados'], ['alfabetico', 'A-Z']].map(([v, n]) =>
    `<button class="chip ${plato.orden === v ? 'activa' : ''}" data-accion="orden" data-valor="${v}">${n}</button>`).join('');

  pintar({
    titulo,
    volver: true, sinBarra: true,
    contenido: `
      ${avisoModo}
      <div class="chips">${momentos}</div>
      ${filtroDesayuno}
      <div class="tarjeta" style="padding:10px 14px">
        <div class="suave" style="margin-bottom:4px">Ordenar</div>
        <div class="chips" style="margin:0 0 8px">${ordenes}</div>
        <div style="display:flex;align-items:center;gap:8px">
          <label class="interruptor"><input type="checkbox" data-accion="solo-real" ${plato.soloReal ? 'checked' : ''}> Solo comida real ${hojaReal}</label>
          <button class="boton-info" data-accion="info-real" aria-label="Qué es comida real">i</button>
        </div>
      </div>
      ${estado.ocultarConsejos ? '' : `<div class="consejo">
        Para que una comida sea óptima y balanceada, debe tener unos buenos macronutrientes según tu caso concreto
        (si no sabes qué cantidades aproximadas necesitas, consulta <a href="#/perfil">Perfil y fórmulas</a>).
        Ahora, comencemos con los macros: elige 1 o 2 alimentos de cada columna (o los que quieras).
        Si no lo has pesado, pon una cantidad aproximada.</div>`}
      ${columnas}
      ${estado.ocultarConsejos ? '' : `<div class="consejo">
        Recuerda que la calidad nutricional es importante: no es lo mismo rascar proteína de un batido de supermercado
        que comerte un buen filete de buena procedencia, con los ingredientes justos y necesarios.
        Las vitaminas y los minerales se conocen como <b>micronutrientes</b> o <b>micros</b>, y son muy importantes para la salud.
        ¡No te olvides de ellos! :)</div>`}
      <button class="chip" data-accion="consejos" style="margin-bottom:90px">${estado.ocultarConsejos ? 'Mostrar consejos' : 'Ya me los sé: ocultar consejos'}</button>`,
    extra: `<div class="resumen-plato">
      <div class="cifras"><b>${r(t.kcal)} kcal</b> · P ${r(t.proteina)} · C ${r(t.carbos)} · G ${r(t.grasas)} g${lineaFalta}</div>
      <button class="btn" data-accion="guardar-plato" ${plato.items.size ? '' : 'disabled'}>${plato.planFecha ? 'Planear' : plato.recetaBorrador ? 'Listo' : 'Guardar'}</button>
    </div>`,
  });
}

async function guardarPlato() {
  const items = [...plato.items].filter(([, c]) => c > 0).map(([id, cant]) => ({ id, cant }));
  if (!items.length) return;

  // Ingredientes de una receta: vuelven al formulario de la receta.
  if (plato.recetaBorrador) {
    plato.recetaBorrador.items = items;
    plato = null;
    history.back();
    return;
  }

  // Meal prep: se guarda como plan para ese día, no como comida hecha.
  if (plato.planFecha) {
    const plan = { id: nuevoId(), fecha: plato.planFecha, grupo: plato.grupo, momento: plato.momento, items };
    await db.guardar('planes', plan);
    estado.planes.push(plan);
    plato = null;
    toast('Planeado ✓');
    location.hash = '#/dia/' + plan.fecha;
    return;
  }

  const comida = { id: nuevoId(), fecha: fechaISO(), ts: Date.now(), grupo: plato.grupo, momento: plato.momento, items };
  await db.guardar('comidas', comida);
  estado.comidas.push(comida);
  if (plato.desdePlan) await borrarPlan(plato.desdePlan.id);

  // Aprender las raciones habituales
  const propuestas = [];
  for (const { id, cant } of items) {
    const a = alimentoPorId(id);
    a.ultimasCantidades = [...(a.ultimasCantidades || []), cant].slice(-3);
    await db.guardar('alimentos', a);
    const u = a.ultimasCantidades;
    if (u.length === 3) {
      const media = u.reduce((s, x) => s + x, 0) / 3;
      const parecidas = u.every(x => Math.abs(x - media) <= media * 0.1);
      if (parecidas && Math.abs(media - a.racion) > a.racion * 0.15) propuestas.push([a, r1(media)]);
    }
  }
  for (const [a, media] of propuestas) {
    const resp = await preguntar('Tu ración habitual',
      `<p>Tus raciones de <b>${esc(a.nombre)}</b> suelen llevar <b>${media} ${unidad(a)}</b>.</p><p>A ojo, ¿estás de acuerdo? Lo usaré como tu ración de 1.</p>`,
      [{ texto: 'No, dejarlo', clase: 'secundario' }, { texto: 'Sí, de acuerdo' }]);
    if (resp === 1) { a.racion = media; a.ultimasCantidades = []; await db.guardar('alimentos', a); }
  }

  const momento = plato.momento;
  plato = null;
  if (momento === 'comida' || momento === 'cena') {
    const resp = await preguntar('¡Guardado!', '<p>¿Quieres añadir el postre ahora?</p>',
      [{ texto: 'Ahora no', clase: 'secundario' }, { texto: 'Añadir postre' }]);
    location.hash = resp === 1 ? '#/armar/dulce/postre' : '#/inicio';
  } else {
    toast('¡Guardado!');
    location.hash = '#/inicio';
  }
}

// =========================================================
// COCINA
// =========================================================
function vistaCocina() {
  const enCocina = estado.cocinaPestana === 'cocina';
  const q = estado.cocinaBusqueda.trim().toLowerCase();
  const lista = estado.alimentos
    .filter(a => a.enCocina === enCocina)
    .filter(a => !q || a.nombre.toLowerCase().includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  const filas = lista.map(a => {
    const fila = `
    <div class="fila" data-accion="ir" data-ruta="#/alimento/${a.id}">
      ${figura(a)}
      <div class="principal">
        <div class="nombre">${esc(a.nombre)}${a.real ? ' ' + hojaReal : ''}</div>
        <div>${a.columnas.map(c => `<span class="etiqueta-mini ${c}">${c === 'carbos' ? 'C' : c === 'proteina' ? 'P' : 'G'}</span>`).join('')}
          <span class="suave">${r(a.valores.kcal)} kcal/100g · ${a.grupo}</span></div>
      </div>
      ${enCocina ? '<span class="suave">›</span>' : `<button class="chip" data-accion="a-cocina" data-id="${a.id}">+ Tengo en casa</button>`}
    </div>`;
    return enCocina ? envolverDeslizable(a.id, fila) : fila;
  }).join('');

  pintar({
    titulo: 'Mi cocina', pestana: 'cocina',
    contenido: `
      <div class="pestanas">
        <button class="${enCocina ? 'activa' : ''}" data-accion="pestana-cocina" data-valor="cocina">En tu cocina (${estado.alimentos.filter(a => a.enCocina).length})</button>
        <button class="${!enCocina ? 'activa' : ''}" data-accion="pestana-cocina" data-valor="sugerencias">Sugerencias (${estado.alimentos.filter(a => !a.enCocina).length})</button>
      </div>
      <input class="buscador" type="search" placeholder="Buscar alimento…" value="${esc(estado.cocinaBusqueda)}" data-accion="buscar-cocina">
      <button class="btn bloque" data-accion="ir" data-ruta="#/alimento/nuevo" style="margin-bottom:12px">+ Nuevo alimento</button>
      ${enCocina && lista.length ? '<p class="suave">Desliza un alimento hacia la izquierda para quitarlo de tu cocina.</p>' : ''}
      <div class="tarjeta">${filas || `<div class="vacio">${enCocina ? 'Tu cocina está vacía. Ve a "Sugerencias" y pulsa "+ Tengo en casa" en lo que sueles tener en casa.' : 'No hay resultados.'}</div>`}</div>`,
  });
}

function vistaAlimento(id) {
  const nuevo = id === 'nuevo';
  const a = nuevo ? {
    id: 'propio-' + nuevoId(), nombre: estado.nombreNuevo, grupo: 'salado', columnas: [], real: true, gramosPieza: 0, racion: 100,
    valores: Object.fromEntries(NUTRIENTES.map(([k]) => [k, 0])), supermercados: [], enCocina: true, deCatalogo: false, ultimasCantidades: [],
  } : alimentoPorId(id);
  if (!a) { location.hash = '#/cocina'; return; }
  estado.nombreNuevo = '';

  const campoNum = (clave, nombre, u) => `<div class="campo"><label>${nombre} (${u})</label>
    <input type="number" inputmode="decimal" step="any" min="0" name="v-${clave}" value="${a.valores[clave] ?? 0}"></div>`;
  const macros = NUTRIENTES.slice(0, 6);
  const micros = NUTRIENTES.slice(6);
  const supers = [0, 1, 2, 3].map(i => `<input name="super-${i}" list="lista-supers" autocomplete="off" placeholder="Supermercado ${i + 1}" value="${esc(a.supermercados[i] || '')}" style="margin-bottom:6px">`).join('');

  pintar({
    titulo: nuevo ? 'Nuevo alimento' : 'Editar alimento', volver: true, pestana: 'cocina',
    contenido: `
      <form id="form-alimento" class="tarjeta" data-id="${a.id}" data-nuevo="${nuevo ? 1 : 0}">
        <div class="campo"><label>Nombre</label><input name="nombre" required value="${esc(a.nombre)}"></div>
        <div class="campo"><label>Foto <span class="suave">(recomendable que se vea la marca)</span></label>
          <div class="foto-alimento">
            <div id="vista-foto">${a.foto ? `<img src="${a.foto}" alt="Foto del alimento">` : `<div class="hueco">${ICONOS.camara}</div>`}</div>
            <div>
              <span class="btn secundario btn-archivo">${a.foto ? 'Cambiar foto' : 'Añadir foto'}
                <input type="file" accept="image/*" data-accion="foto" aria-label="Elegir foto"></span>
              ${a.foto ? '<div><button type="button" class="chip" data-accion="quitar-foto" style="margin-top:8px">Quitar foto</button></div>' : ''}
            </div>
          </div>
          <input type="hidden" name="foto" value="${a.foto || ''}"></div>
        <div class="campo"><label>¿Dónde aparece?</label>
          <select name="grupo">
            ${[['salado', 'Salado'], ['dulce', 'Dulce'], ['ambos', 'Salado y dulce']].map(([v, n]) => `<option value="${v}" ${a.grupo === v ? 'selected' : ''}>${n}</option>`).join('')}
          </select></div>
        <div class="campo"><label>¿Para qué macro lo usas? (puedes marcar varios)</label>
          <div class="casillas-check">${COLUMNAS.map(([c, n]) => `<label><input type="checkbox" name="col-${c}" ${a.columnas.includes(c) ? 'checked' : ''}> ${n}</label>`).join('')}</div></div>
        <div class="dos-campos">
          <div class="campo"><label>Se mide en</label>
            <select name="medida"><option value="g" ${a.gramosPieza > 0 ? '' : 'selected'}>Gramos</option><option value="pieza" ${a.gramosPieza > 0 ? 'selected' : ''}>Piezas</option></select></div>
          <div class="campo"><label>Gramos por pieza</label><input type="number" inputmode="decimal" step="any" min="0" name="gramosPieza" value="${a.gramosPieza || ''}" placeholder="solo si es por pieza"></div>
        </div>
        <div class="campo"><label>Tu ración habitual (en gramos o piezas)</label><input type="number" inputmode="decimal" step="any" min="0" name="racion" value="${a.racion}"></div>
        <div class="seccion-titulo" style="margin-top:6px">Valores por 100 g</div>
        <div class="dos-campos">${macros.map(([k, n, u]) => campoNum(k, n, u)).join('')}</div>
        <details class="desplegable-claro"><summary>Micronutrientes (${micros.length})</summary>
          <div class="dentro">
            <p class="suave" style="margin-top:0">Algunos alimentos muy densos en algún micronutriente suelen indicar cuánto llevan en la parte trasera del envase: aprovéchalo. Si no lo pone, trata de aproximarlo buscando en una fuente fiable. Esto solo tendrás que hacerlo una vez, al crear el alimento. Tranqui ;)</p>
            <div class="dos-campos">${micros.map(([k, n, u]) => campoNum(k, n, u)).join('')}</div>
          </div></details>
        <div class="campo" style="margin-top:10px;display:flex;align-items:center;gap:8px">
          <label class="interruptor"><input type="checkbox" name="real" ${a.real ? 'checked' : ''}> Es comida real</label>
          <button type="button" class="boton-info" data-accion="info-real-form" aria-label="Información sobre comida real">i</button></div>
        <div class="campo"><label class="interruptor"><input type="checkbox" name="enCocina" ${a.enCocina ? 'checked' : ''}> Tengo en casa (está en mi cocina)</label></div>
        <div class="campo"><label>Dónde lo compras (hasta 4)</label>${supers}
          <datalist id="lista-supers">${supermercadosConocidos().map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
        ${a.deCatalogo ? '<p class="suave">Valores aproximados del catálogo base (USDA). Puedes ajustarlos a tu producto.</p>' : ''}
        <button class="btn bloque" type="submit">Guardar</button>
        ${!nuevo && !a.deCatalogo ? '<button class="btn bloque peligro" type="button" data-accion="borrar-alimento" style="margin-top:10px">Borrar alimento</button>' : ''}
      </form>`,
  });
}

async function guardarAlimento(form) {
  const f = new FormData(form);
  const nuevo = form.dataset.nuevo === '1';
  const a = nuevo ? { id: form.dataset.id, deCatalogo: false, ultimasCantidades: [] } : alimentoPorId(form.dataset.id);
  const num = (n) => Math.max(0, parseFloat(String(f.get(n) || '0').replace(',', '.')) || 0);
  a.nombre = String(f.get('nombre')).trim();
  a.grupo = f.get('grupo');
  a.columnas = COLUMNAS.map(([c]) => c).filter(c => f.get('col-' + c));
  a.gramosPieza = f.get('medida') === 'pieza' ? num('gramosPieza') : 0;
  a.racion = num('racion') || (a.gramosPieza ? 1 : 100);
  a.valores = Object.fromEntries(NUTRIENTES.map(([k]) => [k, num('v-' + k)]));
  a.real = !!f.get('real');
  a.enCocina = !!f.get('enCocina');
  a.foto = String(f.get('foto') || '') || null;
  a.supermercados = [0, 1, 2, 3].map(i => String(f.get('super-' + i) || '').trim()).filter(Boolean);

  if (!a.nombre) { toast('Ponle un nombre'); return; }
  if (!a.columnas.length) { toast('Marca al menos un macro'); return; }
  if (f.get('medida') === 'pieza' && !a.gramosPieza) { toast('Indica cuántos gramos pesa una pieza'); return; }

  await db.guardar('alimentos', a);
  if (nuevo) estado.alimentos.push(a);
  toast('Alimento guardado');
  history.back();
}

// =========================================================
// RECETAS (Fase 2): Mis recetas y Creator's choice
// =========================================================
const esDelCreador = (id) => String(id).startsWith('creador-');
const recetaPorId = (id) => estado.recetas.find(x => x.id === id) || RECETAS_CREADOR.find(x => x.id === id);
const cantidadTexto = (a, cant) => a.gramosPieza > 0 ? `${r1(cant)} ud` : `${r1(cant)} g`;
const macrosLinea = (n) => `${r(n.kcal)} kcal · P ${r(n.proteina)} · C ${r(n.carbos)} · G ${r(n.grasas)}`;

function filaReceta(rec) {
  const ingredientes = nombresDe(rec.items);
  return `<div class="fila" data-accion="ir" data-ruta="#/receta/${rec.id}">
      ${rec.foto ? `<img class="miniatura" src="${rec.foto}" alt="">` : ''}
      <div class="principal">
        <div class="nombre">${esc(rec.nombre)}</div>
        <div class="suave">${macrosLinea(sumar(rec.items))} · ${rec.grupo === 'dulce' ? 'dulce' : 'salado'}</div>
        <div class="suave recorte">${esc(ingredientes.join(', '))}</div>
      </div>
      <span class="suave">›</span>
    </div>`;
}

function vistaRecetas() {
  const mias = estado.recetasPestana === 'mias';
  const lista = mias
    ? [...estado.recetas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    : RECETAS_CREADOR;
  const vacio = mias
    ? 'Aún no tienes recetas. Crea la primera con "+ Nueva receta" o copia alguna de Creator\'s choice.'
    : 'El creador todavía no ha publicado recetas.';
  pintar({
    titulo: 'Recetas', pestana: 'recetas',
    contenido: `
      <div class="pestanas">
        <button class="${mias ? 'activa' : ''}" data-accion="pestana-recetas" data-valor="mias">Mis recetas (${estado.recetas.length})</button>
        <button class="${!mias ? 'activa' : ''}" data-accion="pestana-recetas" data-valor="creador">Creator's choice (${RECETAS_CREADOR.length})</button>
      </div>
      ${mias ? '<button class="btn bloque" data-accion="ir" data-ruta="#/receta-editar/nueva" style="margin-bottom:12px">+ Nueva receta</button>'
        : '<p class="suave" style="margin-top:0">Recetas del creador. Puedes usarlas tal cual o copiarlas a "Mis recetas" para cambiarlas a tu gusto.</p>'}
      <div class="tarjeta">${lista.length ? lista.map(filaReceta).join('') : `<div class="vacio">${vacio}</div>`}</div>`,
  });
}

function vistaReceta(id) {
  const rec = recetaPorId(id);
  if (!rec) { location.replace('#/recetas'); return; }
  const delCreador = esDelCreador(rec.id);
  const items = (rec.items || []).filter(i => alimentoPorId(i.id));
  const faltan = items.filter(i => !alimentoPorId(i.id).enCocina);
  const n = sumar(items);
  const ingredientes = items.map(i => {
    const a = alimentoPorId(i.id);
    return `<div class="fila">
        <div class="principal"><div class="nombre">${esc(a.nombre)}</div>
          ${a.enCocina ? '' : '<div class="suave">No lo tienes en casa</div>'}</div>
        <span>${cantidadTexto(a, i.cant)}</span>
      </div>`;
  }).join('');

  pintar({
    titulo: esc(rec.nombre), volver: true, pestana: 'recetas',
    contenido: `
      ${rec.foto ? `<img class="receta-foto" src="${rec.foto}" alt="Foto de la receta">` : ''}
      ${delCreador ? '<div class="suave" style="margin-bottom:6px">⭐ Creator\'s choice</div>' : ''}
      <div class="tarjeta">
        <div class="suave">Para 1 plato</div>
        <b style="font-size:20px">${r(n.kcal)} kcal</b>
        <div class="suave">Proteína ${r(n.proteina)} g · Carbos ${r(n.carbos)} g · Grasas ${r(n.grasas)} g</div>
      </div>
      <button class="btn bloque" data-accion="ir" data-ruta="#/usar/${rec.id}">Usar receta</button>
      <div class="seccion-titulo">Ingredientes <small>${items.length}</small></div>
      <div class="tarjeta">${ingredientes || '<div class="vacio">Sin ingredientes.</div>'}
        ${faltan.length ? `<button class="chip" data-accion="compra-receta" data-id="${rec.id}" style="margin-top:8px">🛒 Añadir a la compra lo que falta (${faltan.length})</button>` : ''}
      </div>
      ${rec.instrucciones ? `<div class="seccion-titulo">Paso a paso</div><div class="tarjeta texto-largo">${esc(rec.instrucciones)}</div>` : ''}
      ${rec.notas ? `<div class="seccion-titulo">Notas</div><div class="tarjeta texto-largo">${esc(rec.notas)}</div>` : ''}
      <div class="acciones-fila" style="margin:14px 0 20px">
        ${delCreador
          ? `<button class="btn secundario" data-accion="copiar-receta" data-id="${rec.id}">Copiar a mis recetas</button>`
          : `<button class="btn secundario" data-accion="ir" data-ruta="#/receta-editar/${rec.id}">Editar</button>
             <button class="btn peligro" data-accion="borrar-receta" data-id="${rec.id}">Borrar</button>`}
      </div>`,
  });
}

function vistaEditarReceta(id) {
  const nueva = id === 'nueva';
  let b = estado.recetaBorrador;
  if (nueva && !(b && b.nueva)) {
    b = estado.recetaBorrador = { id: nuevoId(), nueva: true, nombre: '', grupo: 'salado', items: [], instrucciones: '', notas: '', foto: null };
  } else if (!nueva && !(b && b.id === id)) {
    const rec = estado.recetas.find(x => x.id === id);
    if (!rec) { location.replace('#/recetas'); return; }
    b = estado.recetaBorrador = JSON.parse(JSON.stringify(rec));
  }
  const items = b.items.filter(i => alimentoPorId(i.id));
  const ingredientes = items.map(i => {
    const a = alimentoPorId(i.id);
    return `<div class="fila"><div class="principal"><div class="nombre">${esc(a.nombre)}</div></div><span>${cantidadTexto(a, i.cant)}</span></div>`;
  }).join('');

  pintar({
    titulo: nueva ? 'Nueva receta' : 'Editar receta', volver: true, pestana: 'recetas',
    contenido: `
      <form id="form-receta" class="tarjeta">
        <div class="campo"><label>Nombre</label><input name="nombre" data-campo="nombre" value="${esc(b.nombre)}" placeholder="Ej.: Boniato relleno de pollo"></div>
        <div class="campo"><label>Tipo</label>
          <select name="grupo" data-campo="grupo">
            <option value="salado" ${b.grupo === 'salado' ? 'selected' : ''}>Salado</option>
            <option value="dulce" ${b.grupo === 'dulce' ? 'selected' : ''}>Dulce</option>
          </select></div>
        <div class="campo"><label>Foto <span class="suave">(opcional)</span></label>
          <div class="foto-alimento">
            <div>${b.foto ? `<img src="${b.foto}" alt="Foto de la receta">` : `<div class="hueco">${ICONOS.camara}</div>`}</div>
            <div>
              <span class="btn secundario btn-archivo">${b.foto ? 'Cambiar foto' : 'Añadir foto'}
                <input type="file" accept="image/*" data-accion="foto-receta" aria-label="Elegir foto"></span>
              ${b.foto ? '<div><button type="button" class="chip" data-accion="quitar-foto-receta" style="margin-top:8px">Quitar foto</button></div>' : ''}
            </div>
          </div></div>
        <div class="campo"><label>Ingredientes <span class="suave">(para 1 plato)</span></label>
          ${items.length ? `<div>${ingredientes}</div><div class="suave" style="margin:6px 0">${macrosLinea(sumar(items))}</div>` : ''}
          <button type="button" class="btn bloque secundario" data-accion="ir" data-ruta="#/ingredientes">${items.length ? 'Cambiar ingredientes' : 'Elegir ingredientes'}</button></div>
        <div class="campo"><label>Paso a paso</label>
          <textarea name="instrucciones" data-campo="instrucciones" rows="5" placeholder="1º Boniato al microondas 8 min.&#10;2º Pollo a la plancha…">${esc(b.instrucciones)}</textarea></div>
        <div class="campo"><label>Notas <span class="suave">(opcional)</span></label>
          <textarea name="notas" data-campo="notas" rows="3" placeholder="Trucos, variantes, dónde compras algo…">${esc(b.notas)}</textarea></div>
        <button class="btn bloque" type="submit">Guardar receta</button>
      </form>`,
  });
}

async function guardarReceta() {
  const b = estado.recetaBorrador;
  if (!b) return;
  b.nombre = b.nombre.trim();
  if (!b.nombre) { toast('Ponle un nombre'); return; }
  if (!b.items.length) { toast('Elige al menos un ingrediente'); return; }
  const rec = { ...b };
  delete rec.nueva;
  await db.guardar('recetas', rec);
  estado.recetas = estado.recetas.filter(x => x.id !== rec.id).concat(rec);
  estado.recetaBorrador = null;
  toast('Receta guardada');
  location.replace('#/receta/' + rec.id);
}

async function copiarReceta(id) {
  const origen = recetaPorId(id);
  if (!origen) return;
  const rec = { ...JSON.parse(JSON.stringify(origen)), id: nuevoId() };
  await db.guardar('recetas', rec);
  estado.recetas.push(rec);
  estado.recetasPestana = 'mias';
  toast('Copiada a "Mis recetas"');
  location.hash = '#/receta/' + rec.id;
}

// =========================================================
// LISTA DE LA COMPRA (Fase 5)
// =========================================================
async function guardarCompra() {
  await db.guardar('ajustes', { id: 'compra', items: estado.compra });
}

// Añade alimentos a la lista (sin repetir los que ya están pendientes). Devuelve cuántos añadió.
async function anadirACompra(idsAlimentos) {
  let n = 0;
  for (const id of new Set(idsAlimentos)) {
    const a = alimentoPorId(id);
    if (!a || estado.compra.some(x => x.alimentoId === id && !x.hecho)) continue;
    estado.compra.push({ id: nuevoId(), texto: a.nombre, alimentoId: id, hecho: false });
    n++;
  }
  await guardarCompra();
  return n;
}

// Alimentos de lo planeado (de hoy en adelante) que no tienes en casa.
function faltanParaPlanes() {
  const ids = estado.planes.flatMap(p => (p.items || []).map(i => i.id));
  return [...new Set(ids)].filter(id => {
    const a = alimentoPorId(id);
    return a && !a.enCocina && !estado.compra.some(x => x.alimentoId === id && !x.hecho);
  });
}

// Supermercados que el cliente ya ha escrito en algún alimento (sin repetir "lidl" y "Lidl").
function supermercadosConocidos() {
  const vistos = new Map();
  for (const s of [...estado.alimentos.flatMap(a => a.supermercados || []), ...estado.compra.map(x => x.super)]) {
    if (s && !vistos.has(s.toLowerCase())) vistos.set(s.toLowerCase(), s);
  }
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

// Dónde se va a comprar: el elegido para esta compra o, si no, el primero del alimento.
const superDe = (x) => x.super || (alimentoPorId(x.alimentoId)?.supermercados || [])[0] || '';

// "Tus productos": lo que tienes o has tenido en la cocina, lo que has creado y lo que ya has comido.
function misProductos() {
  const comidos = new Set(estado.comidas.flatMap(c => (c.items || []).map(i => i.id)));
  return estado.alimentos
    .filter(a => a.enCocina || a.habitual || !a.deCatalogo || (a.supermercados || []).length || comidos.has(a.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

const sinTildes = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function selectorCompra() {
  const q = estado.compraBusqueda.trim();
  const productos = misProductos();
  const lista = productos.filter(a => !q || sinTildes(a.nombre).includes(sinTildes(q)));
  const filas = lista.map(a => {
    const puesto = estado.compra.some(x => x.alimentoId === a.id && !x.hecho);
    const supers = (a.supermercados || []).join(', ');
    return `<div class="fila">
        ${figura(a)}
        <div class="principal"><div class="nombre">${esc(a.nombre)}</div><div class="suave">${supers ? esc(supers) : 'Sin supermercado'}</div></div>
        <button class="chip" data-accion="compra-anadir" data-id="${a.id}" ${puesto ? 'disabled' : ''}>${puesto ? '✓ En la lista' : '+ Añadir'}</button>
      </div>`;
  }).join('');
  const crear = `<button class="btn bloque secundario" type="button" data-accion="compra-crear" style="margin-top:10px">+ Crear ${q ? `"${esc(q)}"` : 'un alimento'}</button>`;
  return `<form id="form-compra" class="tarjeta">
      <input class="buscador" type="search" placeholder="Buscar en tus productos…" autocomplete="off" value="${esc(estado.compraBusqueda)}" data-accion="buscar-compra">
      <button class="chip" type="button" data-accion="compra-abrir">${estado.compraAbierta || q ? 'Ocultar mis productos' : `Ver mis productos (${productos.length})`}</button>
      ${estado.compraAbierta || q ? `<div class="lista-productos">${filas || `<div class="vacio">${q ? 'No tienes ningún producto con ese nombre.' : 'Aún no tienes productos. Añádelos en Cocina con "+ Tengo en casa" o crea uno.'}</div>`}</div>${lista.length && !q ? '' : crear}` : ''}
    </form>`;
}

// Elegir (o apuntar) el supermercado de un producto de la lista.
async function elegirSuper(id) {
  const x = estado.compra.find(c => c.id === id);
  if (!x) return;
  const a = alimentoPorId(x.alimentoId);
  const actual = superDe(x).toLowerCase();
  const propios = (a && a.supermercados) || [];
  const opciones = [...propios, ...supermercadosConocidos().filter(s => !propios.some(p => p.toLowerCase() === s.toLowerCase()))];
  const { i, datos } = await ventana('¿Dónde lo compras?', `
    <p class="suave" style="margin-top:0">${esc(x.texto)}</p>
    <div class="casillas-check">${opciones.map(s => `<label><input type="radio" name="super" value="${esc(s)}" ${s.toLowerCase() === actual ? 'checked' : ''}> ${esc(s)}</label>`).join('')}</div>
    <div class="campo" style="margin-top:14px"><label>${opciones.length ? 'Otro supermercado' : 'Supermercado'}</label><input name="otro" autocomplete="off" placeholder="Ej.: Mercadona"></div>`,
    [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Guardar' }]);
  if (i !== 1) return;
  const escrito = String(datos.otro || '').trim();
  const elegido = opciones.find(s => s.toLowerCase() === escrito.toLowerCase()) || escrito || datos.super;
  if (!elegido) return;
  x.super = elegido;
  // Se recuerda en el alimento para la próxima vez (hasta 4).
  if (a && propios.length < 4 && !propios.some(p => p.toLowerCase() === elegido.toLowerCase())) {
    a.supermercados = [...propios, elegido];
    await db.guardar('alimentos', a);
  }
  await guardarCompra();
  enrutar();
}

function vistaCompra() {
  const pendientes = estado.compra.filter(x => !x.hecho);
  const hechos = estado.compra.filter(x => x.hecho);
  const faltan = faltanParaPlanes();
  const fila = (x) => {
    const a = alimentoPorId(x.alimentoId);
    const s = superDe(x);
    const otros = ((a && a.supermercados) || []).filter(o => o.toLowerCase() !== s.toLowerCase());
    return `<div class="fila fila-compra ${x.hecho ? 'hecho' : ''}">
        <button class="check-compra" data-accion="compra-marcar" data-id="${x.id}" aria-label="${x.hecho ? 'Desmarcar' : 'Marcar como comprado'}">${x.hecho ? '✓' : ''}</button>
        ${a ? figura(a) : ''}
        <div class="principal"><div class="nombre">${esc(x.texto)}</div>
          ${x.hecho ? (s ? `<div class="suave">${esc(s)}</div>` : '') : `<button class="enlace-super" data-accion="compra-super" data-id="${x.id}">${!s ? '¿Dónde lo compras?' : otros.length ? `También en ${esc(otros.join(', '))} · cambiar` : 'Cambiar supermercado'}</button>`}</div>
        <button class="chip" data-accion="compra-borrar" data-id="${x.id}" aria-label="Quitar">✕</button>
      </div>`;
  };
  // Un bloque por supermercado; lo que no tiene ninguno va al final.
  const grupos = new Map();
  for (const x of pendientes) {
    const s = superDe(x), clave = s.toLowerCase();
    if (!grupos.has(clave)) grupos.set(clave, { nombre: s, items: [] });
    grupos.get(clave).items.push(x);
  }
  const bloques = [...grupos.values()]
    .sort((a, b) => !a.nombre - !b.nombre || a.nombre.localeCompare(b.nombre, 'es'))
    .map(g => `<div class="seccion-titulo">${g.nombre ? esc(g.nombre) : 'Sin supermercado'} <small>${g.items.length}</small></div>
      <div class="tarjeta">${g.items.map(fila).join('')}</div>`).join('');
  pintar({
    titulo: 'Lista de la compra', volver: true, pestana: 'mas',
    contenido: `
      ${selectorCompra()}
      ${faltan.length ? `<button class="btn bloque secundario" data-accion="compra-planes" style="margin-bottom:12px">Añadir lo que falta para lo planeado (${faltan.length})</button>` : ''}
      ${bloques || '<div class="tarjeta"><div class="vacio">No tienes nada pendiente de comprar.</div></div>'}
      <p class="suave">Al marcar un producto como comprado, pasa a "Tengo en casa".</p>
      ${hechos.length ? `
        <div class="seccion-titulo">Comprado <small>${hechos.length}</small></div>
        <div class="tarjeta">${hechos.map(fila).join('')}</div>
        <button class="chip" data-accion="compra-limpiar" style="margin-bottom:20px">Quitar lo comprado</button>` : ''}`,
  });
}

async function marcarCompra(id) {
  const x = estado.compra.find(c => c.id === id);
  if (!x) return;
  x.hecho = !x.hecho;
  const a = x.alimentoId && alimentoPorId(x.alimentoId);
  if (x.hecho && a && !a.enCocina) {
    a.enCocina = true;
    await db.guardar('alimentos', a);
    toast(`${a.nombre} ya está en tu cocina`);
  }
  await guardarCompra();
  enrutar();
}

// =========================================================
// COPIA DE SEGURIDAD (Fase 5)
// =========================================================
let copiaLista = null; // se prepara al abrir la pantalla, para que al pulsar el botón el móvil deje compartirla

async function prepararCopia() {
  const datos = {};
  for (const almacen of ALMACENES) datos[almacen] = await db.todos(almacen);
  copiaLista = { app: 'macrito', version: 1, fecha: new Date().toISOString(), datos };
}

function vistaCopia() {
  copiaLista = null;
  prepararCopia();
  pintar({
    titulo: 'Copia de seguridad', volver: true, pestana: 'mas',
    contenido: `
      <div class="caja-aviso">
        <b>⚠️ Úsala solo si cambias de móvil, se te rompe o vas a desinstalar la app.</b>
        <p>Tus datos solo están en este dispositivo. La copia es un archivo con todo (perfil, alimentos, comidas, fotos, recetas, planes y agua) que guardas tú, por ejemplo en Archivos, iCloud o Google Drive.</p>
        <p style="margin-bottom:0">Al <b>recuperar</b> una copia, se <b>sustituye todo</b> lo que haya en este móvil por lo de la copia.</p>
      </div>
      <div class="tarjeta">
        <div class="seccion-titulo" style="margin-top:0">1. Guardar una copia</div>
        <p class="suave" style="margin-top:0">En el móvil viejo: crea el archivo y guárdalo donde puedas recuperarlo.</p>
        <button class="btn bloque" data-accion="exportar">Guardar copia</button>
      </div>
      <div class="tarjeta">
        <div class="seccion-titulo" style="margin-top:0">2. Recuperar una copia</div>
        <p class="suave" style="margin-top:0">En el móvil nuevo: elige el archivo de la copia.</p>
        <span class="btn bloque secundario btn-archivo">Recuperar copia…
          <input type="file" accept=".json,application/json" data-accion="importar" aria-label="Elegir archivo de copia"></span>
      </div>`,
  });
}

async function exportarCopia() {
  if (!copiaLista) await prepararCopia();
  const nombre = `macrito-copia-${fechaISO()}.json`;
  const blob = new Blob([JSON.stringify(copiaLista)], { type: 'application/json' });
  const archivo = new File([blob], nombre, { type: 'application/json' });
  // En el móvil se abre el menú de compartir (Guardar en Archivos, Drive…); en el ordenador se descarga.
  if (navigator.canShare && navigator.canShare({ files: [archivo] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [archivo], title: 'Copia de Macrito' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast('Copia guardada');
}

async function importarCopia(archivo) {
  let copia;
  try { copia = JSON.parse(await archivo.text()); } catch { copia = null; }
  if (!copia || copia.app !== 'macrito' || typeof copia.datos !== 'object') {
    toast('Ese archivo no es una copia de Macrito');
    return;
  }
  const fecha = new Date(copia.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const resp = await preguntar('¿Recuperar la copia?',
    `<p>Copia del <b>${fecha}</b>.</p><p class="texto-aviso">Se borrará todo lo que hay ahora en este móvil y se sustituirá por lo de la copia. No se puede deshacer.</p>`,
    [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Recuperar', clase: 'peligro' }]);
  if (resp !== 1) return;
  for (const almacen of ALMACENES) {
    await db.vaciar(almacen);
    const lista = Array.isArray(copia.datos[almacen]) ? copia.datos[almacen] : [];
    if (lista.length) await db.guardarVarios(almacen, lista);
  }
  location.hash = '#/inicio';
  location.reload();
}

// =========================================================
// TUTORIALES DEL CREADOR (Fase 5)
// =========================================================
function vistaTutoriales() {
  const lista = TUTORIALES.map(t => `<div class="tarjeta">
      <div class="nombre" style="font-weight:700;margin-bottom:4px">${esc(t.titulo)}</div>
      ${t.texto ? `<div class="texto-largo">${esc(t.texto)}</div>` : ''}
      ${t.enlace ? `<a class="btn secundario" href="${esc(t.enlace)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:10px;text-decoration:none">Ver tutorial</a>` : ''}
    </div>`).join('');
  pintar({
    titulo: 'Tutoriales del creador', volver: true, pestana: 'mas',
    contenido: lista || '<div class="tarjeta vacio">Aún no hay tutoriales.<br>Cuando el creador publique alguno, aparecerá aquí para todos.</div>',
  });
}

// =========================================================
// MÁS
// =========================================================
function vistaMas() {
  const casillas = [
    // El muñeco cambia según el género guardado en el perfil (neutro si aún no hay perfil).
    [{ hombre: 'perfilHombre', mujer: 'perfilMujer' }[estado.perfil?.sexo] || 'perfil', 'Perfil y fórmulas', '#/perfil'],
    ['compra', 'Lista de la compra', '#/compra'],
    ['tutoriales', 'Tutoriales del creador', '#/tutoriales'],
    ['ajustes', 'Ajustes', '#/ajustes'],
    ['copia', 'Copia de seguridad', '#/copia'],
  ];
  pintar({
    titulo: 'Más', pestana: 'mas',
    contenido: `<div class="cuadricula-mas">${casillas.map(([ico, nombre, ruta]) => ruta
      ? `<a class="casilla-mas" href="${ruta}">${ICONOS[ico]}<span>${nombre}</span></a>`
      : `<div class="casilla-mas deshabilitada">${ICONOS[ico]}<span>${nombre}</span><span class="pronto">Próximamente</span></div>`).join('')}</div>`,
  });
}

// =========================================================
// PERFIL Y FÓRMULAS
// =========================================================
function vistaPerfil() {
  const p = estado.perfil || { sexo: 'hombre', actividad: 'moderado', objetivo: 'mantener', manual: {} };
  const o = calcularObjetivos(p);
  const manual = p.manual || {};

  const resultado = o ? `<div class="tarjeta">
      <div class="seccion-titulo" style="margin-top:0">Tus objetivos diarios</div>
      <div class="dos-campos">
        <div><div class="suave">Calorías</div><b style="font-size:22px">${r(o.kcal)}</b> kcal</div>
        <div><div class="suave">Proteína</div><b style="font-size:22px">${r(o.proteina)}</b> g</div>
        <div><div class="suave">Carbos</div><b style="font-size:22px">${r(o.carbos)}</b> g</div>
        <div><div class="suave">Grasas</div><b style="font-size:22px">${r(o.grasas)}</b> g</div>
        <div><div class="suave">💧 Agua</div><b style="font-size:22px">${objetivoAgua()}</b> ml${estado.ajustesAgua.objetivoManual > 0 ? ' <span class="suave">(puesto por ti en Ajustes)</span>' : ''}</div>
      </div>
      <p class="suave">Gasto en reposo: ${r(o.calculado.reposo)} kcal · Gasto total: ${r(o.calculado.total)} kcal</p>
      <details class="info"><summary>¿Cómo se calcula?</summary>
        ${explicacionFormulas(p).map(([t, d]) => `<p><b>${t}:</b> ${d}</p>`).join('')}
      </details>
    </div>` : '';

  pintar({
    titulo: 'Perfil y fórmulas', volver: true, pestana: 'mas',
    contenido: `
      ${PROVISIONAL ? '<div class="provisional"><b>Fórmulas provisionales.</b> Se sustituirán por las definitivas cuando termine la investigación.</div>' : ''}
      <form id="form-perfil" class="tarjeta">
        <div class="tres-campos">
          <div class="campo"><label>Edad</label><input type="number" inputmode="numeric" name="edad" min="10" max="110" value="${p.edad || ''}" required></div>
          <div class="campo"><label>Altura (cm)</label><input type="number" inputmode="decimal" name="altura" min="100" max="250" value="${p.altura || ''}" required></div>
          <div class="campo"><label>Peso (kg)</label><input type="number" inputmode="decimal" step="any" name="peso" min="30" max="300" value="${p.peso || ''}" required></div>
        </div>
        <div class="campo"><label>Sexo</label>
          <select name="sexo"><option value="hombre" ${p.sexo === 'hombre' ? 'selected' : ''}>Hombre</option><option value="mujer" ${p.sexo === 'mujer' ? 'selected' : ''}>Mujer</option></select></div>
        <div class="campo"><label>Actividad diaria</label>
          <select name="actividad">${NIVELES_ACTIVIDAD.map(n => `<option value="${n.id}" ${p.actividad === n.id ? 'selected' : ''}>${n.nombre}: ${n.desc}</option>`).join('')}</select></div>
        <div class="campo"><label>Objetivo</label>
          <select name="objetivo">${OBJETIVOS.map(n => `<option value="${n.id}" ${p.objetivo === n.id ? 'selected' : ''}>${n.nombre}</option>`).join('')}</select></div>
        <div class="campo"><label class="interruptor"><input type="checkbox" name="creatina" ${p.creatina ? 'checked' : ''}> Tomo creatina (+500 ml de agua al día)</label></div>
        <details class="info"><summary>Ajustar objetivos a mano (para expertos)</summary>
          <p class="suave">Si rellenas alguno, se usa tu valor en lugar del calculado. Déjalo vacío para usar la fórmula.</p>
          <div class="dos-campos">
            ${[['kcal', 'Calorías'], ['proteina', 'Proteína (g)'], ['carbos', 'Carbos (g)'], ['grasas', 'Grasas (g)']].map(([k, n]) =>
              `<div class="campo"><label>${n}</label><input type="number" inputmode="decimal" step="any" min="0" name="m-${k}" value="${manual[k] || ''}"></div>`).join('')}
          </div>
        </details>
        <button class="btn bloque" type="submit" style="margin-top:8px">Guardar perfil</button>
      </form>
      ${resultado}`,
  });
}

async function guardarPerfil(form) {
  const f = new FormData(form);
  const num = (n) => parseFloat(String(f.get(n) || '').replace(',', '.')) || 0;
  const perfil = {
    id: 'perfil',
    edad: num('edad'), altura: num('altura'), peso: num('peso'),
    sexo: f.get('sexo'), actividad: f.get('actividad'), objetivo: f.get('objetivo'),
    creatina: !!f.get('creatina'),
    manual: Object.fromEntries(['kcal', 'proteina', 'carbos', 'grasas'].map(k => [k, num('m-' + k)]).filter(([, v]) => v > 0)),
  };
  await db.guardar('ajustes', perfil);
  estado.perfil = perfil;
  toast('Perfil guardado');
  vistaPerfil();
}

// =========================================================
// REGISTRO: calendario (estilo BeReal) y detalle de un día
// =========================================================

// Último día que se puede ver: el final del mes actual o el domingo de la semana
// siguiente, lo que llegue más tarde (así siempre se puede planear la semana que viene entera).
function ultimoDiaVisible() {
  const hoy = new Date();
  const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
  const domingo = new Date(hoy);
  domingo.setDate(hoy.getDate() + (13 - ((hoy.getDay() + 6) % 7)));
  return fechaISO(domingo > finMes ? domingo : finMes);
}

function bloqueMes(anio, mes, hasta, objetivos) {
  const hoy = fechaISO();
  const huecos = (new Date(anio, mes, 1).getDay() + 6) % 7; // lunes primero
  const diasMes = new Date(anio, mes + 1, 0).getDate();
  let celdas = '<div class="hueco-cal"></div>'.repeat(huecos);
  let diasConDatos = 0, sumaKcal = 0, diasCerca = 0, fuera = 0;

  for (let d = 1; d <= diasMes; d++) {
    const f = fechaISO(new Date(anio, mes, d));
    if (f > hasta) break; // los días del mes siguiente que aún no tocan no se muestran
    const delDia = estado.comidas.filter(c => c.fecha === f);
    const conFoto = delDia.find(c => c.foto && c.portada) || delDia.find(c => c.foto);
    const planeado = estado.planes.some(p => p.fecha === f);
    fuera += delDia.filter(c => c.fuera).length;
    if (delDia.length) {
      diasConDatos++;
      const kcal = sumar(delDia.flatMap(c => c.items || [])).kcal;
      sumaKcal += kcal;
      if (objetivos && Math.abs(kcal - objetivos.kcal) <= objetivos.kcal * 0.1) diasCerca++;
    }
    const clases = ['dia', f === hoy && 'hoy', conFoto && 'con-foto', planeado && 'planeado', f > hoy && 'futuro'].filter(Boolean).join(' ');
    celdas += `<button class="${clases}" ${f < estado.limiteRegistro ? 'disabled' : ''}
        data-accion="ir" data-ruta="#/dia/${f}" ${conFoto ? `style="background-image:url('${conFoto.foto}')"` : ''}
        aria-label="${d}${delDia.length ? ', ' + delDia.length + ' registros' : ''}${planeado ? ', con planes' : ''}">
        <span class="num">${d}</span>${delDia.length && !conFoto ? '<span class="punto"></span>' : ''}</button>`;
  }

  const nombre = new Date(anio, mes, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  const resumen = diasConDatos
    ? `${diasConDatos} ${diasConDatos === 1 ? 'día' : 'días'} · media ${r(sumaKcal / diasConDatos)} kcal${objetivos ? ` · ${diasCerca} cerca del objetivo` : ''}${fuera ? ` · ${fuera} fuera` : ''}`
    : 'Sin registros';
  return `<section class="mes-cal" id="mes-${anio}-${mes}">
      <div class="mes-cabecera"><h2>${nombre}</h2><span class="suave">${resumen}</span></div>
      <div class="calendario">${celdas}</div>
    </section>`;
}

function vistaRegistro() {
  const entrando = document.body.dataset.vista !== 'Registro';
  const hasta = ultimoDiaVisible();
  const objetivos = calcularObjetivos(estado.perfil);
  const [ai, mi] = estado.limiteRegistro.split('-').map(Number);
  const [af, mf] = hasta.split('-').map(Number);
  let meses = '';
  for (let a = ai, m = mi - 1; a < af || (a === af && m <= mf - 1); m++) {
    if (m > 11) { m = 0; a++; }
    meses += bloqueMes(a, m, hasta, objetivos);
  }
  pintar({
    titulo: 'Registro', pestana: 'registro',
    contenido: `
      ${pestanasRegistro('calendario')}
      <div class="dias-semana" style="margin-top:0">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div>${d}</div>`).join('')}</div>
      ${meses}
      <p class="suave">Toca un día para ver lo que comiste, sus fotos y sus estadísticas, o para <span class="texto-plan">planear</span> los días que vienen.
        Los días con borde morado tienen algo planeado. "Cerca del objetivo" = a menos de un 10 % de tus calorías. Se guardan los últimos 6 meses.</p>`,
  });
  // Al entrar, se muestra el mes actual (abajo del todo); para ver meses anteriores, desliza hacia arriba.
  if (entrando) window.scrollTo(0, document.body.scrollHeight);
}

function pestanasRegistro(activa) {
  return `<div class="pestanas">
      <button class="${activa === 'calendario' ? 'activa' : ''}" data-accion="ir" data-ruta="#/registro">Calendario</button>
      <button class="${activa === 'analisis' ? 'activa' : ''}" data-accion="ir" data-ruta="#/analisis">Análisis</button>
    </div>`;
}

// =========================================================
// ANÁLISIS (Fase 4): cómo vas por día y por semana, y qué alimentos usas
// =========================================================
function sumarDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  return fechaISO(new Date(a, m - 1, d + n));
}

// Clase de color según lo cerca que estás del objetivo.
function claseCercania(valor, objetivo, esAgua) {
  if (!objetivo) return '';
  const pct = valor / objetivo;
  if (esAgua) return pct >= 1 ? 'ok' : pct >= 0.75 ? 'cerca' : 'lejos';
  const dif = Math.abs(pct - 1);
  return dif <= 0.10 ? 'ok' : dif <= 0.25 ? 'cerca' : 'lejos';
}

function vistaAnalisis() {
  const hoy = fechaISO();
  const lunesActual = lunesDeEstaSemana();
  const desplaz = estado.semanaAnalisis || 0;
  const lunes = sumarDias(lunesActual, desplaz * 7);
  const domingo = sumarDias(lunes, 6);
  const hayAnterior = sumarDias(lunes, -1) >= estado.limiteRegistro;
  const o = calcularObjetivos(estado.perfil);
  const objAgua = objetivoAgua();

  // ---- Datos de cada día ----
  const dias = [];
  for (let i = 0; i < 7; i++) {
    const f = sumarDias(lunes, i);
    const comidas = estado.comidas.filter(c => c.fecha === f);
    const items = comidas.flatMap(c => c.items || []);
    dias.push({ f, futuro: f > hoy, comidas, items, n: sumar(items), agua: aguaDe(f), fuera: comidas.filter(c => c.fuera).length });
  }
  const conDatos = dias.filter(d => !d.futuro && d.items.length);
  const media = (k) => conDatos.length ? conDatos.reduce((s, d) => s + d.n[k], 0) / conDatos.length : 0;
  const diasAgua = dias.filter(d => !d.futuro && (d.agua || d.comidas.length));
  const mediaAgua = diasAgua.length ? diasAgua.reduce((s, d) => s + d.agua, 0) / diasAgua.length : 0;

  const celda = (valor, objetivo, esAgua) =>
    `<div class="celda ${claseCercania(valor, objetivo, esAgua)}">${esAgua ? coma(valor / 1000) : r(valor)}</div>`;
  const NOMBRES_DIA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const filas = dias.map((d, i) => {
    const etiqueta = `<div class="celda dia-nombre">${NOMBRES_DIA[i]} ${Number(d.f.slice(8))}${d.fuera ? ' <span title="Comió fuera">🍽</span>' : ''}</div>`;
    if (d.futuro) return `<div class="fila-tabla futuro">${etiqueta}<div class="celda vacia" style="grid-column:span 5">—</div></div>`;
    if (!d.items.length && !d.agua) {
      return `<div class="fila-tabla" data-accion="ir" data-ruta="#/dia/${d.f}">${etiqueta}<div class="celda vacia" style="grid-column:span 5">${d.fuera ? 'Comida fuera' : 'Sin registros'}</div></div>`;
    }
    return `<div class="fila-tabla" data-accion="ir" data-ruta="#/dia/${d.f}">${etiqueta}
        ${celda(d.n.kcal, o && o.kcal)}${celda(d.n.proteina, o && o.proteina)}${celda(d.n.carbos, o && o.carbos)}${celda(d.n.grasas, o && o.grasas)}${celda(d.agua, objAgua, true)}</div>`;
  }).join('');
  const filaMedia = conDatos.length || diasAgua.length ? `<div class="fila-tabla media"><div class="celda dia-nombre">Media</div>
      ${celda(media('kcal'), o && o.kcal)}${celda(media('proteina'), o && o.proteina)}${celda(media('carbos'), o && o.carbos)}${celda(media('grasas'), o && o.grasas)}${celda(mediaAgua, objAgua, true)}</div>` : '';
  const objetivoFila = o ? `<div class="fila-tabla objetivo"><div class="celda dia-nombre">Objetivo</div>
      <div class="celda">${r(o.kcal)}</div><div class="celda">${r(o.proteina)}</div><div class="celda">${r(o.carbos)}</div><div class="celda">${r(o.grasas)}</div><div class="celda">${coma(objAgua / 1000)}</div></div>` : '';
  const diasCerca = o ? conDatos.filter(d => claseCercania(d.n.kcal, o.kcal) === 'ok').length : 0;

  const tabla = `<div class="tarjeta tabla-analisis">
      <div class="fila-tabla cabecera-tabla"><div class="celda dia-nombre">Día</div><div class="celda">kcal</div><div class="celda">Prot.</div><div class="celda">Carb.</div><div class="celda">Gras.</div><div class="celda">💧 L</div></div>
      ${filas}${filaMedia}${objetivoFila}
    </div>
    ${o ? `<div class="leyenda"><span class="punto-leyenda ok"></span>a ±10 % <span class="punto-leyenda cerca"></span>a ±25 % <span class="punto-leyenda lejos"></span>más lejos · Agua: verde si llegaste</div>
      <p class="suave">${conDatos.length ? `<b>${diasCerca} de ${conDatos.length}</b> ${conDatos.length === 1 ? 'día registrado' : 'días registrados'} cerca de tus calorías (a menos de un 10 %).` : ''} Toca un día para ver su detalle. Las comidas fuera no cuentan en los números.</p>`
      : '<div class="provisional">Completa tu <a href="#/perfil">perfil</a> para comparar con tus objetivos.</div>'}`;

  // ---- Micros de la semana (media por día registrado) y de dónde salen ----
  const micros = NUTRIENTES.slice(4); // fibra, azúcares y minerales/vitaminas
  const filasMicros = micros.map(([k, nombre, u]) => {
    const aportes = new Map();
    for (const d of conDatos) for (const it of d.items) {
      const a = alimentoPorId(it.id);
      if (!a) continue;
      aportes.set(a.nombre, (aportes.get(a.nombre) || 0) + nutrientesDe(a, it.cant)[k]);
    }
    const top = [...aportes].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([n]) => n);
    return `<div class="fila"><div class="principal"><div class="nombre">${nombre}</div>
        ${top.length ? `<div class="suave">Sobre todo de: ${esc(top.join(', '))}</div>` : ''}</div>
        <span><b>${coma(media(k))}</b> ${u}/día</span></div>`;
  }).join('');

  // ---- Uso de alimentos en la semana ----
  const uso = new Map();
  for (const d of dias) for (const c of d.comidas) for (const it of c.items || []) {
    const a = alimentoPorId(it.id);
    if (!a) continue;
    const u = uso.get(a.id) || { a, veces: 0, cant: 0 };
    u.veces++; u.cant += it.cant;
    uso.set(a.id, u);
  }
  const ranking = [...uso.values()].sort((x, y) => y.veces - x.veces || y.cant - x.cant);
  const maxVeces = ranking.length ? ranking[0].veces : 1;
  const filasUso = ranking.map(({ a, veces, cant }) => `<div class="fila-uso">
      <div class="uso-nombre">${esc(a.nombre)} <span class="suave">· ${cantidadTexto(a, cant)}</span></div>
      <div class="barra"><div class="relleno" style="width:${(veces / maxVeces) * 100}%;background:var(--color-acento)"></div></div>
      <div class="uso-veces">${veces}×</div>
    </div>`).join('');

  const rango = `${Number(lunes.slice(8))} ${new Date(lunes + 'T12:00').toLocaleDateString('es-ES', { month: 'short' })} – ${Number(domingo.slice(8))} ${new Date(domingo + 'T12:00').toLocaleDateString('es-ES', { month: 'short' })}`;
  pintar({
    titulo: 'Análisis', pestana: 'registro',
    contenido: `
      ${pestanasRegistro('analisis')}
      <div class="selector-semana">
        <button class="chip" data-accion="semana" data-valor="-1" ${hayAnterior ? '' : 'disabled'} aria-label="Semana anterior">‹</button>
        <div><b>${desplaz === 0 ? 'Esta semana' : desplaz === -1 ? 'Semana pasada' : 'Semana'}</b><div class="suave">${rango}</div></div>
        <button class="chip" data-accion="semana" data-valor="1" ${desplaz < 0 ? '' : 'disabled'} aria-label="Semana siguiente">›</button>
      </div>
      <div class="seccion-titulo">Macros y agua por día</div>
      ${tabla}
      <div class="seccion-titulo">Micros <small>media por día registrado</small></div>
      <div class="tarjeta">${conDatos.length ? filasMicros : '<div class="vacio">Sin comidas registradas esta semana.</div>'}</div>
      <div class="provisional">Los objetivos de micros están pendientes de investigación: de momento ves cuánto tomas y de dónde sale.</div>
      <div class="seccion-titulo">Alimentos que más usas <small>${ranking.length} distintos</small></div>
      <div class="tarjeta">${filasUso || '<div class="vacio">Sin comidas registradas esta semana.</div>'}</div>
      ${ranking.length ? `<p class="suave" style="margin-bottom:20px">${ranking.length >= 15 ? '¡Buena variedad! Cuantos más alimentos distintos, más variedad de micros.' : 'Variar alimentos te da más variedad de micronutrientes. Prueba a cambiar alguno la semana que viene.'}</p>` : ''}`,
  });
}

function vistaDia(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) { location.hash = '#/registro'; return; }
  const hoy = fechaISO();
  const [a, mm, d] = fecha.split('-').map(Number);
  const titulo = new Date(a, mm - 1, d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const delDia = estado.comidas.filter(c => c.fecha === fecha).sort((x, y) => x.ts - y.ts);
  const planes = planesDe(fecha);
  const esFuturo = fecha > hoy;
  // En días futuros las barras muestran lo planeado; en el resto, lo comido.
  const total = sumar((esFuturo ? planes : delDia).flatMap(c => c.items || []));
  const o = calcularObjetivos(estado.perfil);

  const seccionPlanes = fecha >= hoy ? `
      <div class="seccion-titulo">Planeado <small>${planes.length}</small></div>
      <div class="tarjeta tarjeta-plan">
        ${planes.length ? planes.map(filaPlan).join('') : '<div class="suave">Aún no hay nada planeado para este día.</div>'}
        <div class="botones-grandes" style="margin-top:12px">
          <button class="boton-grande salado" data-accion="ir" data-ruta="#/planear/${fecha}/salado">Planear<span>salado</span></button>
          <button class="boton-grande dulce" data-accion="ir" data-ruta="#/planear/${fecha}/dulce">Planear<span>dulce</span></button>
        </div>
        <button class="boton-fuera" data-accion="planear-fuera" data-valor="${fecha}">${ICONOS.fuera} Comeré fuera</button>
      </div>` : '';

  // Con más de una foto, se elige cuál se ve en el calendario.
  const conFoto = delDia.filter(c => c.foto);
  const portada = conFoto.find(c => c.portada) || conFoto[0];
  const seccionPortada = conFoto.length < 2 ? '' : `
      <div class="seccion-titulo">Foto del calendario</div>
      <div class="tarjeta">
        <div class="suave" style="margin-bottom:8px">¿Cuál quieres mostrar en la vista previa de este día?</div>
        <div class="portadas">${conFoto.map(c => `<button class="${c === portada ? 'activa' : ''}" data-accion="portada" data-id="${c.id}" aria-pressed="${c === portada}">
          <img src="${c.foto}" alt=""><span>${NOMBRE_MOMENTO[c.momento] || c.momento}</span></button>`).join('')}</div>
      </div>`;

  const seccionComidas = esFuturo ? '' : `
      <div class="seccion-titulo">Comidas <small>${delDia.length}</small></div>
      <div class="tarjeta detalle-dia">${delDia.length ? delDia.map(c => filaComida(c, delDia)).join('') : '<div class="vacio">Este día no registraste nada.</div>'}</div>`;

  pintar({
    titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1), volver: true, pestana: 'registro',
    contenido: `
      ${esFuturo ? '<p class="suave" style="margin-top:0">Lo que planees aquí aparecerá ese día en Inicio para que confirmes si lo cumpliste.</p>' : ''}
      <div class="tarjeta">
        ${esFuturo ? '<div class="suave" style="margin-bottom:4px">Total de lo planeado</div>' : ''}
        ${barraProgreso('Calorías', total.kcal, o && o.kcal, 'var(--color-kcal)', 'kcal')}
        ${barraProgreso('Proteína', total.proteina, o && o.proteina, 'var(--color-proteina)')}
        ${barraProgreso('Carbos', total.carbos, o && o.carbos, 'var(--color-carbos)')}
        ${barraProgreso('Grasas', total.grasas, o && o.grasas, 'var(--color-grasas)')}
        ${esFuturo ? '' : barraProgreso('💧 Agua', aguaDe(fecha), objetivoAgua(), 'var(--color-agua)', 'ml')}
      </div>
      ${seccionPlanes}
      ${seccionComidas}
      ${seccionPortada}`,
  });
}

// =========================================================
// AJUSTES
// =========================================================
function vistaAjustes() {
  const tema = localStorage.getItem('tema') || 'sistema';
  const ag = estado.ajustesAgua;
  const horas = (sel) => Array.from({ length: 18 }, (_, i) => i + 6)
    .map(h => `<option value="${h}" ${h === sel ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
  pintar({
    titulo: 'Ajustes', volver: true, pestana: 'mas',
    contenido: `
      <div class="seccion-titulo">Apariencia</div>
      <div class="tarjeta">
        <div class="pestanas" style="margin:0">
          ${[['claro', 'Claro'], ['oscuro', 'Oscuro'], ['sistema', 'Sistema']].map(([v, n]) =>
            `<button class="${tema === v ? 'activa' : ''}" data-accion="tema" data-valor="${v}">${n}</button>`).join('')}
        </div>
        <p class="suave" style="margin-bottom:0">"Sistema" sigue el modo claro u oscuro de tu móvil u ordenador.</p>
      </div>

      <div class="seccion-titulo">Agua</div>
      <form id="form-agua" class="tarjeta">
        <div class="campo"><label>Objetivo diario (ml)</label>
          <input type="number" inputmode="numeric" min="0" step="50" name="objetivoManual" value="${ag.objetivoManual || ''}" placeholder="Automático: ${objetivoAgua()} ml">
          <div class="suave" style="margin-top:4px">Déjalo vacío para usar el cálculo automático (provisional: 35 ml por kg de peso, +500 ml si tomas creatina; se explica en Perfil y fórmulas).</div></div>
        <div class="seccion-titulo" style="margin-top:4px">Recordatorios</div>
        <div class="tres-campos">
          <div class="campo"><label>Desde</label><select name="desde">${horas(ag.desde)}</select></div>
          <div class="campo"><label>Hasta</label><select name="hasta">${horas(ag.hasta)}</select></div>
          <div class="campo"><label>Cada</label><select name="cada">
            ${[[0.25, '15 min'], [0.5, '30 min'], [1, '1 h'], [1.5, '1 h 30'], [2, '2 h'], [3, '3 h']].map(([v, n]) => `<option value="${v}" ${v === ag.cada ? 'selected' : ''}>${n}</option>`).join('')}
          </select></div>
        </div>
        <div class="campo"><label class="interruptor"><input type="checkbox" name="notificaciones" ${ag.notificaciones ? 'checked' : ''}> Avisarme con notificaciones</label>
          <div class="suave" style="margin-top:4px">${estadoNotificaciones()}</div></div>
        <button class="btn bloque" type="submit">Guardar</button>
        <button class="btn bloque secundario" type="button" data-accion="probar-aviso" style="margin-top:10px">Probar un aviso ahora</button>
        <details class="info" style="margin-top:10px"><summary>¿Y si la app está cerrada?</summary>
          <p class="suave">Las notificaciones funcionan mientras la app está abierta o recién minimizada. Si la cierras del todo, el móvil no la deja avisarte.</p>
          <p class="suave">Si quieres avisos aunque la app esté cerrada, puedes añadirlos al calendario de tu móvil:</p>
          <button class="btn bloque secundario" type="button" data-accion="recordatorios">Añadir recordatorios a mi calendario</button>
        </details>
      </form>

      <div class="seccion-titulo">Advertencias</div>
      <div class="tarjeta suave">Aquí podrás desactivar todas las advertencias. Llega en la Fase 3.</div>`,
  });
}

async function guardarAjustesAgua(form) {
  const f = new FormData(form);
  const desde = Number(f.get('desde')), hasta = Number(f.get('hasta'));
  if (hasta <= desde) { toast('"Hasta" debe ser más tarde que "Desde"'); return; }
  const notificaciones = !!f.get('notificaciones');
  if (notificaciones && 'Notification' in window && Notification.permission === 'default') {
    await Notification.requestPermission();
  }
  estado.ajustesAgua = {
    id: 'agua', objetivoManual: Math.max(0, Number(f.get('objetivoManual')) || 0),
    desde, hasta, cada: Number(f.get('cada')), notificaciones,
  };
  await db.guardar('ajustes', estado.ajustesAgua);
  toast('Guardado');
  enrutar();
}

// ---------- Avisos de agua con notificaciones ----------
function puedeNotificar() {
  return 'Notification' in window && Notification.permission === 'granted';
}

function estadoNotificaciones() {
  if (!('Notification' in window)) {
    return 'Este navegador no permite notificaciones. En iPhone, primero añade la app a tu pantalla de inicio (Compartir → "Añadir a pantalla de inicio") y ábrela desde ahí. Mientras tanto, verás los avisos como mensajes flotantes dentro de la app.';
  }
  if (Notification.permission === 'denied') {
    return 'Has bloqueado las notificaciones. Puedes permitirlas en los ajustes de tu móvil o navegador. Mientras tanto, verás los avisos dentro de la app.';
  }
  if (Notification.permission === 'granted') return 'Notificaciones permitidas ✓';
  return 'Al guardar, tu móvil te pedirá permiso para mostrar notificaciones.';
}

async function mostrarAvisoAgua(prueba = false) {
  const hoy = fechaISO();
  const cuerpo = `Llevas ${aguaDe(hoy)} de ${objetivoAgua()} ml hoy.`;
  if (document.visibilityState === 'visible' && !prueba) {
    toast('💧 Hora de beber agua', '+1 vaso', () => sumarAgua(VASO_ML));
    return;
  }
  if (puedeNotificar()) {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    const opciones = { body: cuerpo, tag: 'agua', icon: 'iconos/icono-192.png', badge: 'iconos/icono-192.png' };
    if (reg) reg.showNotification('💧 Hora de beber agua', opciones);
    else new Notification('💧 Hora de beber agua', opciones);
  } else {
    toast('💧 Hora de beber agua', '+1 vaso', () => sumarAgua(VASO_ML));
  }
}

function comprobarAvisoAgua() {
  const ag = estado.ajustesAgua;
  if (!ag || !ag.notificaciones) return;
  const ahora = new Date();
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  const ini = ag.desde * 60, fin = ag.hasta * 60, paso = Math.max(15, ag.cada * 60);
  if (min < ini || min > fin) return;
  const turno = ini + Math.floor((min - ini) / paso) * paso;
  if (min - turno > 5) return; // solo en los 5 minutos siguientes a cada hora de aviso
  const clave = fechaISO() + '-' + turno;
  if (localStorage.getItem('ultimoAvisoAgua') === clave) return;
  localStorage.setItem('ultimoAvisoAgua', clave);
  if (aguaDe(fechaISO()) >= objetivoAgua()) return; // objetivo cumplido: no molestar
  mostrarAvisoAgua();
}

// =========================================================
// Pantallas de fases siguientes
// =========================================================
function vistaPendiente(titulo, pestana, texto) {
  pintar({ titulo, pestana, contenido: `<div class="tarjeta vacio">${texto}</div>` });
}

// =========================================================
// Navegación
// =========================================================
function enrutar() {
  const partes = location.hash.replace(/^#\/?/, '').split('/');
  const [ruta, a, b] = partes;
  if (!['armar', 'planear', 'confirmar', 'ingredientes', 'usar'].includes(ruta)) plato = null;
  if (!['receta-editar', 'ingredientes'].includes(ruta)) estado.recetaBorrador = null;
  switch (ruta) {
    case 'cocina': return vistaCocina();
    case 'alimento': return vistaAlimento(a);
    case 'armar':
      prepararPlato(a === 'dulce' ? 'dulce' : 'salado', b);
      return vistaArmar();
    case 'planear': // #/planear/<fecha>/<salado|dulce>
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a || '') || a < fechaISO()) { location.hash = '#/registro'; return; }
      prepararPlato(b === 'dulce' ? 'dulce' : 'salado', null, { planFecha: a });
      return vistaArmar();
    case 'confirmar': { // #/confirmar/<id del plan de hoy>
      const p = estado.planes.find(x => x.id === a);
      if (!p) { location.hash = '#/inicio'; return; }
      prepararPlato(p.grupo, p.momento, { desdePlan: p });
      return vistaArmar();
    }
    case 'recetas': return vistaRecetas();
    case 'receta': return vistaReceta(a);
    case 'receta-editar': return vistaEditarReceta(a);
    case 'ingredientes': { // ingredientes de la receta que se está editando
      const b = estado.recetaBorrador;
      if (!b) { location.replace('#/recetas'); return; }
      prepararPlato(b.grupo, null, { recetaBorrador: b });
      return vistaArmar();
    }
    case 'usar': { // #/usar/<id de receta>
      const rec = recetaPorId(a);
      if (!rec) { location.replace('#/recetas'); return; }
      prepararPlato(rec.grupo === 'dulce' ? 'dulce' : 'salado', null, { desdeReceta: rec });
      return vistaArmar();
    }
    case 'compra': return vistaCompra();
    case 'copia': return vistaCopia();
    case 'tutoriales': return vistaTutoriales();
    case 'registro': return vistaRegistro();
    case 'analisis': return vistaAnalisis();
    case 'dia': return vistaDia(a);
    case 'ajustes': return vistaAjustes();
    case 'mas': return vistaMas();
    case 'perfil': return vistaPerfil();
    default: return vistaInicio();
  }
}

// =========================================================
// Eventos (un único escuchador para toda la app)
// =========================================================
// ---------- Barra inferior deslizable ----------
// Se pone el dedo (o el ratón) en la barra y se desliza: la pestaña bajo el dedo se resalta,
// y al soltar se abre esa pestaña. Un toque normal sigue funcionando igual.
let arrastreNav = null;
function pestanaBajo(x, y) {
  const el = document.elementFromPoint(x, y);
  return el && el.closest('.barra-nav a');
}
// Burbuja de cristal que sigue al dedo (imita el efecto de iOS). Se coloca sobre una pestaña o en una posición x.
function colocarBurbuja(barra, pestana, x) {
  const burbuja = barra.querySelector('.burbuja-nav');
  const caja = barra.getBoundingClientRect();
  const ancho = barra.querySelector('a').offsetWidth;
  burbuja.style.width = ancho + 'px';
  const centro = pestana ? pestana.offsetLeft + ancho / 2 : x - caja.left;
  const izq = Math.max(4, Math.min(barra.clientWidth - ancho - 4, centro - ancho / 2));
  burbuja.style.translate = izq + 'px 0';
}
document.addEventListener('pointerdown', (e) => {
  const barra = e.target.closest('.barra-nav');
  if (!barra || (e.pointerType === 'mouse' && e.button !== 0)) return;
  arrastreNav = { barra, x0: e.clientX, movido: false, original: barra.querySelector('a.activa') };
});
document.addEventListener('pointermove', (e) => {
  if (!arrastreNav) return;
  if (!arrastreNav.movido && Math.abs(e.clientX - arrastreNav.x0) > 8) {
    arrastreNav.movido = true;
    colocarBurbuja(arrastreNav.barra, arrastreNav.original); // sale de la pestaña actual
    void arrastreNav.barra.offsetWidth; // fija esa posición antes de activar la animación
    arrastreNav.barra.classList.add('arrastrando');
  }
  if (!arrastreNav.movido) return;
  colocarBurbuja(arrastreNav.barra, null, e.clientX);
  const a = pestanaBajo(e.clientX, e.clientY);
  if (!a) return;
  arrastreNav.barra.querySelectorAll('a').forEach(x => x.classList.toggle('activa', x === a));
});
function terminarArrastreNav(e, cancelado) {
  if (!arrastreNav) return;
  const { movido, barra, original } = arrastreNav;
  arrastreNav = null;
  if (!movido) return; // fue un toque: lo gestiona el enlace normal
  const a = !cancelado && pestanaBajo(e.clientX, e.clientY);
  if (a) {
    ignorarClick = true;
    setTimeout(() => { ignorarClick = false; }, 300);
  } else {
    barra.querySelectorAll('a').forEach(x => x.classList.toggle('activa', x === original));
  }
  // La burbuja se posa en la pestaña y después se abre.
  if (a || original) colocarBurbuja(barra, a || original);
  barra.classList.add('soltando');
  setTimeout(() => {
    barra.classList.remove('arrastrando', 'soltando');
    if (a) location.hash = a.getAttribute('href');
  }, 200);
}
document.addEventListener('pointerup', (e) => terminarArrastreNav(e, false));
document.addEventListener('pointercancel', (e) => terminarArrastreNav(e, true));

// ---------- Deslizar a la izquierda para mostrar la papelera ----------
let deslizando = null;
let ignorarClick = false;
function cerrarDeslizables(excepto) {
  document.querySelectorAll('.contenido-deslizable.abierto').forEach(o => {
    if (o !== excepto) { o.classList.remove('abierto'); o.style.transform = ''; }
  });
}
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('.contenido-deslizable');
  if (!e.target.closest('.papelera')) cerrarDeslizables(c);
  if (!c) return;
  deslizando = { el: c, x0: e.clientX, y0: e.clientY, dx: 0, activo: false, base: c.classList.contains('abierto') ? -80 : 0 };
});
document.addEventListener('pointermove', (e) => {
  if (!deslizando) return;
  const dx = e.clientX - deslizando.x0, dy = e.clientY - deslizando.y0;
  if (!deslizando.activo) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) deslizando.activo = true;
    else { if (Math.abs(dy) > 10) deslizando = null; return; }
  }
  deslizando.dx = dx;
  const pos = Math.min(0, Math.max(-100, deslizando.base + dx));
  deslizando.el.style.transition = 'none';
  deslizando.el.style.transform = `translateX(${pos}px)`;
});
function terminarDeslizar() {
  if (!deslizando) return;
  const { el, activo, base, dx } = deslizando;
  deslizando = null;
  if (!activo) return;
  ignorarClick = true;
  setTimeout(() => { ignorarClick = false; }, 300);
  el.style.transition = '';
  const abierto = base + dx < -40;
  el.classList.toggle('abierto', abierto);
  el.style.transform = abierto ? 'translateX(-80px)' : '';
}
document.addEventListener('pointerup', terminarDeslizar);
document.addEventListener('pointercancel', terminarDeslizar);

document.addEventListener('click', async (e) => {
  if (ignorarClick) { e.preventDefault(); e.stopPropagation(); return; }
  const abierto = e.target.closest('.contenido-deslizable.abierto');
  if (abierto) { cerrarDeslizables(); e.preventDefault(); return; }
  const el = e.target.closest('[data-accion]');
  if (!el || el.tagName === 'INPUT') return;
  const { accion, id, valor, ruta } = el.dataset;

  switch (accion) {
    case 'ir': location.hash = ruta; break;
    case 'volver': history.length > 1 ? history.back() : (location.hash = '#/inicio'); break;
    case 'elegir':
      if (e.target.closest('button')) return; // los botones internos tienen su propia acción
      if (plato.items.has(id)) plato.items.delete(id);
      else plato.items.set(id, alimentoPorId(id).racion);
      enrutar(); break;
    case 'cantidad':
      e.stopPropagation();
      plato.items.set(id, Number(valor)); enrutar(); break;
    case 'momento': plato.momento = valor; enrutar(); break;
    case 'vista': plato.vista = valor; enrutar(); break;
    case 'orden': plato.orden = valor; enrutar(); break;
    case 'info-real': infoComidaReal(); break;
    case 'guardar-plato': guardarPlato(); break;
    case 'a-cocina': {
      e.stopPropagation();
      const a = alimentoPorId(id);
      a.enCocina = true;
      await db.guardar('alimentos', a);
      toast(`${a.nombre} añadido a tu cocina`);
      enrutar(); break;
    }
    case 'quitar-cocina': {
      const a = alimentoPorId(id);
      a.enCocina = false;
      a.habitual = true; // sigue saliendo en "Tus productos" de la lista de la compra
      await db.guardar('alimentos', a);
      enrutar();
      toast(`${a.nombre} quitado de tu cocina`, 'Deshacer', async () => {
        a.enCocina = true;
        await db.guardar('alimentos', a);
        enrutar();
      });
      break;
    }
    case 'fuera': heComidoFuera(); break;
    case 'agua': sumarAgua(Number(valor)); break;
    case 'consejos-agua': mostrarConsejosAgua(); break;
    case 'recordatorios': descargarRecordatoriosAgua(); break;
    case 'probar-aviso':
      if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
      mostrarAvisoAgua(true);
      enrutar(); break;
    case 'tema':
      localStorage.setItem('tema', valor);
      document.documentElement.dataset.tema = valor;
      window.colorBarraEstado(); // definida en index.html
      enrutar(); break;
    case 'planear-fuera': planearFuera(valor); break;
    case 'plan-si': cumplirPlan(id); break;
    case 'plan-descartar': await borrarPlan(id); toast('Plan descartado'); enrutar(); break;
    case 'plan-borrar': {
      const resp = await preguntar('¿Borrar este plan?', '<p>Se quitará de lo planeado para ese día.</p>',
        [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Borrar', clase: 'peligro' }]);
      if (resp === 1) { await borrarPlan(id); enrutar(); }
      break;
    }
    case 'consejos':
      estado.ocultarConsejos = !estado.ocultarConsejos;
      await db.guardar('ajustes', { id: 'preferencias', ocultarConsejos: estado.ocultarConsejos });
      enrutar(); break;
    case 'info-real-form': infoHonestidad(); break;
    case 'quitar-foto': {
      $('#form-alimento [name="foto"]').value = '';
      $('#vista-foto').innerHTML = `<div class="hueco">${ICONOS.camara}</div>`;
      break;
    }
    case 'pestana-cocina': estado.cocinaPestana = valor; enrutar(); break;
    // ---- Recetas ----
    case 'pestana-recetas': estado.recetasPestana = valor; enrutar(); break;
    case 'semana': estado.semanaAnalisis = Math.min(0, (estado.semanaAnalisis || 0) + Number(valor)); enrutar(); break;
    case 'copiar-receta': copiarReceta(id); break;
    case 'borrar-receta': {
      const resp = await preguntar('¿Borrar esta receta?', '<p>Desaparecerá de "Mis recetas". Las comidas que ya registraste con ella no se tocan.</p>',
        [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Borrar', clase: 'peligro' }]);
      if (resp === 1) {
        await db.borrar('recetas', id);
        estado.recetas = estado.recetas.filter(x => x.id !== id);
        location.replace('#/recetas');
      }
      break;
    }
    case 'quitar-foto-receta':
      if (estado.recetaBorrador) { estado.recetaBorrador.foto = null; enrutar(); }
      break;
    case 'compra-receta': {
      const rec = recetaPorId(id);
      const n = await anadirACompra((rec.items || []).map(i => i.id).filter(x => alimentoPorId(x) && !alimentoPorId(x).enCocina));
      toast(n ? `${n} añadido${n > 1 ? 's' : ''} a la lista de la compra` : 'Ya estaba todo en la lista', 'Ver lista', () => { location.hash = '#/compra'; });
      break;
    }
    // ---- Lista de la compra ----
    case 'compra-marcar': marcarCompra(id); break;
    case 'compra-abrir':
      if (estado.compraBusqueda) { estado.compraBusqueda = ''; estado.compraAbierta = false; }
      else estado.compraAbierta = !estado.compraAbierta;
      enrutar(); break;
    case 'compra-anadir':
      await anadirACompra([id]);
      estado.compraBusqueda = '';
      enrutar();
      toast('Añadido a la lista'); break;
    case 'compra-crear':
      estado.nombreNuevo = estado.compraBusqueda.trim();
      estado.compraBusqueda = '';
      location.hash = '#/alimento/nuevo'; break;
    case 'compra-super': elegirSuper(id); break;
    case 'portada': {
      const { fecha } = estado.comidas.find(c => c.id === id);
      for (const c of estado.comidas.filter(c => c.fecha === fecha && !!c.portada !== (c.id === id))) {
        c.portada = c.id === id;
        await db.guardar('comidas', c);
      }
      enrutar(); break;
    }
    case 'compra-borrar':
      estado.compra = estado.compra.filter(x => x.id !== id);
      await guardarCompra(); enrutar(); break;
    case 'compra-limpiar':
      estado.compra = estado.compra.filter(x => !x.hecho);
      await guardarCompra(); enrutar(); break;
    case 'compra-planes': {
      const n = await anadirACompra(faltanParaPlanes());
      toast(`${n} añadido${n === 1 ? '' : 's'} a la lista`);
      enrutar(); break;
    }
    // ---- Copia de seguridad ----
    case 'exportar': exportarCopia(); break;
    case 'borrar-comida': {
      const resp = await preguntar('¿Borrar esta comida?', '<p>Se quitará del registro de hoy.</p>',
        [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Borrar', clase: 'peligro' }]);
      if (resp === 1) {
        await db.borrar('comidas', id);
        estado.comidas = estado.comidas.filter(c => c.id !== id);
        enrutar();
      }
      break;
    }
    case 'borrar-alimento': {
      const form = $('#form-alimento');
      const resp = await preguntar('¿Borrar este alimento?', '<p>Desaparecerá de tu cocina.</p>',
        [{ texto: 'Cancelar', clase: 'secundario' }, { texto: 'Borrar', clase: 'peligro' }]);
      if (resp === 1) {
        await db.borrar('alimentos', form.dataset.id);
        estado.alimentos = estado.alimentos.filter(a => a.id !== form.dataset.id);
        history.back();
      }
      break;
    }
  }
});

// Guardar qué desplegables están abiertos al armar el plato
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (!plato || !d.dataset || !d.dataset.col) return;
  if (d.open) plato.abiertos.add(d.dataset.col); else plato.abiertos.delete(d.dataset.col);
}, true);

// Reduce la foto a una miniatura ligera (unos 30-50 KB) para no llenar el móvil.
async function comprimirFoto(archivo, maximo = 480, calidad = 0.72) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, maximo / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala);
    lienzo.height = Math.round(img.height * escala);
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', calidad);
  } finally {
    URL.revokeObjectURL(url);
  }
}

document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.accion === 'foto-comida' && el.files && el.files[0]) {
    const c = estado.comidas.find(x => x.id === el.dataset.id);
    try {
      c.foto = await comprimirFoto(el.files[0], 400, 0.65);
      await db.guardar('comidas', c);
      enrutar();
      if (estado.comidas.filter(x => x.fecha === c.fecha && x.foto).length > 1 && !location.hash.startsWith('#/dia/')) {
        toast('Hay varias fotos ese día', 'Elegir portada', () => { location.hash = '#/dia/' + c.fecha; });
      }
    } catch {
      toast('No se pudo leer la foto');
    }
    return;
  }
  if (el.dataset.accion === 'foto' && el.files && el.files[0]) {
    try {
      const foto = await comprimirFoto(el.files[0]);
      $('#form-alimento [name="foto"]').value = foto;
      $('#vista-foto').innerHTML = `<img src="${foto}" alt="Foto del alimento">`;
    } catch {
      toast('No se pudo leer la foto');
    }
    return;
  }
  if (el.dataset.accion === 'foto-receta' && el.files && el.files[0]) {
    try {
      estado.recetaBorrador.foto = await comprimirFoto(el.files[0], 480, 0.7);
      enrutar();
    } catch {
      toast('No se pudo leer la foto');
    }
    return;
  }
  if (el.dataset.accion === 'importar' && el.files && el.files[0]) {
    await importarCopia(el.files[0]);
    el.value = '';
    return;
  }
  if (el.dataset.campo && estado.recetaBorrador) { estado.recetaBorrador[el.dataset.campo] = el.value; return; }
  if (el.dataset.accion === 'solo-real') { plato.soloReal = el.checked; enrutar(); }
  if (el.dataset.accion === 'cantidad-manual') {
    const v = parseFloat(String(el.value).replace(',', '.'));
    plato.items.set(el.dataset.id, v > 0 ? v : 0);
    enrutar();
  }
});

document.addEventListener('input', (e) => {
  // Lo que se escribe en el formulario de receta se guarda en el borrador (para no perderlo al elegir ingredientes).
  if (e.target.dataset.campo && estado.recetaBorrador) {
    estado.recetaBorrador[e.target.dataset.campo] = e.target.value;
    return;
  }
  if (e.target.dataset.accion === 'buscar-compra') {
    estado.compraBusqueda = e.target.value;
    const pos = e.target.selectionStart;
    vistaCompra();
    const nuevo = document.querySelector('[data-accion="buscar-compra"]');
    nuevo.focus(); nuevo.setSelectionRange(pos, pos);
  }
  if (e.target.dataset.accion === 'buscar-cocina') {
    estado.cocinaBusqueda = e.target.value;
    const pos = e.target.selectionStart;
    vistaCocina();
    const nuevo = document.querySelector('[data-accion="buscar-cocina"]');
    nuevo.focus(); nuevo.setSelectionRange(pos, pos);
  }
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'form-alimento') guardarAlimento(e.target);
  if (e.target.id === 'form-perfil') guardarPerfil(e.target);
  if (e.target.id === 'form-agua') guardarAjustesAgua(e.target);
  if (e.target.id === 'form-receta') guardarReceta();
  if (e.target.id === 'form-compra') document.activeElement.blur(); // "Buscar" del teclado: solo lo cierra
});

window.addEventListener('hashchange', enrutar);

// =========================================================
// Arranque
// =========================================================
cargar().then(() => {
  if (!location.hash) location.hash = '#/inicio';
  enrutar();
  comprobarAvisoAgua();
  setInterval(comprobarAvisoAgua, 30000);
}).catch(err => {
  $('#app').innerHTML = `<div class="vacio">No se pudieron cargar los datos: ${esc(err.message)}</div>`;
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
