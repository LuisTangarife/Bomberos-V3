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

// Pinta la barra dentro de "caja" y devuelve una función con el rango actual.
export function montarRango(caja, alCambiar) {
    const actual = new Date().getFullYear();
    let anios = '';
    for (let a = actual; a >= 2025; a--) anios += `<option>${a}</option>`;
    caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0';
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
    ['desde', 'hasta'].forEach(k => el(k).addEventListener('change', alCambiar));
    el('todo').addEventListener('click', () => { el('desde').value = el('hasta').value = ''; el('mes').value = ''; alCambiar(); });
    return () => ({ desde: el('desde').value, hasta: el('hasta').value });
}
