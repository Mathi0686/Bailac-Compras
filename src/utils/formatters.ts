/**
 * Extrae YYYY-MM-DD de una fecha ISO o Date usando zona horaria local cuando corresponde.
 */
export function extraerFechaISO(fecha: Date | string | null | undefined): string {
  if (!fecha) return '';
  if (typeof fecha === 'string') {
    const matchSoloFecha = fecha.trim().match(/^(\d{4}-\d{2}-\d{2})$/);
    if (matchSoloFecha) return matchSoloFecha[1];
    const parsed = new Date(fecha);
    if (Number.isNaN(parsed.getTime())) return '';
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (Number.isNaN(fecha.getTime())) return '';
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function obtenerFechaHoyISO(): string {
  return extraerFechaISO(new Date());
}

/**
 * Formatea una fecha en formato dd/mm/aaaa (Argentina), evitando desfases UTC en fechas YYYY-MM-DD.
 */
export function formatearFechaAR(fecha: Date | string | null | undefined): string {
  if (!fecha) return '—';
  if (typeof fecha === 'string') {
    const matchSoloFecha = fecha.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (matchSoloFecha) {
      return `${matchSoloFecha[3]}/${matchSoloFecha[2]}/${matchSoloFecha[1]}`;
    }
  }
  const parsed = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (Number.isNaN(parsed.getTime())) return '—';

  const dia = String(parsed.getDate()).padStart(2, '0');
  const mes = String(parsed.getMonth() + 1).padStart(2, '0');
  const anio = parsed.getFullYear();
  return `${dia}/${mes}/${anio}`;
}

/**
 * Formatea fecha y hora en formato dd/mm/aaaa HH:mm (Argentina).
 */
export function formatearFechaHoraAR(fecha: Date | string | null | undefined): string {
  if (!fecha) return '—';
  const parsed = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (Number.isNaN(parsed.getTime())) return '—';

  const dia = String(parsed.getDate()).padStart(2, '0');
  const mes = String(parsed.getMonth() + 1).padStart(2, '0');
  const anio = parsed.getFullYear();
  const horas = String(parsed.getHours()).padStart(2, '0');
  const minutos = String(parsed.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${anio} ${horas}:${minutos}`;
}

/**
 * Formatea un monto en pesos argentinos con separador de miles (ej: $ 1.250.000).
 */
export function formatearPesosAR(monto: number | null | undefined): string {
  if (monto === null || monto === undefined || Number.isNaN(Number(monto))) return '—';
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(monto));
}

/**
 * Devuelve una etiqueta legible para el código de rol.
 */
export function formatearNombreRol(rol: string | null | undefined): string {
  if (!rol) return 'Sin rol';
  const mapa: Record<string, string> = {
    Solicitante: 'Solicitante',
    Admin_Contrato: 'Admin de Contrato',
    Comprador: 'Comprador',
    Aprobador: 'Aprobador',
    Admin_Sistema: 'Admin de Sistema',
  };
  return mapa[rol] ?? rol;
}
