import { el, pintar, campo, selector, conBoton, soltarBoton, errorEn, errorCampo, mensajeError, turnoActual, vigente } from '../ui.js?v=202611271435';
import { cargarCatalogos, registrarAMano, opcionesRegistro } from '../datos.js?v=202611271435';

// Registrar una iniciativa a mano (admin y facilitador; 27 nov 2026). Lo usa el equipo, no el
// participante: las preguntas hablan de la iniciativa y de sus personas en tercera persona, y solo se
// exige lo que la base necesita para no dejarla en revisión (el resto va al final, en "Más detalles (opcional)", a la vista).
// Envía las mismas claves y textos de opción que el formulario de Registro v3, y la base la procesa
// por el mismo camino (registrar_a_mano → registro_formulario → normalización v3). Los textos de las
// opciones deben ser idénticos a los del formulario de Google: la base los reconoce por su texto.
// La primera persona coordina (su correo identifica la iniciativa); individual o en equipo se deduce
// de cuántas personas hay.
// Las opciones de empresa y de origen de los datos (con nombres de las empresas y de sus sistemas) no
// van en este repositorio público: las entrega la base con opciones_registro() al abrir el formulario.
const NO_SEGURO = 'No estoy seguro(a)';
const GERENCIA_DIRECTO = 'Directamente en la dirección (sin gerencia)';
const JEFATURA_DIRECTO = 'Directamente en la gerencia (sin jefatura)';
const NO_APARECE = 'Mi área no aparece';
const MODALIDAD = { individual: 'Individual: la trabajaré solo(a)', equipo: 'En equipo: la trabajaré con otras personas' };
const ROLES = [
  'Constructor(a): arma el prototipo con Gemini o Claude',
  'Experto(a) del proceso: conoce la tarea y valida los resultados',
  'Datos: reúne y prepara la información',
  'Pruebas: prueba la solución y da retroalimentación',
  'Otro',
];
const SOLO_COORDINO = 'Solo coordino';
const TIPOS = ['Automatizar una tarea repetitiva', 'Análisis automático de información', 'Asistente de consulta',
  'Tablero de seguimiento', 'Pronóstico o estimación', 'Aplicación web o móvil', 'Aún no lo sé'];
const MEDIDAS = ['Tiempo', 'Costo', 'Errores o reprocesos', 'Días de demora', 'Aún no se mide'];
const MEDIDA_OTRA = '__otra__';
const FRECUENCIAS = ['Diaria', 'Semanal', 'Quincenal', 'Mensual', 'Ocasional'];
const TIPOS_DATOS = [
  'Pública (ya publicada: sitio web, comunicados, mercadeo publicado)',
  'Interna (procedimientos, manuales, reportes operativos)',
  'Simulada (datos de ejemplo o inventados para probar)',
  'Privada (identifica a personas: clientes, proveedores, colaboradores)',
  'Confidencial (costos, precios, márgenes, contratos, ventas por cliente)',
  'Restringida (finanzas no publicadas, estrategia, salarios, fórmulas)',
  'No estoy seguro(a)',
];
// Solo estos dos tipos piden la autorización de la jefatura (como en el formulario).
const PIDEN_AUTORIZACION = [TIPOS_DATOS[4], TIPOS_DATOS[5]];
const ENVIOS = ['Sí', 'No', 'No lo sé'];
// Se envían tal cual: la base las guarda como en el formulario de Google.
const AUTORIZACION = 'Declaro que mi jefe(a) inmediato(a) autorizó el uso de este tipo de información en el MVP o proyecto que registro en Open Labs, siempre con cuentas de la empresa y solo para este fin. Si el equipo usará información de otras áreas, la jefatura de esa área también lo autorizó.';
const DECLARACION = 'Declaro que usaré solo Gemini o Claude con mi cuenta de la empresa, que no ingresaré información privada sin anonimizar, que revisaré los resultados antes de usarlos y que reportaré a TI cualquier incidente. Si trabajo en equipo, compartí estas reglas con las personas de mi equipo.';
const MAX_PERSONAS = 6;
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const opciones = (lista, vacio) => [{ valor: '', texto: vacio }, ...lista.map((x) => ({ valor: x, texto: x }))];

