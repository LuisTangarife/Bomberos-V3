/* ========================================================================
   APP.JS — Módulo Estadísticas
   Orquesta: carga de datos reales (datos.js) → agregaciones → render
   (Chart.js para gráficas, Leaflet para el mapa).
======================================================================== */

import { protegerPagina } from "../../shared/auth.js";
import {
    cargarDatos,
    serieMensual,
    proyeccionLineal,
    analizarEmergencias,
    analizarInspecciones,
    analizarCensos,
    analizarAyudas,
    analizarAPH,
    indiceRiesgoPorBarrio
} from "./datos.js";
import { montarRango, enRango, fechaRegistro } from "../../shared/rangoFechas.js";

const COLORES = {
    primary: '#FF3B30', secondary: '#FF6A00', amber: '#FFB300',
    blue: '#2F81F7', green: '#00C874', violet: '#8B5CF6', cyan: '#22D3EE',
    textLight: '#8A93A8'
};

const PALETA = [COLORES.primary, COLORES.blue, COLORES.green, COLORES.amber, COLORES.violet, COLORES.cyan, COLORES.secondary, '#EC4899', '#64748B', '#F59E0B'];

// Instancias de Chart.js activas, para poder destruirlas antes de
// volver a dibujar (evita el memory-leak/"canvas ya en uso" clásico
// de Chart.js si el módulo se recarga sin refrescar la página).
const graficas = {};

function dibujar(idCanvas, config) {
    const canvas = document.getElementById(idCanvas);
    if (!canvas) return null;
    if (graficas[idCanvas]) graficas[idCanvas].destroy();
    const lienzo = canvas.closest('.lienzo');
    if (lienzo) {
        lienzo.style.display = '';
        if (lienzo.nextElementSibling?.classList.contains('vacio')) lienzo.nextElementSibling.remove();
    }
    graficas[idCanvas] = new window.Chart(canvas, config);
    return graficas[idCanvas];
}

// Cuando no hay datos suficientes para una gráfica puntual, se
// reemplaza el <canvas> por un mensaje — un Chart.js vacío se ve como
// un error visual, no como "sin datos".
function marcarVacio(idCanvas, mensaje) {
    const canvas = document.getElementById(idCanvas);
    if (!canvas) return;
    const contenedor = canvas.closest('.lienzo');
    if (contenedor) {
        graficas[idCanvas]?.destroy();
        delete graficas[idCanvas];
        contenedor.style.display = 'none';
        if (!contenedor.nextElementSibling?.classList.contains('vacio')) {
            contenedor.insertAdjacentHTML('afterend', '<div class="vacio"></div>');
        }
        contenedor.nextElementSibling.innerHTML = mensaje;
    }
}

const OPCIONES_BASE = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
        legend: { labels: { color: COLORES.textLight, boxWidth: 12, font: { size: 11 } } },
        tooltip: { padding: 10 }
    },
    scales: {
        x: { ticks: { color: COLORES.textLight }, grid: { color: 'rgba(255,255,255,.05)' } },
        y: { ticks: { color: COLORES.textLight }, grid: { color: 'rgba(255,255,255,.05)' }, beginAtZero: true }
    }
};

// Opciones para barras HORIZONTALES (indexAxis:'y'). No se puede
// reutilizar OPCIONES_BASE.scales tal cual: ahí "beginAtZero" está en
// el eje y porque en una barra vertical normal el eje y es el que
// mide. Con indexAxis:'y' los papeles se invierten — el eje x pasa a
// medir los valores y el eje y solo lista las categorías (nombres de
// barrio, tipos de evento, etc.) — así que beginAtZero tiene que vivir
// en x, no en y. Ponerlo en el eje equivocado es lo que hacía que
// estas gráficas se vieran vacías con un eje fijo de 0 a 1.
function opcionesHorizontal(maxX = undefined) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
            legend: { display: false },
            tooltip: { padding: 10 }
        },
        scales: {
            x: {
                ticks: { color: COLORES.textLight },
                grid: { color: 'rgba(255,255,255,.05)' },
                beginAtZero: true,
                ...(maxX !== undefined ? { max: maxX } : {})
            },
            y: {
                ticks: { color: COLORES.textLight },
                grid: { display: false }
            }
        }
    };
}

/* =========================================================
   ARRANQUE
========================================================= */

