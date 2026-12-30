const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const dos = n => String(n).padStart(2, '0');

export function fechaRegistro(r) {
    if (r.fechaAnio && r.fechaMes) return `${r.fechaAnio}-${dos(r.fechaMes)}-${dos(r.fechaDia || 1)}`;
    return (r.fecha || r.fechaServicio || '').slice(0, 10);
}

export function enRango(r, { desde, hasta }) {
    if (!desde && !hasta) return true;
    const f = fechaRegistro(r);
    return !!f && (!desde || f >= desde) && (!hasta || f <= hasta);
}

const ESTILOS = `
.rango-fechas{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin:12px 0}
.rango-fechas label{display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#9aa3b5}
.rango-fechas :is(select,input,button){box-sizing:border-box;height:40px;padding:0 12px;border-radius:8px;border:1px solid #2c3444;background:#1a1f2b;color:#fff;font:500 14px Inter,sans-serif;color-scheme:dark}
.rango-fechas :is(select,input){min-width:130px}
.rango-fechas button,#btnCalor{cursor:pointer;font-weight:600}
.rango-fechas button:hover,#btnCalor:hover{border-color:#ff7a1a;color:#ff7a1a}
.rango-fechas :focus-visible,#btnCalor:focus-visible{outline:2px solid #ff7a1a;outline-offset:2px}
.map-card{position:relative}
#btnCalor{position:absolute;top:16px;right:16px;z-index:1000;height:38px;padding:0 16px;border-radius:8px;border:1px solid #2c3444;background:#1a1f2b;color:#fff;font-family:Inter,sans-serif;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.5)}
@media(max-width:600px){.rango-fechas label{flex:1 1 40%}.rango-fechas :is(select,input){width:100%;min-width:0}.rango-fechas button{flex:1 1 100%}}
`;

// Pinta la barra dentro de "caja" y devuelve una función con el rango actual.
export function montarRango(caja, alCambiar) {
    const actual = new Date().getFullYear();
    let anios = '';
    for (let a = actual; a >= 2025; a--) anios += `<option>${a}</option>`;
    document.head.insertAdjacentHTML('beforeend', `<style>${ESTILOS}</style>`);
    caja.className = 'rango-fechas';
    caja.innerHTML = `
        <label>Año <select data-r="anio">${anios}</select></label>
        <label>Mes <select data-r="mes"><option value="">Todos</option>${MESES.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></label>
        <label>Desde <input type="date" data-r="desde"></label>
        <label>Hasta <input type="date" data-r="hasta"></label>
        <button type="button" data-r="todo">Todo el historial</button>`;
    const el = k => caja.querySelector(`[data-r="${k}"]`);
    const porPeriodo = () => {
        const a = Number(el('anio').value), m = Number(el('mes').value);
        el('desde').value = `${a}-${dos(m || 1)}-01`;
        el('hasta').value = `${a}-${dos(m || 12)}-${m ? new Date(a, m, 0).getDate() : 31}`;
    };
    porPeriodo();
    ['anio', 'mes'].forEach(k => el(k).addEventListener('change', () => { porPeriodo(); alCambiar(); }));
    ['desde', 'hasta'].forEach(k => el(k).addEventListener('change', () => { el('mes').value = ''; alCambiar(); }));
    el('todo').addEventListener('click', () => { el('desde').value = el('hasta').value = ''; el('mes').value = ''; alCambiar(); });
    return () => ({ desde: el('desde').value, hasta: el('hasta').value });
}
