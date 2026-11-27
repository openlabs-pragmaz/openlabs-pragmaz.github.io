import { el, campo, selector, conBoton, errorEn, errorCampo, mensajeError, avisar, formatoFecha } from '../ui.js?v=202611271435';
import { actualizarEstado } from '../datos.js?v=202611271435';

// Timeline de estados de la iniciativa (desde el 27 nov 2026): los estados de su herramienta en orden,
// con la fecha en que llegó a cada uno. Es lo principal de la ficha; los puntos de guardado del
// programa quedan abajo, plegados.
//   historial: de historialEstados(), del más viejo al más nuevo; null si no se pudo cargar.
//   nombres: usuario_id → nombre del equipo, para decir quién cambió el estado.
// Lo anterior al 27 nov está reconstruido: "registro" (al registrarse), "avance" (indicado en un
// Avance; no siempre es lo que quedó validado) y "actual" (el estado de hoy, sin fecha conocida).
//   operador: admin o facilitador; ve "Actualizar estado" (cambia el estado y deja una nota opcional).
export function seccionEstados(ini, cat, historial, nombres = new Map(), { operador = false, recargar = () => {} } = {}) {
  const titulo = el('h2', { id: 'estados-titulo', text: 'Estados' });
  const accion = operador && ini.track_id && ini.activa ? formularioActualizar(ini, cat, recargar) : null;
  const seccion = (...hijos) => el('section', { class: 'tarjeta estados', 'aria-labelledby': 'estados-titulo' },
    accion ? el('div', { class: 'estados__cabecera' }, hijos[0], accion.boton) : hijos[0],
    accion?.formulario ?? null, ...hijos.slice(1));
  if (!ini.track_id) {
    return seccion(titulo, el('p', { class: 'texto-secundario', text: 'Sin herramienta asignada: los estados aparecen al asignarla.' }));
  }
  if (!historial) {
    return seccion(titulo, el('p', { class: 'mensaje mensaje--error', role: 'alert', text: 'No se pudo cargar el historial de estados. Vuelve a abrir la ficha en un momento.' }));
  }

  // Estados de su herramienta, en orden. Uno desactivado solo aparece si la iniciativa está en él.
  const estados = cat.estados
    .filter((e) => e.track_id === ini.track_id && (e.activo || e.id === ini.estado_id))
    .sort((a, b) => a.orden - b.orden);
  const actual = estados.find((e) => e.id === ini.estado_id);
  // Para cada estado, la última vez que llegó a él.
  const ultimo = new Map();
  for (const h of historial) ultimo.set(h.estado_id, h);

  const pasos = estados.map((e, i) => {
    const h = ultimo.get(e.id);
    const alcanzado = actual && e.orden <= actual.orden;
    const clase = e.id === ini.estado_id ? 'actual' : alcanzado ? 'hecho' : 'pendiente';
    const siguienteAlcanzado = estados[i + 1] && actual && estados[i + 1].orden <= actual.orden;
    return el('li', { class: `linea__paso linea__paso--${clase === 'pendiente' ? 'pendiente' : 'hecho'}${siguienteAlcanzado ? ' linea__paso--tramo' : ''}${clase === 'actual' ? ' linea__paso--actual' : ''}`,
      'aria-current': clase === 'actual' ? 'step' : null },
    el('div', { class: 'linea__punto' },
      el('span', { class: 'linea__marca', 'aria-hidden': 'true' }),
      el('span', { class: 'linea__texto' },
        el('span', { class: 'linea__nombre', text: e.nombre }),
        el('span', { class: 'linea__estado', text: textoPaso(h, clase, alcanzado) }))));
  });

  const cambios = [...historial].reverse();
  return seccion(
    titulo,
    el('ol', { class: pasos.length > 5 ? 'linea linea--muchos' : 'linea' }, pasos),
    cambios.length
      ? el('details', { class: 'desplegable' },
          el('summary', { text: cambios.length === 1 ? 'Ver el cambio' : `Ver los ${cambios.length} cambios` }),
          el('ol', { class: 'estados__cambios' }, cambios.map((h) => el('li', {},
            el('span', { class: 'estados__fecha', text: h.cambiado_en ? formatoFecha(h.cambiado_en, { conHora: h.origen === 'cambio' }) : 'Sin fecha' }),
            el('span', {}, cat.estados.find((x) => x.id === h.estado_id)?.nombre ?? 'Sin estado'),
            el('span', { class: 'texto-secundario', text: origenTexto(h, nombres, h.id === historial[0]?.id) })))))
      : null);
}