document.addEventListener("DOMContentLoaded", async () => {

    await protegerPagina();

    renderSidebar("estadisticas");
    renderHeader("Reportes y Estadísticas");

    const { emergencias, inspecciones, censos, ayudas, atencionesAPH, consentimientosAPH, errores } = await cargarDatos();

    mostrarAvisoFuente(emergencias, inspecciones, censos, ayudas, atencionesAPH, errores);

    const todo = { emergencias, inspecciones, censos, ayudas, atencionesAPH, consentimientosAPH };

    const caja = document.createElement('div');
    const nota = document.createElement('small');
    document.querySelector('.tabs-modulo').before(caja, nota);

    const pintar = () => {
        const r = rango();
        const f = Object.fromEntries(Object.entries(todo).map(([k, v]) => [k, v.filter(x => enRango(x, r))]));
        const sinFecha = Object.values(todo).flat().filter(x => !fechaRegistro(x)).length;
        nota.textContent = 'La proyección y las reinspecciones vencidas usan todo el historial.' +
            (sinFecha ? ` ${sinFecha} registro(s) sin fecha solo aparecen en "Todo el historial".` : '');

        const anE = analizarEmergencias(f.emergencias);
        const anI = analizarInspecciones(f.inspecciones);
        anI.reinspeccionesVencidas = analizarInspecciones(todo.inspecciones).reinspeccionesVencidas;
        const anC = analizarCensos(f.censos);
        const anA = analizarAyudas(f.ayudas);
        const anAPH = analizarAPH(f.atencionesAPH, f.consentimientosAPH);

        renderVistaGeneral(anE, anI, anC, anA, anAPH, serieMensual(f.emergencias), serieMensual(f.inspecciones));
        renderVistaEmergencias(anE);
        renderVistaAPH(anAPH);
        renderVistaInspecciones(anI, indiceRiesgoPorBarrio(f.inspecciones));
        renderVistaCensos(anC);
        renderVistaAyudas(anA);
    };
    const rango = montarRango(caja, pintar);
    pintar();

    const serie = serieMensual(todo.emergencias);
    renderVistaPredictivo(serie, proyeccionLineal(serie, 3));

});

function mostrarAvisoFuente(emergencias, inspecciones, censos, ayudas, atencionesAPH, errores) {

    const aviso = document.getElementById('avisoFuente');
    const texto = document.getElementById('avisoFuenteTexto');

    const huboError = errores.emergencias || errores.inspecciones || errores.censos || errores.ayudas || errores.aph;

    if (huboError) {
        aviso.classList.add('alerta');
        texto.textContent =
            'No se pudieron cargar todos los datos (revisa la conexión o los permisos de Firestore). ' +
            'Lo que se muestra abajo es parcial.';
        return;
    }

    if (!emergencias.length && !inspecciones.length && !censos.length && !ayudas.length && !atencionesAPH.length) {
        aviso.classList.add('alerta');
        texto.textContent =
            'Todavía no hay reportes guardados en ninguna colección — en cuanto se registre ' +
            'el primero (emergencia, inspección, censo, APH o entrega de ayuda), esta pantalla se llena sola.';
        return;
    }

    texto.textContent =
        `${emergencias.length} emergencia(s), ${inspecciones.length} inspección(es), ` +
        `${censos.length} censo(s), ${atencionesAPH.length} atención(es) APH y ${ayudas.length} entrega(s) ` +
        `de ayuda humanitaria reales, tomadas en vivo de Firestore.`;

}

/* =========================================================
   NAVEGACIÓN ENTRE PESTAÑAS
========================================================= */

window.cambiarVista = function (vista) {

    document.querySelectorAll('.vista').forEach(v => v.style.display = 'none');
    document.querySelectorAll('.tabs-modulo button').forEach(b => b.classList.remove('activo'));

    document.getElementById(`vista${vista.charAt(0).toUpperCase()}${vista.slice(1)}`).style.display = '';
    document.querySelector(`.tabs-modulo button[data-vista="${vista}"]`)?.classList.add('activo');

    // Los mapas de Leaflet no calculan bien su tamaño si se crean
    // dentro de un contenedor que estaba en display:none — se corrige
    // al volver a la pestaña "General", donde vive el mapa.
    if (vista === 'general' && window._mapaEstadisticas) {
        setTimeout(() => window._mapaEstadisticas.invalidateSize(), 50);
    }

};

/* =========================================================
   KPI (tarjetas)
========================================================= */

function renderKPI(idContenedor, items) {

    const contenedor = document.getElementById(idContenedor);
    if (!contenedor) return;

    contenedor.innerHTML = items.map(({ clase, icono, etiqueta, valor, nota }) => `
        <article class="stat-card ${clase}">
            <div class="stat-icon"><i class="fa-solid ${icono}"></i></div>
            <div>
                <small>${etiqueta}</small>
                <h2>${valor}</h2>
                <span>${nota}</span>
            </div>
        </article>
    `).join('');

}

/* =========================================================
   VISTA GENERAL
========================================================= */

