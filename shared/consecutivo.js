// Desde 2027 la numeración reinicia cada año; antes conserva el formato anterior.
const anio = () => new Date().getFullYear();
export const claveContador = nombre => anio() >= 2027 ? `${nombre}_${anio()}` : nombre;
export const formatoConsecutivo = (prefijo, n) =>
    `${prefijo}-${anio() >= 2027 ? anio() + '-' : ''}${String(n).padStart(5, '0')}`;