// "Actualizar estado": abre un formulario corto con el estado nuevo y una nota opcional que queda
// en "Notas del equipo", ligada a ese cambio. Con la marca de MVP Day la base no deja cambiarlo.
function formularioActualizar(ini, cat, recargar) {
  const estados = cat.estados
    .filter((e) => e.track_id === ini.track_id && e.activo && e.id !== ini.estado_id)
    .sort((a, b) => a.orden - b.orden);
  const boton = el('button', { type: 'button', class: 'boton boton--secundario', id: `estado-${ini.id}-abrir`, 'aria-expanded': 'false', 'aria-controls': `estado-${ini.id}-form` }, 'Actualizar estado');
  const nuevo = selector([{ valor: '', texto: 'Elige el estado nuevo' }, ...estados.map((e) => ({ valor: e.id, texto: e.nombre }))], '');
  const nota = el('textarea', { rows: 3, maxlength: 2000 });
  const guardar = el('button', { type: 'submit', class: 'boton boton--principal', id: `estado-${ini.id}-guardar` }, 'Guardar el estado');
  const cancelar = el('button', { type: 'button', class: 'boton boton--texto' }, 'Cancelar');
  const formulario = el('form', { class: 'estados__formulario', id: `estado-${ini.id}-form`, novalidate: true, hidden: true },
    el('div', { class: 'rejilla' },
      campo(`estado-${ini.id}-nuevo`, `Estado nuevo (hoy: ${ini.estado?.nombre ?? 'sin estado'})`, nuevo)),
    campo(`estado-${ini.id}-nota`, 'Nota (opcional)', nota, 'Por qué cambia o qué se revisó. Queda en "Notas del equipo" con tu nombre y la fecha.'),
    el('div', { class: 'acciones' }, guardar, cancelar));
  const abrir = (si) => {
    formulario.hidden = !si;
    boton.setAttribute('aria-expanded', String(si));
    if (si) nuevo.focus(); else { errorEn(formulario, null); boton.focus(); }
  };
  boton.addEventListener('click', () => abrir(formulario.hidden));
  cancelar.addEventListener('click', () => abrir(false));
  formulario.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEn(formulario, null);
    if (!nuevo.value) { errorCampo(nuevo, 'Elige el estado nuevo.'); return; }
    const nombre = estados.find((x) => String(x.id) === nuevo.value)?.nombre;
    try {
      await conBoton(guardar, 'Guardando…', () => actualizarEstado(ini.id, Number(nuevo.value), nota.value.trim()));
      avisar(`${ini.codigo} pasó a "${nombre}".`);
      recargar();
    } catch (err) {
      errorEn(formulario, mensajeError(err));
    }
  });
  return { boton, formulario };
}

function textoPaso(h, clase, alcanzado) {
  // El paso actual lo dice con palabras, no solo con el anillo y el color.
  const actual = clase === 'actual' ? 'Actual' : '';
  if (h?.cambiado_en) return [actual, formatoFecha(h.cambiado_en) + (h.origen === 'avance' ? ' · en un Avance' : '')].filter(Boolean).join(' · ');
  if (clase === 'actual') return 'Actual';
  return alcanzado ? 'Sin fecha' : '';
}

// primero: la primera fila del historial. Un "cambio" sin usuario ahí es la creación de la iniciativa
// (formulario o registro a mano, que se procesa sin sesión).
function origenTexto(h, nombres, primero = false) {
  if (h.origen === 'registro' || (primero && h.origen === 'cambio' && !h.cambiado_por)) return 'Al registrarse';
  if (h.origen === 'avance') return 'Indicado en un Avance';
  if (h.origen === 'actual') return 'Estado al 27 nov 2026 (no se guardó cuándo cambió)';
  return h.cambiado_por ? `Lo cambió ${nombres.get(h.cambiado_por) ?? 'alguien del equipo'}` : 'Cambio automático';
}