function renderVistaGeneral(anE, anI, anC, anA, anAPH, serieEmergencias, serieInspecciones) {

    renderKPI('kpiGeneral', [
        { clase: 'emergency', icono: 'fa-fire-extinguisher', etiqueta: 'Emergencias', valor: anE.total, nota: 'Total histórico' },
        { clase: 'aph', icono: 'fa-truck-medical', etiqueta: 'Atenciones APH', valor: anAPH.total, nota: anAPH.porcentajeRechazo !== null ? `${anAPH.porcentajeRechazo}% rechazó traslado` : 'Total histórico' },
        { clase: 'inspection', icono: 'fa-building-shield', etiqueta: 'Inspecciones', valor: anI.total, nota: 'Total histórico' },
        { clase: 'census', icono: 'fa-people-roof', etiqueta: 'Censos', valor: anC.total, nota: `${anC.totalPersonasCensadas} persona(s) censada(s)` },
        { clase: 'help', icono: 'fa-box-open', etiqueta: 'Ayudas Humanitarias', valor: anA.total, nota: `${anA.totalKitsEntregados} kit(s) entregado(s)` },
        { clase: 'help', icono: 'fa-user-injured', etiqueta: 'Víctimas + lesionados', valor: anE.totalVictimas + anE.totalLesionados, nota: `${anE.conVictimas} emergencia(s) con personas afectadas` },
        { clase: 'census', icono: 'fa-percent', etiqueta: 'Cumplimiento inspecciones', valor: anI.tasaCumplimiento !== null ? anI.tasaCumplimiento + '%' : '—', nota: 'No "No cumple" / total' }
    ]);

    // Serie combinada: emergencias e inspecciones no comparten
    // necesariamente los mismos meses, así que se unifica el eje X
    // sobre la unión de ambas series antes de graficar.
    const claves = [...new Set([...serieEmergencias.map(p => p.clave), ...serieInspecciones.map(p => p.clave)])].sort();

    if (!claves.length) {
        marcarVacio('chartSerieMensual', 'Todavía no hay reportes con fecha para graficar.');
    } else {
        const mapaE = new Map(serieEmergencias.map(p => [p.clave, p.total]));
        const mapaI = new Map(serieInspecciones.map(p => [p.clave, p.total]));
        const etiquetas = claves.map(c => {
            const [a, m] = c.split('-');
            return `${m}/${a.slice(2)}`;
        });

        dibujar('chartSerieMensual', {
            type: 'line',
            data: {
                labels: etiquetas,
                datasets: [
                    {
                        label: 'Emergencias', data: claves.map(c => mapaE.get(c) || 0),
                        borderColor: COLORES.primary, backgroundColor: 'rgba(255,59,48,.15)',
                        tension: .3, fill: true, pointRadius: 3
                    },
                    {
                        label: 'Inspecciones', data: claves.map(c => mapaI.get(c) || 0),
                        borderColor: COLORES.green, backgroundColor: 'rgba(0,200,116,.12)',
                        tension: .3, fill: true, pointRadius: 3
                    }
                ]
            },
            options: OPCIONES_BASE
        });
    }

    renderMapaGeneral(anE.ubicaciones);

    const subtitulo = document.getElementById('subtituloMapa');
    subtitulo.textContent = anE.ubicaciones.length
        ? `${anE.ubicaciones.length} de ${anE.total} emergencia(s) tienen coordenadas registradas`
        : 'Ninguna emergencia registrada tiene coordenadas GPS todavía';

    renderCobertura(anE.cobertura);

}

function renderMapaGeneral(ubicaciones) {

    const contenedor = document.getElementById('mapaEmergencias');
    if (!contenedor) return;

    contenedor.style.display = ubicaciones.length ? '' : 'none';
    window._capaEstadisticas?.clearLayers();
    if (!ubicaciones.length) return;

    let mapa = window._mapaEstadisticas;
    if (!mapa) {
        mapa = window._mapaEstadisticas = L.map('mapaEmergencias');
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap', maxZoom: 19
        }).addTo(mapa);
    }

    const grupo = L.featureGroup();

    ubicaciones.forEach(u => {
        L.circleMarker([u.lat, u.lng], {
            radius: 7,
            color: COLORES.primary,
            fillColor: COLORES.primary,
            fillOpacity: .55,
            weight: 1
        })
            .bindPopup(`<strong>${u.evento}</strong><br>${u.lugar || 'Sin lugar registrado'}<br>${u.fecha || ''}`)
            .addTo(grupo);
    });

    grupo.addTo(mapa);
    window._capaEstadisticas = grupo;
    mapa.fitBounds(grupo.getBounds(), { padding: [30, 30], maxZoom: 15 });

    setTimeout(() => mapa.invalidateSize(), 80);

}

function renderCobertura({ afectadosTotal, afectadosConFirma, porcentajeAfectados, emergenciasConBombero, emergenciasConFirmaBombero, porcentajeBomberos }) {

    if (!afectadosTotal && !emergenciasConBombero) {
        marcarVacio('chartCobertura', 'Aún no hay afectados ni personal registrado para medir cobertura de firmas.');
        return;
    }

    dibujar('chartCobertura', {
        type: 'bar',
        data: {
            labels: ['Afectados con firma', 'Emergencias con firma de comandante'],
            datasets: [{
                data: [porcentajeAfectados ?? 0, porcentajeBomberos ?? 0],
                backgroundColor: [COLORES.blue, COLORES.violet],
                borderRadius: 8
            }]
        },
        options: {
            ...opcionesHorizontal(100),
            plugins: {
                ...opcionesHorizontal().plugins,
                tooltip: {
                    padding: 10,
                    callbacks: {
                        label: (ctx) => ctx.label === 'Afectados con firma'
                            ? `${afectadosConFirma} de ${afectadosTotal} afectados (${porcentajeAfectados}%)`
                            : `${emergenciasConFirmaBombero} de ${emergenciasConBombero} emergencias (${porcentajeBomberos}%)`
                    }
                }
            }
        }
    });

}

