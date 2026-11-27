import { el, campo, conBoton, errorEn, errorCampo, mensajeError, avisar, formatoFecha } from '../ui.js?v=202611271435';
import { agregarNota } from '../datos.js?v=202611271435';

// Notas del equipo (desde el 27 nov 2026): comentarios libres sobre la iniciativa, por ejemplo la
// revisión del Plan de presentación. Solo se agregan; no cambian el estado ni los puntos de guardado.
// Las escriben el admin y los facilitadores; las lee quien puede ver la iniciativa.
//   notas: de notasDe(), de la más nueva a la más vieja; null si no se pudieron cargar.
//   estados: catálogo, para decir a qué estado pasó cuando la nota se escribió al actualizarlo.
export function seccionNotas(ini, notas, { operador, recargar, estados = [] }) {
  const pasoA = (n) => estados.find((e) => e.id === n.estado_id)?.nombre;
  const titulo = el('h2', { id: 'notas-titulo', text: notas?.length ? `Notas del equipo (${notas.length})` : 'Notas del equipo' });
  const seccion = el('section', { class: 'tarjeta notas', 'aria-labelledby': 'notas-titulo' }, titulo);
  if (!notas) {
    seccion.append(el('p', { class: 'mensaje mensaje--error', role: 'alert', text: 'No se pudieron cargar las notas. Vuelve a abrir la ficha en un momento.' }));
    return seccion;
  }
  if (operador) seccion.append(formularioNota(ini, recargar));
  seccion.append(notas.length
    ? el('ol', { class: 'notas__lista' }, notas.map((n) => el('li', { class: 'notas__nota' },
        el('p', { class: 'notas__cabecera' }, `${formatoFecha(n.creado_en, { conHora: true })} · ${n.autor ?? 'Equipo'}`,
          pasoA(n) ? el('span', { class: 'insignia insignia--neutra notas__estado', text: `Pasó a «${pasoA(n)}»` }) : null),
        el('p', { class: 'texto-libre', text: n.texto }))))
    : el('p', { class: 'texto-secundario', text: 'Aún no hay notas.' }));
  return seccion;
}

function formularioNota(ini, recargar) {
  const texto = el('textarea', { rows: 3, maxlength: 2000 });
  const boton = el('button', { type: 'submit', id: `nota-${ini.id}-agregar`, class: 'boton boton--principal' }, 'Agregar nota');
  const formulario = el('form', { class: 'notas__formulario', novalidate: true },
    campo(`nota-${ini.id}-texto`, 'Nueva nota', texto, 'Queda con tu nombre y la fecha. No se puede editar ni borrar.'),
    el('div', { class: 'acciones' }, boton));
  formulario.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorEn(formulario, null);
    if (!texto.value.trim()) { errorCampo(texto, 'Escribe la nota.'); return; }
    try {
      await conBoton(boton, 'Guardando…', () => agregarNota(ini.id, texto.value.trim()));
      avisar(`Nota agregada a ${ini.codigo}.`);
      recargar();
    } catch (err) {
      errorEn(formulario, mensajeError(err));
    }
  });
  return formulario;
}
