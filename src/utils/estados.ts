import type { UsuarioConectado } from '../types/auth';
import type {
  RequerimientoItemDetalle,
  RequerimientoResumen,
} from '../types/requerimientos';

export function normalizarTexto(texto: string | null | undefined): string {
  return (texto ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function esPrioridadUrgente(prioridad: string | null | undefined): boolean {
  return normalizarTexto(prioridad) === 'urgente';
}

export function esEstadoCerradoNegativo(estado: string | null | undefined): boolean {
  const norm = normalizarTexto(estado);
  return norm === 'rechazado' || norm === 'cancelado';
}

export function puedeCancelarPorEstado(estado: string | null | undefined): boolean {
  const norm = normalizarTexto(estado);
  return (
    norm === 'pendiente de gestion' ||
    norm === 'pendiente de autorizacion' ||
    norm === 'aprobado para compra'
  );
}

export function obtenerCantCompradaItem(item: RequerimientoItemDetalle): number {
  const val = Number(item.cant_comprada ?? 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function obtenerCantPendienteItem(item: RequerimientoItemDetalle): number {
  const est = normalizarTexto(item.estado);
  if (est === 'cancelado' || est === 'rechazado') {
    return 0;
  }
  if (item.cant_pendiente !== null && item.cant_pendiente !== undefined) {
    const val = Number(item.cant_pendiente);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }
  if (est === 'comprado' || est === 'entregado') {
    return 0;
  }
  const total = Number(item.cantidad);
  if (!Number.isFinite(total)) return 0;
  return Math.max(0, total - obtenerCantCompradaItem(item));
}

export function obtenerCantEntregadaItem(item: RequerimientoItemDetalle): number {
  const val = Number(item.cant_entregada ?? 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function obtenerCantPendienteEntregaItem(
  item: RequerimientoItemDetalle
): number {
  const est = normalizarTexto(item.estado);
  if (est === 'cancelado' || est === 'rechazado') {
    return 0;
  }
  if (
    item.cant_pendiente_entrega !== null &&
    item.cant_pendiente_entrega !== undefined
  ) {
    const val = Number(item.cant_pendiente_entrega);
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }
  if (est === 'entregado') {
    return 0;
  }
  const comprada = obtenerCantCompradaItem(item);
  const entregada = obtenerCantEntregadaItem(item);
  return Math.max(0, comprada - entregada);
}

export function esItemSeleccionable(item: RequerimientoItemDetalle): boolean {
  const est = normalizarTexto(item.estado);
  if (est === 'cancelado' || est === 'rechazado') {
    return false;
  }

  const cantPendCompra = obtenerCantPendienteItem(item);
  const cantPendEntrega = obtenerCantPendienteEntregaItem(item);

  if (cantPendCompra > 0 || cantPendEntrega > 0) {
    return true;
  }

  if (est === 'entregado') {
    return false;
  }

  if (est === 'comprado' && cantPendEntrega <= 0) {
    return false;
  }

  return (
    est === 'pendiente de gestion' ||
    est === 'aprobado para compra' ||
    est === 'pendiente de autorizacion' ||
    est === 'compra parcial' ||
    est === 'comprado parcial' ||
    est === 'entrega parcial' ||
    est === 'parcial' ||
    est === ''
  );
}

export function obtenerEstadoVisualItem(item: RequerimientoItemDetalle): string {
  const estNorm = normalizarTexto(item.estado);
  if (estNorm === 'cancelado') return 'Cancelado';
  if (estNorm === 'rechazado') return 'Rechazado';
  if (
    estNorm === 'pendiente de autorizacion' ||
    (estNorm.includes('autorizacion') && !estNorm.includes('aprobado'))
  ) {
    return 'Pendiente de Autorización';
  }

  const cantComprada = obtenerCantCompradaItem(item);
  const cantPendiente = obtenerCantPendienteItem(item);
  const cantEntregada = obtenerCantEntregadaItem(item);
  const cantPendEntrega = obtenerCantPendienteEntregaItem(item);

  if (cantEntregada > 0 && cantPendEntrega > 0) {
    return 'Entrega Parcial';
  }

  if (
    estNorm === 'entregado' ||
    (cantPendEntrega === 0 && cantComprada > 0 && cantEntregada > 0 && cantPendiente === 0)
  ) {
    return 'Entregado';
  }

  if (cantComprada > 0 && cantPendiente > 0) {
    return 'Compra Parcial';
  }

  if (cantPendiente === 0 && cantComprada > 0 && cantEntregada === 0) {
    return 'Comprado';
  }

  if (cantPendEntrega === 0 && cantComprada > 0) {
    return 'Entregado';
  }

  if (estNorm === 'aprobado para compra') return 'Aprobado para Compra';
  if (estNorm === 'pendiente de gestion') return 'Pendiente de Gestión';
  if (estNorm === 'entrega parcial') return 'Entrega Parcial';
  if (estNorm === 'compra parcial' || estNorm === 'comprado parcial') {
    return 'Compra Parcial';
  }
  if (estNorm === 'comprado') return 'Comprado';

  return item.estado || 'Pendiente de Gestión';
}

function esFlagVerdadero(val: unknown): boolean {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const norm = normalizarTexto(val);
    return norm === 'true' || norm === '1' || norm === 'si' || norm === 's';
  }
  return false;
}

export function necesitaAutorizacionItem(
  item: RequerimientoItemDetalle,
  pedido?: RequerimientoResumen | null,
  hayItemsExplicitosEnAutorizacion = false
): boolean {
  const estRawNorm = normalizarTexto(item.estado);
  const estVisualNorm = normalizarTexto(obtenerEstadoVisualItem(item));

  if (
    estRawNorm === 'cancelado' ||
    estRawNorm === 'rechazado' ||
    estRawNorm === 'entregado' ||
    estRawNorm === 'aprobado para compra' ||
    estVisualNorm === 'cancelado' ||
    estVisualNorm === 'rechazado' ||
    estVisualNorm === 'entregado'
  ) {
    return false;
  }

  if (
    estRawNorm === 'pendiente de autorizacion' ||
    estVisualNorm === 'pendiente de autorizacion' ||
    (estRawNorm.includes('autorizacion') && !estRawNorm.includes('aprobado'))
  ) {
    return true;
  }

  const estadoAutItem = normalizarTexto(
    typeof item.estado_autorizacion === 'string' ? item.estado_autorizacion : ''
  );
  if (estadoAutItem === 'pendiente' || estadoAutItem.includes('pendiente')) {
    return true;
  }

  const flagItem =
    esFlagVerdadero(item.requiere_autorizacion) ||
    esFlagVerdadero(item.necesita_autorizacion) ||
    esFlagVerdadero(item.pendiente_autorizacion) ||
    esFlagVerdadero(item.autorizacion_requerida);

  if (flagItem) {
    return obtenerCantPendienteItem(item) > 0;
  }

  // Fallback si el requerimiento quedó en Pendiente de Autorización a nivel pedido
  // sin marcar aún el estado individual en los ítems
  if (!hayItemsExplicitosEnAutorizacion && pedido) {
    const estPedido = normalizarTexto(pedido.estado);
    const pedidoEnAutorizacion =
      estPedido === 'pendiente de autorizacion' ||
      (pedido.requiere_autorizacion === true &&
        !(pedido.fecha_autorizacion && String(pedido.fecha_autorizacion).trim() !== '') &&
        estPedido === 'pendiente de gestion');
    if (
      pedidoEnAutorizacion &&
      obtenerCantPendienteItem(item) > 0 &&
      (estRawNorm === '' || estRawNorm === 'pendiente de gestion')
    ) {
      return true;
    }
  }

  return false;
}

export function pedidoTieneCompraParcial(
  pedido: RequerimientoResumen,
  items?: RequerimientoItemDetalle[]
): boolean {
  const estPedido = normalizarTexto(pedido.estado);
  if (estPedido === 'compra parcial') return true;
  if (
    estPedido === 'comprado' ||
    estPedido === 'entrega parcial' ||
    estPedido === 'entregado' ||
    estPedido === 'cancelado' ||
    estPedido === 'rechazado' ||
    estPedido === 'cerrado' ||
    estPedido === 'finalizado'
  ) {
    return false;
  }

  if (!items || items.length === 0) {
    return false;
  }

  const algunoComprado = items.some((it) => {
    const estIt = normalizarTexto(it.estado);
    return (
      obtenerCantCompradaItem(it) > 0 ||
      estIt === 'comprado' ||
      estIt.includes('parcial')
    );
  });
  if (!algunoComprado) return false;

  const algunoPendiente = items.some((it) => {
    const estIt = normalizarTexto(it.estado);
    if (estIt === 'cancelado' || estIt === 'rechazado' || estIt === 'entregado') {
      return false;
    }
    if (estIt === 'comprado' && obtenerCantPendienteItem(it) <= 0) {
      return false;
    }
    return obtenerCantPendienteItem(it) > 0 || estIt !== 'comprado';
  });

  return algunoPendiente;
}

export function obtenerEstadoEfectivoPedido(
  pedido: RequerimientoResumen,
  items?: RequerimientoItemDetalle[]
): string {
  if (pedidoTieneCompraParcial(pedido, items)) {
    return 'Compra parcial';
  }
  return pedido.estado;
}

export interface ItemsPorPedidoIndex {
  porNro: Record<string, RequerimientoItemDetalle[]>;
  porId: Record<string, RequerimientoItemDetalle[]>;
}

export function indexarItemsPorPedido(
  items: RequerimientoItemDetalle[]
): ItemsPorPedidoIndex {
  const porNro: Record<string, RequerimientoItemDetalle[]> = {};
  const porId: Record<string, RequerimientoItemDetalle[]> = {};

  items.forEach((it) => {
    if (it.nro_requerimiento !== undefined && it.nro_requerimiento !== null) {
      const kNro = String(it.nro_requerimiento).trim();
      if (kNro) {
        if (!porNro[kNro]) porNro[kNro] = [];
        porNro[kNro].push(it);
      }
    }
    if (it.requerimiento_id !== undefined && it.requerimiento_id !== null) {
      const kId = String(it.requerimiento_id).trim();
      if (kId) {
        if (!porId[kId]) porId[kId] = [];
        porId[kId].push(it);
      }
    }
  });

  return { porNro, porId };
}

export function obtenerItemsDePedido(
  index: ItemsPorPedidoIndex,
  pedido: RequerimientoResumen
): RequerimientoItemDetalle[] | undefined {
  const claveNro = String(pedido.nro_requerimiento).trim();
  const porNro = index.porNro[claveNro];
  if (porNro && porNro.length > 0) return porNro;

  if (pedido.id !== undefined && pedido.id !== null) {
    const claveId = String(pedido.id).trim();
    const porId = index.porId[claveId];
    if (porId && porId.length > 0) return porId;
  }

  const porNroEnId = index.porId[claveNro];
  if (porNroEnId && porNroEnId.length > 0) return porNroEnId;

  return undefined;
}

export interface ResumenProgresoItems {
  totalActivos: number;
  compradosCompletos: number;
  compraParcial: number;
  pendientesSinCompra: number;
  entregadosCompletos: number;
  entregaParcial: number;
  cancelados: number;
  porcentajeCompra: number;
  porcentajeEntrega: number;
  unidadUnicaTexto: string | null;
}

export function obtenerResumenProgresoItems(
  items?: RequerimientoItemDetalle[]
): ResumenProgresoItems {
  if (!items || items.length === 0) {
    return {
      totalActivos: 0,
      compradosCompletos: 0,
      compraParcial: 0,
      pendientesSinCompra: 0,
      entregadosCompletos: 0,
      entregaParcial: 0,
      cancelados: 0,
      porcentajeCompra: 0,
      porcentajeEntrega: 0,
      unidadUnicaTexto: null,
    };
  }

  let totalActivos = 0;
  let compradosCompletos = 0;
  let compraParcial = 0;
  let pendientesSinCompra = 0;
  let entregadosCompletos = 0;
  let entregaParcial = 0;
  let cancelados = 0;
  let unidadesPedidas = 0;
  let unidadesCompradas = 0;
  let unidadesEntregadas = 0;
  let unicoParcialTexto: string | null = null;

  items.forEach((it) => {
    const est = normalizarTexto(it.estado);
    if (est === 'cancelado' || est === 'rechazado') {
      cancelados += 1;
      return;
    }

    totalActivos += 1;
    const pedidaRaw = Number(it.cantidad);
    const pedida = Number.isFinite(pedidaRaw) && pedidaRaw > 0 ? pedidaRaw : 0;
    const comp = obtenerCantCompradaItem(it);
    const pend = obtenerCantPendienteItem(it);
    const entreg = obtenerCantEntregadaItem(it);
    const pendEnt = obtenerCantPendienteEntregaItem(it);

    const peso = pedida > 0 ? pedida : comp + pend > 0 ? comp + pend : 1;

    const estaCompraCompleta =
      est === 'comprado' ||
      est === 'entregado' ||
      (pend <= 0 &&
        (comp > 0 ||
          (it.cant_pendiente !== null && it.cant_pendiente !== undefined)));

    if (estaCompraCompleta) {
      compradosCompletos += 1;
      unidadesPedidas += peso;
      unidadesCompradas += peso;
    } else if ((comp > 0 && pend > 0) || est === 'compra parcial' || est === 'comprado parcial') {
      compraParcial += 1;
      const pesoTotal = pedida > 0 ? pedida : comp + pend > 0 ? comp + pend : 1;
      const pesoComp = comp > 0 ? Math.min(pesoTotal, comp) : pesoTotal * 0.5;
      unidadesPedidas += pesoTotal;
      unidadesCompradas += pesoComp;
      if (comp > 0) {
        unicoParcialTexto = `${comp}/${pesoTotal}`;
      }
    } else {
      pendientesSinCompra += 1;
      unidadesPedidas += peso;
    }

    const estaEntregadoCompleto =
      est === 'entregado' ||
      (estaCompraCompleta && pendEnt <= 0 && entreg > 0);
    if (estaEntregadoCompleto) {
      entregadosCompletos += 1;
      unidadesEntregadas += peso;
    } else if ((entreg > 0 && (pendEnt > 0 || !estaCompraCompleta)) || est === 'entrega parcial') {
      entregaParcial += 1;
      unidadesEntregadas += entreg > 0 ? Math.min(peso, entreg) : peso * 0.5;
    } else if (entreg > 0) {
      unidadesEntregadas += Math.min(peso, entreg);
    }
  });

  if (totalActivos === 0) {
    return {
      totalActivos: 0,
      compradosCompletos: 0,
      compraParcial: 0,
      pendientesSinCompra: 0,
      entregadosCompletos: 0,
      entregaParcial: 0,
      cancelados,
      porcentajeCompra: 0,
      porcentajeEntrega: 0,
      unidadUnicaTexto: null,
    };
  }

  let porcentajeCompra =
    unidadesPedidas > 0 ? Math.round((unidadesCompradas / unidadesPedidas) * 100) : 0;

  if (compradosCompletos === totalActivos) {
    porcentajeCompra = 100;
  } else {
    if ((compradosCompletos > 0 || compraParcial > 0) && porcentajeCompra <= 0) {
      porcentajeCompra = 1;
    }
    if (porcentajeCompra >= 100) {
      porcentajeCompra = 99;
    }
  }

  let porcentajeEntrega =
    unidadesPedidas > 0 ? Math.round((unidadesEntregadas / unidadesPedidas) * 100) : 0;

  if (entregadosCompletos === totalActivos) {
    porcentajeEntrega = 100;
  } else {
    if ((entregadosCompletos > 0 || entregaParcial > 0 || unidadesEntregadas > 0) && porcentajeEntrega <= 0) {
      porcentajeEntrega = 1;
    }
    if (porcentajeEntrega >= 100) {
      porcentajeEntrega = 99;
    }
  }

  return {
    totalActivos,
    compradosCompletos,
    compraParcial,
    pendientesSinCompra,
    entregadosCompletos,
    entregaParcial,
    cancelados,
    porcentajeCompra,
    porcentajeEntrega,
    unidadUnicaTexto:
      totalActivos === 1 && compraParcial === 1 ? unicoParcialTexto : null,
  };
}

export function obtenerAcentoFilaItem(estadoVisual: string): string {
  const norm = normalizarTexto(estadoVisual);
  if (norm === 'comprado' || norm === 'entregado') {
    return 'border-l-[3px] border-l-[#16A34A]';
  }
  if (norm === 'compra parcial' || norm === 'entrega parcial' || norm.includes('parcial')) {
    return 'border-l-[3px] border-l-[#EAB308]';
  }
  if (norm === 'pendiente de autorizacion' || norm.includes('autorizacion')) {
    return 'border-l-[3px] border-l-[#D97706]';
  }
  if (norm === 'cancelado' || norm === 'rechazado') {
    return 'border-l-[3px] border-l-[#DC2626]';
  }
  if (norm === 'aprobado para compra') {
    return 'border-l-[3px] border-l-[#EF4A23]/60';
  }
  return 'border-l-[3px] border-l-zinc-200';
}

export function esPersonaSolicitante(
  pedido: RequerimientoResumen,
  usuario: UsuarioConectado
): boolean {
  if (pedido.solicitante_id !== undefined && pedido.solicitante_id !== null) {
    return String(pedido.solicitante_id) === String(usuario.personal.id);
  }
  if (pedido.personal_id !== undefined && pedido.personal_id !== null) {
    return String(pedido.personal_id) === String(usuario.personal.id);
  }
  if (
    pedido.solicitante_auth_user_id !== undefined &&
    pedido.solicitante_auth_user_id !== null
  ) {
    return String(pedido.solicitante_auth_user_id) === String(usuario.authUserId);
  }
  if (pedido.auth_user_id !== undefined && pedido.auth_user_id !== null) {
    return String(pedido.auth_user_id) === String(usuario.authUserId);
  }
  if (pedido.solicitante !== undefined && pedido.solicitante !== null) {
    return (
      normalizarTexto(String(pedido.solicitante)) ===
      normalizarTexto(usuario.personal.nombre_completo)
    );
  }
  if (pedido.solicitante_nombre !== undefined && pedido.solicitante_nombre !== null) {
    return (
      normalizarTexto(String(pedido.solicitante_nombre)) ===
      normalizarTexto(usuario.personal.nombre_completo)
    );
  }
  return false;
}

export function obtenerClasesEstado(estado: string | null | undefined): string {
  const norm = normalizarTexto(estado);

  if (norm === 'rechazado' || norm === 'cancelado') {
    return 'border-red-200 bg-red-50 text-[#DC2626]';
  }

  if (
    norm === 'aprobado para compra' ||
    norm === 'aprobado' ||
    norm === 'comprado' ||
    norm === 'entregado' ||
    norm === 'finalizado' ||
    norm === 'completado' ||
    norm === 'cerrado'
  ) {
    return 'border-green-200 bg-green-50 text-[#16A34A]';
  }

  if (
    norm.includes('pendiente') ||
    norm.includes('autorizacion') ||
    norm.includes('gestion') ||
    norm.includes('parcial') ||
    norm.includes('cotiz') ||
    norm.includes('proceso')
  ) {
    return 'border-amber-200 bg-amber-50 text-[#D97706]';
  }

  return 'border-zinc-200 bg-zinc-50 text-zinc-700';
}

export type EstadoConformidadLabel = 'Pendiente' | 'Conforme' | 'Observada' | null;

export function obtenerEstadoConformidad(
  pedido: RequerimientoResumen
): EstadoConformidadLabel {
  if (pedido.conformidad_pendiente === true) {
    return 'Pendiente';
  }
  const texto = normalizarTexto(
    String(pedido.conformidad ?? pedido.estado_conformidad ?? '')
  );
  if (texto === 'conforme' || pedido.conforme === true) {
    return 'Conforme';
  }
  if (texto === 'observada' || texto === 'observado' || pedido.conforme === false) {
    return 'Observada';
  }
  if (texto === 'pendiente') {
    return 'Pendiente';
  }
  return null;
}

export function obtenerColorSemaforo(semaforo: string | null | undefined): {
  bg: string;
  etiqueta: string;
} {
  const norm = normalizarTexto(semaforo);
  if (norm === 'verde' || norm === 'green') {
    return { bg: 'bg-[#16A34A]', etiqueta: 'Verde' };
  }
  if (norm === 'amarillo' || norm === 'ambar' || norm === 'yellow' || norm === 'amber') {
    return { bg: 'bg-[#D97706]', etiqueta: 'Amarillo' };
  }
  if (norm === 'rojo' || norm === 'red') {
    return { bg: 'bg-[#DC2626]', etiqueta: 'Rojo' };
  }
  return { bg: 'bg-zinc-400', etiqueta: 'Cerrado' };
}