/* =========================================================
   VISTA EMERGENCIAS
========================================================= */

function renderVistaEmergencias(anE) {

    renderKPI('kpiEmergencias', [
        { clase: 'emergency', icono: 'fa-list', etiqueta: 'Total registradas', valor: anE.total, nota: 'Histórico completo' },
        { clase: 'aph', icono: 'fa-stopwatch', etiqueta: 'Duración promedio', valor: anE.duracionPromedio !== null ? `${anE.duracionPromedio} min` : '—', nota: 'Llegada → cierre del servicio' },
        { clase: 'help', icono: 'fa-user-injured', etiqueta: 'Víctimas totales', valor: anE.totalVictimas, nota: `en ${anE.conVictimas} emergencia(s)` },
        { clase: 'census', icono: 'fa-truck', etiqueta: 'Vehículo más usado', valor: anE.rankingVehiculos[0]?.clave || '—', nota: anE.rankingVehiculos[0] ? `${anE.rankingVehiculos[0].total} salida(s)` : 'Sin datos' }
    ]);

    if (!anE.total) {
        ['chartCategoria', 'chartTopEvento', 'chartDiaSemana', 'chartHora'].forEach(id =>
            marcarVacio(id, 'Sin emergencias registradas todavía.'));
        document.getElementById('tablaPersonal').innerHTML = '<div class="vacio">Sin datos</div>';
        document.getElementById('tablaVehiculos').innerHTML = '<div class="vacio">Sin datos</div>';
        return;
    }

    // Categoría de evento (dona)
    if (anE.porCategoria.length) {
        dibujar('chartCategoria', {
            type: 'doughnut',
            data: {
                labels: anE.porCategoria.map(p => p.clave),
                datasets: [{ data: anE.porCategoria.map(p => p.total), backgroundColor: PALETA, borderWidth: 0 }]
            },
            options: { ...OPCIONES_BASE, scales: undefined, cutout: '62%' }
        });
    } else {
        marcarVacio('chartCategoria', 'Ninguna emergencia tiene tipo de evento registrado.');
    }

    // Top 10 eventos específicos (barra horizontal)
    if (anE.porEvento.length) {
        dibujar('chartTopEvento', {
            type: 'bar',
            data: {
                labels: anE.porEvento.map(p => p.clave),
                datasets: [{ data: anE.porEvento.map(p => p.total), backgroundColor: COLORES.primary, borderRadius: 6 }]
            },
            options: opcionesHorizontal()
        });
    } else {
        marcarVacio('chartTopEvento', 'Sin datos.');
    }

    // Día de la semana
    dibujar('chartDiaSemana', {
        type: 'bar',
        data: {
            labels: anE.porDiaSemana.map(p => p.clave.slice(0, 3)),
            datasets: [{ data: anE.porDiaSemana.map(p => p.total), backgroundColor: COLORES.blue, borderRadius: 6 }]
        },
        options: { ...OPCIONES_BASE, plugins: { legend: { display: false } } }
    });

    // Hora del día
    dibujar('chartHora', {
        type: 'bar',
        data: {
            labels: anE.porHora.map(p => p.clave),
            datasets: [{ data: anE.porHora.map(p => p.total), backgroundColor: COLORES.amber, borderRadius: 4 }]
        },
        options: {
            ...OPCIONES_BASE,
            plugins: { legend: { display: false } },
            scales: { ...OPCIONES_BASE.scales, x: { ...OPCIONES_BASE.scales.x, ticks: { color: COLORES.textLight, maxRotation: 0, autoSkip: true } } }
        }
    });

    renderTablaRanking('tablaPersonal', anE.rankingPersonal, 'Bombero');
    renderTablaRanking('tablaVehiculos', anE.rankingVehiculos, 'Vehículo');

}

function renderTablaRanking(idContenedor, items, etiquetaColumna) {

    const contenedor = document.getElementById(idContenedor);
    if (!contenedor) return;

    if (!items.length) {
        contenedor.innerHTML = '<div class="vacio">Sin datos suficientes.</div>';
        return;
    }

    const max = Math.max(...items.map(i => i.total));

    contenedor.innerHTML = `
        <table class="tabla-ranking">
            <thead><tr><th>${etiquetaColumna}</th><th>Intervenciones</th><th></th></tr></thead>
            <tbody>
                ${items.map(i => `
                    <tr>
                        <td>${i.clave}</td>
                        <td>${i.total}</td>
                        <td style="width:40%">
                            <div class="barra-mini" style="width:${Math.max(6, (i.total / max) * 100)}%"></div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

}