// Opciones cortas a la vista (radios), en un fieldset que recibe el error y el foco.
let grupos = 0;
function radios(leyenda, lista, ayuda) {
  const nombre = `r-radio-${++grupos}`;
  const items = lista.map((o) => (typeof o === 'string' ? { valor: o, texto: o } : o));
  const grupo = el('fieldset', { class: 'grupo-opciones', id: nombre, tabindex: '-1' },
    el('legend', { text: leyenda }),
    ayuda ? el('p', { class: 'campo__ayuda', text: ayuda }) : null,
    el('div', { class: 'grupo-opciones__lista' }, items.map((o, i) => el('label', { class: 'opcion' },
      el('input', { type: 'radio', name: nombre, value: o.valor, id: `${nombre}-${i}` }), ' ', o.texto))));
  grupo.valor = () => grupo.querySelector('input:checked')?.value ?? '';
  return grupo;
}

export async function vistaRegistrar(contenedor) {
  const turno = turnoActual();
  const titulo = el('h1', { text: 'Registrar iniciativa' });
  const volver = el('a', { class: 'enlace volver', href: '#/registros' }, '← Volver a Registros');
  pintar(contenedor, volver, titulo, el('p', { class: 'cargando', text: 'Cargando…' }));
  let cat; let EMPRESAS; let ORIGENES;
  try {
    let op;
    [cat, op] = await Promise.all([cargarCatalogos(), opcionesRegistro()]);
    // empresas: { valor (texto exacto del formulario), texto, empresa (nombre corto), prefijo_region };
    // origenes: { valor, texto }.
    EMPRESAS = op.empresas;
    ORIGENES = op.origenes;
  } catch (e) {
    if (!vigente(turno)) return;
    pintar(contenedor, volver, titulo, el('p', { class: 'mensaje mensaje--error', role: 'alert', text: mensajeError(e) }));
    return;
  }
  if (!vigente(turno)) return;

  // Unidades del organigrama como las muestra el formulario: "código · nombre". La marca que solo
  // pregunta región (prefijo_region) ve únicamente esas unidades; las demás opciones de la misma
  // empresa no las ofrecen.
  const empresaId = (nombre) => cat.empresas.find((e) => e.nombre === nombre)?.id;
  const soloRegion = (e) => Boolean(e?.prefijo_region);
  const prefijos = EMPRESAS.map((x) => x.prefijo_region).filter(Boolean);
  const unidades = (empresa, nivel) => cat.areas
    .filter((a) => a.activo && a.codigo && a.nivel === nivel && a.empresa_id === empresaId(empresa.empresa)
      && (empresa.prefijo_region
        ? a.codigo.startsWith(empresa.prefijo_region)
        : !prefijos.some((p) => a.codigo.startsWith(p))))
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))
    .map((a) => `${a.codigo} · ${a.nombre}`);

  const texto = (tipo = 'text') => el('input', { type: tipo, autocomplete: 'off' });
  const parrafo = (filas = 3) => el('textarea', { rows: filas });

  // ---- La iniciativa
  const nombreIni = texto();
  const track = radios('Herramienta', cat.tracks.map((t) => t.nombre));
  const tipo = selector(opciones(TIPOS, 'Elige un tipo'), '');
  const situacion = parrafo(4);

  // ---- Personas
  const lista = el('ol', { class: 'registrar__personas' });
  const agregar = el('button', { type: 'button', class: 'boton boton--secundario', id: 'r-agregar-persona' }, 'Agregar otra persona');
  const personas = [];
  const equipoNombre = texto();
  const transversal = radios('¿El equipo incluye personas de otras áreas o de la otra empresa?', ['Sí', 'No']);
  const bloqueEquipo = el('div', { class: 'registrar__equipo' }, campo('r-equipo-nombre', 'Nombre del equipo', equipoNombre), transversal);
  const enEquipo = () => personas.length > 1;
  let contador = 0;
  const persona = () => {
    const n = ++contador;
    const p = {
      nombre: texto(), correo: texto('email'),
      rol: selector(opciones(ROLES, 'Elige un rol'), ''),
      etiqueta: el('p', { class: 'registrar__persona-titulo' }),
    };
    p.quitar = el('button', { type: 'button', class: 'boton-en-texto' }, 'Quitar');
    p.cRol = campo(`r-p${n}-rol`, 'Rol en el equipo', p.rol);
    p.nodo = el('li', { class: 'registrar__persona' },
      el('div', { class: 'registrar__persona-cabecera' }, p.etiqueta, p.quitar),
      el('div', { class: 'rejilla' },
        campo(`r-p${n}-nombre`, 'Nombre completo', p.nombre),
        campo(`r-p${n}-correo`, 'Correo de la empresa', p.correo),
        p.cRol));
    p.quitar.addEventListener('click', () => {
      personas.splice(personas.indexOf(p), 1);
      p.nodo.remove();
      ordenar();
      (personas.at(-1)?.nombre ?? agregar).focus();
    });
    personas.push(p);
    lista.append(p.nodo);
    ordenar();
    return p;
  };
  const ordenar = () => {
    personas.forEach((p, i) => {
      const coordina = i === 0;
      p.etiqueta.textContent = coordina ? 'Coordina' : `Integrante ${i}`;
      p.quitar.hidden = coordina;
      p.cRol.hidden = !enEquipo();
      const valor = p.rol.value;
      const roles = coordina ? [...ROLES, SOLO_COORDINO] : ROLES;
      p.rol.replaceChildren(...selector(opciones(roles, 'Elige un rol'), '').children);
      p.rol.value = roles.includes(valor) ? valor : '';
    });
    bloqueEquipo.hidden = !enEquipo();
    agregar.hidden = personas.length >= MAX_PERSONAS;
  };
  agregar.addEventListener('click', () => persona().nombre.focus());
  persona();

  // ---- Empresa y unidad (cambia con la empresa)
  const empresa = radios('Empresa', EMPRESAS);
  const direccion = selector([{ valor: '', texto: 'Elige primero la empresa' }], '');
  const gerencia = selector([{ valor: '', texto: 'Elige primero la empresa' }], '');
  const gerenciaOtra = texto();
  const jefatura = selector([{ valor: '', texto: 'Elige primero la empresa' }], '');
  const jefaturaOtra = texto();
  const jefaturaCorreo = texto('email');
  const cDireccion = campo('r-direccion', 'Dirección', direccion);
  const cGerencia = campo('r-gerencia', 'Gerencia', gerencia);
  const cGerenciaOtra = campo('r-gerencia-otra', 'Nombre de la gerencia', gerenciaOtra, 'Como la conocen en la empresa. Queda en revisión para asignarla.');
  const cJefatura = campo('r-jefatura', 'Jefatura', jefatura);
  const cJefaturaOtra = campo('r-jefatura-otra', 'Nombre de la jefatura', jefaturaOtra, 'Como la conocen en la empresa. Queda en revisión para asignarla.');

  // ---- Datos y medida
  const medida = selector([...opciones(MEDIDAS, 'Elige una opción'), { valor: MEDIDA_OTRA, texto: 'Otra (escríbela)' }], '');
  const medidaOtra = texto();
  const cMedidaOtra = campo('r-medida-otra', 'Cómo se mide', medidaOtra);
  const tiposDatos = TIPOS_DATOS.map((t, i) => ({ valor: t, caja: el('input', { type: 'checkbox', id: `r-tipos-${i}` }) }));
  const grupoTipos = el('fieldset', { class: 'grupo-casillas', id: 'r-tipos', tabindex: '-1' },
    el('legend', { text: '¿Qué tipos de información usa o usará?' }),
    tiposDatos.map((t) => el('div', { class: 'casilla' }, t.caja, el('label', { for: t.caja.id, text: t.valor }))));
  const autoriza = el('input', { type: 'checkbox', id: 'r-autoriza' });
  const cAutoriza = el('div', { class: 'casilla casilla--larga registrar__condicion' }, autoriza,
    el('label', { for: 'r-autoriza', text: 'Su jefatura autorizó usar información confidencial o restringida en esta iniciativa' }));
  const origen = radios('¿De dónde toma o tomará los datos?', ORIGENES);
  const envio = radios('¿Enviará información automáticamente fuera de su área (clientes, proveedores u otras personas)?', ENVIOS);
  const declara = el('input', { type: 'checkbox', id: 'r-declara' });

  // ---- Más detalles (opcionales)
  const resultado = parrafo();
  const usuario = texto();
  const valorAntes = texto();
  const frecuencia = selector(opciones(FRECUENCIAS, 'Elige una frecuencia'), '');
  const datos = parrafo();

  const llenar = (select, lista2) => {
    select.replaceChildren(...selector(lista2, '').children);
    select.value = '';
  };
  const empresaElegida = () => EMPRESAS.find((x) => x.valor === empresa.valor());
  const alCambiarNiveles = () => {
    cGerenciaOtra.hidden = cGerencia.hidden || gerencia.value !== NO_APARECE;
    cJefaturaOtra.hidden = cJefatura.hidden || jefatura.value !== NO_APARECE;
  };
  const alCambiarEmpresa = () => {
    const e = empresaElegida();
    if (!e) {
      for (const s of [direccion, gerencia, jefatura]) llenar(s, [{ valor: '', texto: 'Elige primero la empresa' }]);
    } else {
      llenar(direccion, opciones([...unidades(e, 'Dirección'), NO_SEGURO], soloRegion(e) ? 'Elige la región' : 'Elige la dirección'));
      llenar(gerencia, opciones([GERENCIA_DIRECTO, ...unidades(e, 'Gerencia'), NO_APARECE], 'Elige la gerencia'));
      llenar(jefatura, opciones([JEFATURA_DIRECTO, ...unidades(e, 'Jefatura'), NO_APARECE], 'Elige la jefatura'));
    }
    // La marca que solo pregunta región la guarda como Dirección, sin Gerencia ni Jefatura (como el formulario).
    const region = soloRegion(e);
    cDireccion.querySelector('label').textContent = region ? 'Región' : 'Dirección';
    cGerencia.hidden = region; cJefatura.hidden = region;
    alCambiarNiveles();
  };
  const alCambiarMedida = () => { cMedidaOtra.hidden = medida.value !== MEDIDA_OTRA; };
  const alCambiarTipos = () => {
    cAutoriza.hidden = !tiposDatos.some((t) => t.caja.checked && PIDEN_AUTORIZACION.includes(t.valor));
    if (cAutoriza.hidden) autoriza.checked = false;
  };
  empresa.addEventListener('change', alCambiarEmpresa);
  gerencia.addEventListener('change', alCambiarNiveles);
  jefatura.addEventListener('change', alCambiarNiveles);
  medida.addEventListener('change', alCambiarMedida);
  grupoTipos.addEventListener('change', alCambiarTipos);
  alCambiarEmpresa(); alCambiarMedida(); alCambiarTipos();

  const boton = el('button', { type: 'submit', class: 'boton boton--principal', id: 'r-guardar' }, 'Registrar iniciativa');
  const resumen = el('div', { class: 'mensaje mensaje--error registrar__resumen', role: 'alert', tabindex: '-1', hidden: true });
  const formulario = el('form', { class: 'formulario registrar', novalidate: true },
    resumen,
    el('h2', { text: 'La iniciativa' }),
    campo('r-nombre-ini', 'Nombre de la iniciativa', nombreIni),
    track,
    campo('r-tipo', 'Tipo de iniciativa', tipo),
    campo('r-situacion', '¿Qué problema resuelve y cómo?', situacion, 'Lo que contó la persona: la tarea de hoy y lo que cambia con la iniciativa.'),

    el('h2', { text: 'Personas' }),
    el('p', { class: 'texto-secundario', text: 'La primera persona coordina: con su correo se reconocen después sus Avances y Consultas. Agrega a las demás si trabajan en equipo (hasta 5 más).' }),
    lista,
    el('div', { class: 'acciones' }, agregar),
    bloqueEquipo,

    el('h2', { text: 'Empresa y unidad' }),
    empresa,
    el('div', { class: 'rejilla' }, cDireccion, cGerencia, cJefatura),
    cGerenciaOtra, cJefaturaOtra,
    campo('r-jefatura-correo', 'Correo de la jefatura directa de quien coordina', jefaturaCorreo),

    el('h2', { text: 'Datos y medida' }),
    el('div', { class: 'rejilla' }, campo('r-medida', '¿Cómo se mide hoy el problema?', medida), cMedidaOtra),
    grupoTipos,
    cAutoriza,
    origen,
    envio,
    el('div', { class: 'casilla casilla--larga' }, declara,
      el('label', { for: 'r-declara', text: 'Quien coordina conoce y acepta las reglas de uso de Gemini y Claude con la cuenta de la empresa (la declaración del formulario de Registro).' })),

    el('h2', { text: 'Más detalles (opcional)' }),
    campo('r-resultado', '¿Cómo imagina el resultado final?', resultado),
    campo('r-usuario', '¿Quién más usaría el resultado?', usuario),
    el('div', { class: 'rejilla' },
      campo('r-valor', '¿Cuánto es hoy?', valorAntes, 'Número, unidad y periodo; por ejemplo: 3 horas por semana.'),
      campo('r-frecuencia', 'Frecuencia de la tarea', frecuencia)),
    campo('r-datos', 'Fuentes de datos o archivos', datos, 'Solo el nombre de las fuentes; no pegues datos aquí.'),

    el('div', { class: 'acciones' }, boton));

  // Cambios sin guardar: avisa al recargar o cerrar, y al volver a Registros.
  let sucio = false;
  formulario.addEventListener('input', () => { sucio = true; });
  formulario.addEventListener('change', () => { sucio = true; });
  const alSalir = (ev) => { if (sucio) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', alSalir);
  window.addEventListener('hashchange', () => window.removeEventListener('beforeunload', alSalir), { once: true });
  volver.addEventListener('click', (ev) => {
    if (sucio && !window.confirm('Tienes datos sin guardar. ¿Salir y descartarlos?')) ev.preventDefault();
  });

  formulario.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    errorEn(formulario, null);
    resumen.hidden = true;
    const v = (c) => c.value.trim();
    const e = empresaElegida();
    const equipo = enEquipo();
    const correos = personas.map((p) => v(p.correo).toLowerCase());
    const repetido = personas.find((p, i) => correos[i] && correos.indexOf(correos[i]) !== i);
    const tipos = tiposDatos.filter((t) => t.caja.checked).map((t) => t.valor);
    // Todas las faltas a la vez: cada campo con su error y un resumen arriba que lleva a cada uno.
    const faltas = [
      [nombreIni, !v(nombreIni), 'Escribe el nombre de la iniciativa.', 'Nombre de la iniciativa'],
      [track, !track.valor(), 'Elige la herramienta.', 'Herramienta'],
      [tipo, !tipo.value, 'Elige el tipo.', 'Tipo de iniciativa'],
      [situacion, !v(situacion), 'Describe qué problema resuelve.', 'Qué problema resuelve'],
      ...personas.flatMap((p, i) => {
        const quien = i === 0 ? 'Coordina' : `Integrante ${i}`;
        return [
          [p.nombre, !v(p.nombre), 'Escribe el nombre.', `${quien}: nombre`],
          [p.correo, !CORREO.test(v(p.correo)), 'Escribe un correo válido.', `${quien}: correo`],
          [p.rol, equipo && !p.rol.value, 'Elige un rol.', `${quien}: rol`],
        ];
      }),
      [repetido?.correo, Boolean(repetido), 'Este correo ya está en la lista.', 'Correo repetido'],
      [equipoNombre, equipo && !v(equipoNombre), 'Escribe el nombre del equipo.', 'Nombre del equipo'],
      [transversal, equipo && !transversal.valor(), 'Elige una opción.', 'Equipo con otras áreas'],
      [empresa, !e, 'Elige la empresa.', 'Empresa'],
      [direccion, Boolean(e) && !direccion.value, soloRegion(e) ? 'Elige la región.' : 'Elige la dirección.', soloRegion(e) ? 'Región' : 'Dirección'],
      [gerencia, Boolean(e) && !soloRegion(e) && !gerencia.value, 'Elige la gerencia.', 'Gerencia'],
      [gerenciaOtra, !cGerenciaOtra.hidden && !v(gerenciaOtra), 'Escribe el nombre de la gerencia.', 'Nombre de la gerencia'],
      [jefatura, Boolean(e) && !soloRegion(e) && !jefatura.value, 'Elige la jefatura.', 'Jefatura'],
      [jefaturaOtra, !cJefaturaOtra.hidden && !v(jefaturaOtra), 'Escribe el nombre de la jefatura.', 'Nombre de la jefatura'],
      [jefaturaCorreo, !CORREO.test(v(jefaturaCorreo)), 'Escribe el correo de la jefatura directa.', 'Correo de la jefatura'],
      [medida, !medida.value, 'Elige una opción.', 'Cómo se mide hoy'],
      [medidaOtra, medida.value === MEDIDA_OTRA && !v(medidaOtra), 'Escribe cómo se mide.', 'Cómo se mide'],
      [grupoTipos, !tipos.length, 'Marca al menos un tipo de información.', 'Tipos de información'],
      [origen, !origen.valor(), 'Elige una opción.', 'De dónde toma los datos'],
      [envio, !envio.valor(), 'Elige una opción.', 'Envío de información fuera del área'],
      [declara, !declara.checked, 'Confirma que quien coordina acepta las reglas de uso.', 'Reglas de uso'],
    ].filter(([control, mal]) => control && mal);
    if (faltas.length) {
      for (const [control, , mensaje] of faltas) errorCampo(control, mensaje);
      resumen.replaceChildren(
        el('p', { class: 'mensaje__titulo', text: faltas.length === 1 ? 'Falta 1 dato' : `Faltan ${faltas.length} datos` }),
        el('ul', {}, faltas.map(([control, , , etiqueta]) => el('li', {},
          el('a', { class: 'enlace', href: `#${control.id}`, onclick: (x) => { x.preventDefault(); control.focus(); control.scrollIntoView({ block: 'center' }); } }, etiqueta)))));
      resumen.hidden = false;
      resumen.focus();
      return;
    }

    // Mismas claves que el Apps Script del formulario. Lo vacío no se envía.
    const [coordina, ...demas] = personas;
    const respuestas = {
      nombre: v(coordina.nombre), empresa: e.valor, direccion: direccion.value, jefatura_correo: v(jefaturaCorreo),
      modalidad: equipo ? MODALIDAD.equipo : MODALIDAD.individual,
      track: track.valor(), iniciativa_nombre: v(nombreIni), situacion_antes: v(situacion),
      tipo: tipo.value, resultado_esperado: v(resultado), usuario_identificado: v(usuario),
      medida_tipo: medida.value === MEDIDA_OTRA ? v(medidaOtra) : medida.value, valor_antes: v(valorAntes),
      frecuencia: frecuencia.value, datos_disponibles: v(datos), tipos_datos: tipos.join(', '),
      origen_datos: origen.valor(), envio_externo: envio.valor(), declaracion_uso: DECLARACION,
    };
    if (!soloRegion(e)) {
      respuestas.gerencia = gerencia.value;
      respuestas.jefatura = jefatura.value;
      if (!cGerenciaOtra.hidden) respuestas.gerencia_otra = v(gerenciaOtra);
      if (!cJefaturaOtra.hidden) respuestas.jefatura_otra = v(jefaturaOtra);
    }
    if (autoriza.checked) respuestas.autorizacion_jefatura = AUTORIZACION;
    if (equipo) {
      respuestas.equipo_nombre = v(equipoNombre);
      respuestas.rol_coordinador = coordina.rol.value;
      respuestas.equipo_transversal = transversal.valor();
      demas.forEach((p, i) => {
        respuestas[`integrante_${i + 1}_nombre`] = v(p.nombre);
        respuestas[`integrante_${i + 1}_correo`] = v(p.correo).toLowerCase();
        respuestas[`integrante_${i + 1}_rol`] = p.rol.value;
      });
    }
    for (const [k, x] of Object.entries(respuestas)) if (x === '') delete respuestas[k];

    try {
      const r = await conBoton(boton, 'Registrando…', () => registrarAMano(v(coordina.correo).toLowerCase(), respuestas));
      sucio = false;
      if (r?.codigo) { location.hash = `#/registros/${r.codigo}`; return; }
      soltarBoton(boton);
      errorEn(formulario, `No se creó la iniciativa: ${r?.motivo ?? 'revisa los datos'}. Quedó en Respuestas en revisión.`);
    } catch (err) {
      soltarBoton(boton);
      errorEn(formulario, mensajeError(err));
    }
  });

  pintar(contenedor, volver, titulo,
    el('p', { class: 'texto-secundario registrar__intro', text: 'Lo que no calce queda en Respuestas en revisión.' }),
    el('div', { class: 'tarjeta' }, formulario));
}