/* =========================================================
   VISTA APH (ATENCIÓN PREHOSPITALARIA)
========================================================= */

function renderVistaAPH(anAPH) {

    renderKPI('kpiAPH', [
        { clase: 'aph', icono: 'fa-truck-medical', etiqueta: 'Atenciones registradas', valor: anAPH.total, nota: 'Historia clínica del traslado (FT-AMB)' },
        { clase: 'emergency', icono: 'fa-ban', etiqueta: 'Rechazaron traslado', valor: anAPH.rechazaronTraslado, nota: anAPH.porcentajeRechazo !== null ? `${anAPH.porcentajeRechazo}% del total` : 'Sin datos' },
        { clase: 'help', icono: 'fa-stopwatch', etiqueta: 'Duración promedio', valor: anAPH.duracionPromedio !== null ? `${anAPH.duracionPromedio} min` : '—', nota: 'Salida de estación → llegada a destino' },
        { clase: 'census', icono: 'fa-file-signature', etiqueta: 'Consentimientos con firma', valor: anAPH.consentimientos.conFirma, nota: anAPH.consentimientos.porcentajeConFirma !== null ? `${anAPH.consentimientos.porcentajeConFirma}% de ${anAPH.consentimientos.total}` : 'Sin datos' }
    ]);

    if (!anAPH.total) {
        ['chartAPHPrioridad', 'chartAPHServicio', 'chartAPHTrip', 'chartAPHProblema'].forEach(id =>
            marcarVacio(id, 'Sin atenciones APH registradas todavía.'));
        return;
    }

    const COLOR_PRIORIDAD = { Roja: '#FF3B30', Amarilla: '#FFB300', Verde: '#00C874', Negra: '#64748B', 'Sin clasificar': COLORES.textLight };

    if (anAPH.porPrioridad.length) {
        dibujar('chartAPHPrioridad', {
            type: 'doughnut',
            data: {
                labels: anAPH.porPrioridad.map(p => p.clave),
                datasets: [{
                    data: anAPH.porPrioridad.map(p => p.total),
                    backgroundColor: anAPH.porPrioridad.map(p => COLOR_PRIORIDAD[p.clave] || COLORES.textLight),
                    borderWidth: 0
                }]
            },
            options: { ...OPCIONES_BASE, scales: undefined, cutout: '62%' }
        });
    } else {
        marcarVacio('chartAPHPrioridad', 'Ninguna atención tiene prioridad de triage registrada.');
    }

    if (anAPH.porTipoServicio.length) {
        dibujar('chartAPHServicio', {
            type: 'doughnut',
            data: {
                labels: anAPH.porTipoServicio.map(p => p.clave),
                datasets: [{ data: anAPH.porTipoServicio.map(p => p.total), backgroundColor: [COLORES.blue, COLORES.violet], borderWidth: 0 }]
            },
            options: { ...OPCIONES_BASE, scales: undefined, cutout: '62%' }
        });
    } else {
        marcarVacio('chartAPHServicio', 'Ninguna atención tiene tipo de servicio registrado.');
    }

    if (anAPH.porTripTipo.length) {
        dibujar('chartAPHTrip', {
            type: 'bar',
            data: {
                labels: anAPH.porTripTipo.map(p => p.clave),
                datasets: [{ data: anAPH.porTripTipo.map(p => p.total), backgroundColor: COLORES.cyan, borderRadius: 6 }]
            },
            options: opcionesHorizontal()
        });
    } else {
        marcarVacio('chartAPHTrip', 'Ninguna atención tiene personal TRIP diligenciado todavía.');
    }

    if (anAPH.porProblema.length) {
        dibujar('chartAPHProblema', {
            type: 'bar',
            data: {
                labels: anAPH.porProblema.map(p => p.clave),
                datasets: [{ data: anAPH.porProblema.map(p => p.total), backgroundColor: COLORES.primary, borderRadius: 6 }]
            },
            options: opcionesHorizontal()
        });
    } else {
        marcarVacio('chartAPHProblema', 'Ninguna atención tiene problema presentado marcado todavía.');
    }

}

/* =========================================================
   VISTA INSPECCIONES
========================================================= */

function renderVistaInspecciones(anI, riesgoBarrios) {

    renderKPI('kpiInspecciones', [
        { clase: 'inspection', icono: 'fa-list', etiqueta: 'Total inspecciones', valor: anI.total, nota: 'Histórico completo' },
        { clase: 'census', icono: 'fa-check', etiqueta: 'Cumplimiento', valor: anI.tasaCumplimiento !== null ? anI.tasaCumplimiento + '%' : '—', nota: 'No "No cumple" / total' },
        { clase: 'help', icono: 'fa-fire-extinguisher', etiqueta: 'Extintores deficientes', valor: anI.extintores.porcentajeDeficiente !== null ? anI.extintores.porcentajeDeficiente + '%' : '—', nota: `${anI.extintores.deficientes} de ${anI.extintores.revisados} revisados` },
        { clase: 'aph', icono: 'fa-calendar-xmark', etiqueta: 'Reinspecciones vencidas', valor: anI.reinspeccionesVencidas, nota: 'Estimado por fecha' }
    ]);

    if (!anI.total) {
        ['chartResultado', 'chartHallazgos', 'chartExtintores'].forEach(id =>
            marcarVacio(id, 'Sin inspecciones registradas todavía.'));
        document.getElementById('listaRiesgoBarrio').innerHTML = '<div class="vacio">Sin datos</div>';
        return;
    }

    if (anI.porResultado.length) {
        dibujar('chartResultado', {
            type: 'doughnut',
            data: {
                labels: anI.porResultado.map(p => p.clave),
                datasets: [{
                    data: anI.porResultado.map(p => p.total),
                    backgroundColor: anI.porResultado.map(p =>
                        p.clave === 'No cumple' ? COLORES.primary :
                            p.clave === 'Cumple con observaciones' ? COLORES.amber : COLORES.green
                    ),
                    borderWidth: 0
                }]
            },
            options: { ...OPCIONES_BASE, scales: undefined, cutout: '62%' }
        });
    } else {
        marcarVacio('chartResultado', 'Ninguna inspección tiene resultado registrado.');
    }

    dibujar('chartHallazgos', {
        type: 'bar',
        data: {
            labels: anI.hallazgos.map(h => h.clave),
            datasets: [{ data: anI.hallazgos.map(h => h.porcentaje), backgroundColor: COLORES.secondary, borderRadius: 6 }]
        },
        options: opcionesHorizontal(100)
    });

    if (anI.extintores.revisados) {
        dibujar('chartExtintores', {
            type: 'doughnut',
            data: {
                labels: ['En buen estado', 'Deficientes (regular/malo)'],
                datasets: [{
                    data: [anI.extintores.revisados - anI.extintores.deficientes, anI.extintores.deficientes],
                    backgroundColor: [COLORES.green, COLORES.primary], borderWidth: 0
                }]
            },
            options: { ...OPCIONES_BASE, scales: undefined, cutout: '62%' }
        });
    } else {
        marcarVacio('chartExtintores', 'Ninguna inspección registró estado de extintores.');
    }

    renderRiesgoBarrio(riesgoBarrios);

}

function renderRiesgoBarrio(items) {

    const contenedor = document.getElementById('listaRiesgoBarrio');
    if (!contenedor) return;

    if (!items.length) {
        contenedor.innerHTML = '<div class="vacio">Ninguna inspección tiene barrio registrado.</div>';
        return;
    }

    const max = Math.max(...items.map(i => i.indice), 1);

    contenedor.innerHTML = items.map(i => `
        <div class="riesgo-barrio">
            <div class="nombre">${i.barrio}</div>
            <div class="track"><div class="fill" style="width:${(i.indice / max) * 100}%"></div></div>
            <div class="valor">${i.indice}</div>
        </div>
    `).join('') + `
        <div class="nota-metodologica">
            ${items.map(i => `${i.barrio}: ${i.inspecciones} inspección(es), ${i.noCumple} "No cumple", ${i.hallazgos} hallazgo(s) de riesgo.`).join(' · ')}
        </div>
    `;

}

/* =========================================================
   VISTA CENSOS
========================================================= */

function renderVistaCensos(anC) {

    renderKPI('kpiCensos', [
        { clase: 'census', icono: 'fa-people-roof', etiqueta: 'Censos registrados', valor: anC.total, nota: 'Total histórico' },
        { clase: 'census', icono: 'fa-user-group', etiqueta: 'Personas censadas', valor: anC.totalPersonasCensadas, nota: 'Suma de integrantes de núcleo familiar' },
        { clase: 'emergency', icono: 'fa-triangle-exclamation', etiqueta: 'Con recomendación de evacuar', valor: anC.recomendacionesEvacuar, nota: anC.porcentajeEvacuar !== null ? `${anC.porcentajeEvacuar}% del total` : 'Sin datos' },
        { clase: 'help', icono: 'fa-paw', etiqueta: 'Mascotas registradas', valor: anC.totalMascotas, nota: `${anC.pendientesSync} censo(s) pendiente(s) de sincronizar` }
    ]);

    if (!anC.porBarrioVereda.length) {
        marcarVacio('chartCensosBarrio', 'Todavía no hay censos con barrio/vereda diligenciado.');
    } else {
        dibujar('chartCensosBarrio', {
            type: 'bar',
            data: {
                labels: anC.porBarrioVereda.map(b => b.clave),
                datasets: [{
                    label: 'Censos',
                    data: anC.porBarrioVereda.map(b => b.total),
                    backgroundColor: COLORES.green,
                    borderRadius: 6
                }]
            },
            options: opcionesHorizontal()
        });
    }

    if (!anC.infraestructuraAfectada.length) {
        marcarVacio('chartCensosAfectacion', 'Todavía no hay censos con infraestructura afectada marcada.');
    } else {
        dibujar('chartCensosAfectacion', {
            type: 'bar',
            data: {
                labels: anC.infraestructuraAfectada.map(a => a.clave),
                datasets: [{
                    label: 'Censos',
                    data: anC.infraestructuraAfectada.map(a => a.total),
                    backgroundColor: PALETA,
                    borderRadius: 6
                }]
            },
            options: { ...OPCIONES_BASE, plugins: { ...OPCIONES_BASE.plugins, legend: { display: false } } }
        });
    }

    if (!anC.porTipoOcupante.length) {
        marcarVacio('chartCensosOcupante', 'Todavía no hay censos con tipo de ocupante diligenciado.');
    } else {
        dibujar('chartCensosOcupante', {
            type: 'doughnut',
            data: {
                labels: anC.porTipoOcupante.map(o => o.clave),
                datasets: [{ data: anC.porTipoOcupante.map(o => o.total), backgroundColor: PALETA }]
            },
            options: { ...OPCIONES_BASE, scales: undefined }
        });
    }

}

/* =========================================================
   VISTA AYUDAS HUMANITARIAS
========================================================= */

function renderVistaAyudas(anA) {

    renderKPI('kpiAyudas', [
        { clase: 'help', icono: 'fa-box-open', etiqueta: 'Entregas registradas', valor: anA.total, nota: 'Total histórico' },
        { clase: 'help', icono: 'fa-boxes-stacked', etiqueta: 'Kits entregados', valor: anA.totalKitsEntregados, nota: 'Suma de cantidades entregadas' },
        { clase: 'census', icono: 'fa-id-card', etiqueta: 'Beneficiarios únicos', valor: anA.beneficiariosUnicos, nota: 'Por número de cédula' },
        { clase: 'inspection', icono: 'fa-clipboard-check', etiqueta: 'Beneficiarios censados', valor: anA.censados, nota: anA.porcentajeCensados !== null ? `${anA.porcentajeCensados}% del total` : 'Sin datos' }
    ]);

    if (!anA.porTipoKit.length) {
        marcarVacio('chartAyudasTipo', 'Todavía no hay entregas registradas con tipo de kit.');
    } else {
        dibujar('chartAyudasTipo', {
            type: 'doughnut',
            data: {
                labels: anA.porTipoKit.map(k => k.clave),
                datasets: [{
                    data: anA.porTipoKit.map(k => k.total),
                    backgroundColor: [COLORES.green, COLORES.amber, COLORES.blue, COLORES.violet, COLORES.cyan]
                }]
            },
            options: { ...OPCIONES_BASE, scales: undefined }
        });
    }

    if (!anA.total) {
        marcarVacio('chartAyudasCenso', 'Todavía no hay entregas registradas.');
    } else {
        dibujar('chartAyudasCenso', {
            type: 'bar',
            data: {
                labels: ['Censados', 'No censados', 'Pendientes de sincronizar'],
                datasets: [{
                    data: [anA.censados, anA.total - anA.censados, anA.pendientesSync],
                    backgroundColor: [COLORES.green, COLORES.textLight, COLORES.amber],
                    borderRadius: 8
                }]
            },
            options: opcionesHorizontal()
        });
    }

}

/* =========================================================
   VISTA PREDICTIVA
========================================================= */

function renderVistaPredictivo(serieEmergencias, proyeccion) {

    const badge = document.getElementById('badgeTendencia');

    if (!proyeccion) {
        marcarVacio('chartProyeccion', 'Se necesitan al menos 4 meses con emergencias registradas para proyectar una tendencia. Por ahora no hay suficiente historia — esto no es una limitación técnica, es que con menos datos cualquier proyección sería inventada.');
        badge.innerHTML = '';
        const explicacion = document.getElementById('explicacionProyeccion');
        if (explicacion) explicacion.innerHTML = '';
        const tabla = document.getElementById('tablaProyeccion');
        if (tabla) tabla.innerHTML = '<div class="vacio">Sin suficiente historia todavía.</div>';
        return;
    }

    const iconoTendencia = proyeccion.tendencia === 'subiendo' ? 'fa-arrow-trend-up'
        : proyeccion.tendencia === 'bajando' ? 'fa-arrow-trend-down' : 'fa-arrows-left-right';

    badge.innerHTML = `
        <span class="proyeccion-badge ${proyeccion.tendencia}">
            <i class="fa-solid ${iconoTendencia}"></i>
            Tendencia ${proyeccion.tendencia} · ajuste de la recta (r²) ${(proyeccion.r2 * 100).toFixed(0)}%
        </span>
    `;

    const etiquetasHist = serieEmergencias.map(p => p.etiqueta);
    const etiquetasProy = proyeccion.proyeccion.map(p => p.etiqueta);
    const todasEtiquetas = [...etiquetasHist, ...etiquetasProy];

    const datosHist = serieEmergencias.map(p => p.total);
    const datosProy = new Array(datosHist.length - 1).fill(null)
        .concat([datosHist[datosHist.length - 1]])
        .concat(proyeccion.proyeccion.map(p => p.total));

    const bandaMin = new Array(datosHist.length).fill(null).concat(proyeccion.proyeccion.map(p => p.min));
    const bandaMax = new Array(datosHist.length).fill(null).concat(proyeccion.proyeccion.map(p => p.max));

    dibujar('chartProyeccion', {
        type: 'line',
        data: {
            labels: todasEtiquetas,
            datasets: [
                {
                    label: 'Histórico real', data: datosHist,
                    borderColor: COLORES.blue, backgroundColor: 'rgba(47,129,247,.15)',
                    tension: .25, fill: true, pointRadius: 3
                },
                {
                    label: 'Proyección (regresión lineal)', data: datosProy,
                    borderColor: COLORES.primary, borderDash: [6, 4],
                    backgroundColor: 'transparent', tension: .25, pointRadius: 3
                },
                {
                    label: 'Banda de incertidumbre (± 1 desv.)', data: bandaMax,
                    borderColor: 'transparent', backgroundColor: 'rgba(255,59,48,.08)',
                    pointRadius: 0, fill: '+1'
                },
                {
                    label: '_min', data: bandaMin,
                    borderColor: 'transparent', backgroundColor: 'transparent',
                    pointRadius: 0, fill: false
                }
            ]
        },
        options: {
            ...OPCIONES_BASE,
            plugins: {
                ...OPCIONES_BASE.plugins,
                legend: {
                    labels: {
                        color: COLORES.textLight, boxWidth: 12, font: { size: 11 },
                        filter: (item) => item.text !== '_min'
                    }
                }
            }
        }
    });

    /* -----------------------------------------------------------
       EXPLICACIÓN EN LENGUAJE LLANO — no todo el mundo lee un
       r² o una banda de incertidumbre de un vistazo. Se traduce el
       mismo resultado numérico a una frase que cualquiera pueda
       leer sin tener que interpretar la gráfica.
    ----------------------------------------------------------- */
    const primerMes = proyeccion.proyeccion[0];
    const ultimoMes = proyeccion.proyeccion[proyeccion.proyeccion.length - 1];
    const r2pct = Math.round(proyeccion.r2 * 100);

    const fraseTendencia = proyeccion.tendencia === 'subiendo'
        ? `las emergencias vienen <strong>en aumento</strong> mes a mes`
        : proyeccion.tendencia === 'bajando'
            ? `las emergencias vienen <strong>en descenso</strong> mes a mes`
            : `el número de emergencias se ha mantenido <strong>relativamente estable</strong>`;

    const fraseConfianza = proyeccion.r2 >= 0.7
        ? `la recta se ajusta bien a lo ya ocurrido (r² ${r2pct}%), así que el patrón histórico ha sido bastante consistente`
        : proyeccion.r2 >= 0.4
            ? `el ajuste es moderado (r² ${r2pct}%) — hay variación real entre meses, así que tómala como una referencia, no como un número fijo`
            : `el ajuste es bajo (r² ${r2pct}%) — el número de emergencias varía bastante de un mes a otro, así que esta proyección es más una idea general que una cifra confiable`;

    document.getElementById('explicacionProyeccion').innerHTML = `
        <p>
            Con los últimos <strong>${serieEmergencias.length} meses</strong> de historia,
            ${fraseTendencia}. Si esa tendencia se mantiene igual, en
            <strong>${primerMes.etiqueta}</strong> se esperarían alrededor de
            <strong>${primerMes.total} emergencia(s)</strong>
            (probablemente entre ${primerMes.min} y ${primerMes.max}),
            y para <strong>${ultimoMes.etiqueta}</strong> entre ${ultimoMes.min} y ${ultimoMes.max}.
        </p>
        <p>${fraseConfianza}.</p>
        <p class="nota-metodologica" style="margin-top:0;padding-top:0;border-top:none">
            Recuerda: esto asume que nada cambia (ni el clima, ni la población, ni nuevas
            políticas de prevención). Es una línea de tendencia, no un pronóstico meteorológico.
        </p>
    `;

    /* -----------------------------------------------------------
       TABLA MES A MES — el mismo dato de la gráfica pero en texto,
       para quien prefiere leer números exactos en vez de interpretar
       la banda sombreada.
    ----------------------------------------------------------- */
    const tabla = document.getElementById('tablaProyeccion');
    if (tabla) {
        tabla.innerHTML = `
            <table class="tabla-ranking">
                <thead>
                    <tr><th>Mes</th><th>Proyección central</th><th>Rango esperado</th></tr>
                </thead>
                <tbody>
                    ${proyeccion.proyeccion.map(p => `
                        <tr>
                            <td>${p.etiqueta}</td>
                            <td><strong>${p.total}</strong> emergencia(s)</td>
                            <td>${p.min} – ${p.max}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

}
