import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Copy,
  FileCheck2,
  Loader2,
  MessageSquareWarning,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { UsuarioConectado } from '../types/auth';
import type {
  AuditoriaEvento,
  EntregaDetalle,
  RequerimientoItemDetalle,
  RequerimientoResumen,
} from '../types/requerimientos';
import {
  esEstadoCerradoNegativo,
  esItemSeleccionable,
  esPersonaSolicitante,
  esPrioridadUrgente,
  necesitaAutorizacionItem,
  normalizarTexto,
  obtenerAcentoFilaItem,
  obtenerCantCompradaItem,
  obtenerCantEntregadaItem,
  obtenerCantPendienteEntregaItem,
  obtenerCantPendienteItem,
  obtenerClasesEstado,
  obtenerEstadoConformidad,
  obtenerEstadoEfectivoPedido,
  obtenerEstadoVisualItem,
  obtenerResumenProgresoItems,
} from '../utils/estados';
import {
  formatearFechaAR,
  formatearFechaHoraAR,
  formatearPesosAR,
} from '../utils/formatters';
import { ErrorAlert } from './ErrorAlert';

export type TipoAccionSeguimiento =
  | 'registrar_compra'
  | 'requiere_autorizacion'
  | 'cancelar'
  | 'aprobar'
  | 'rechazar'
  | 'registrar_entrega'
  | 'dar_conformidad'
  | 'observar_compra';

interface SeguimientoDetalleDrawerProps {
  pedido: RequerimientoResumen | null;
  items: RequerimientoItemDetalle[];
  entregas: EntregaDetalle[];
  auditoria: AuditoriaEvento[];
  cargandoDetalle: boolean;
  errorDetalle: string | null;
  usuario: UsuarioConectado;
  serviciosAutorizadosAdminContrato?: string[];
  duplicando: boolean;
  onCerrar: () => void;
  onEjecutarAccion: (
    tipo: TipoAccionSeguimiento,
    pedido: RequerimientoResumen,
    detalleIds?: Array<string | number>
  ) => void;
  onDuplicar?: (pedido: RequerimientoResumen, items: RequerimientoItemDetalle[]) => void;
}

function obtenerDetalleId(it: RequerimientoItemDetalle): string | number | null {
  const raw = it.detalle_id ?? it.id;
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const s = String(raw).trim();
  return /^\d+$/.test(s) ? Number(s) : s;
}

function determinarModoPreseleccionInicial(
  entries: Array<{ item: RequerimientoItemDetalle; detalleId: string | number }>
): Set<string> {
  const iniciales = new Set<string>();

  const paraComprar = entries.filter(({ item }) => {
    const norm = normalizarTexto(item.estado);
    return (
      (norm === 'pendiente de gestion' ||
        norm === 'aprobado para compra' ||
        norm === 'compra parcial' ||
        norm === 'comprado parcial') &&
      obtenerCantPendienteItem(item) > 0
    );
  });

  if (paraComprar.length > 0) {
    paraComprar.forEach(({ detalleId }) => iniciales.add(String(detalleId)));
    return iniciales;
  }

  const paraAutorizar = entries.filter(
    ({ item }) => normalizarTexto(item.estado) === 'pendiente de autorizacion'
  );
  if (paraAutorizar.length > 0) {
    paraAutorizar.forEach(({ detalleId }) => iniciales.add(String(detalleId)));
    return iniciales;
  }

  const paraEntregar = entries.filter(
    ({ item }) => obtenerCantPendienteEntregaItem(item) > 0
  );
  paraEntregar.forEach(({ detalleId }) => iniciales.add(String(detalleId)));
  return iniciales;
}

interface MetaMovimientoAuditoria {
  etiqueta: string;
  claseBadge: string;
  clasePunto: string;
  claseBorde: string;
  esNegativo: boolean;
}

function obtenerMetaMovimientoAuditoria(
  ev: AuditoriaEvento
): MetaMovimientoAuditoria {
  const accionRaw = typeof ev.accion === 'string' ? ev.accion.trim() : '';
  const estadoNuevoRaw =
    typeof ev.estado_nuevo === 'string'
      ? ev.estado_nuevo.trim()
      : typeof ev.estado_item === 'string'
        ? ev.estado_item.trim()
        : typeof ev.estado === 'string'
          ? ev.estado.trim()
          : '';

  const accionNorm = normalizarTexto(accionRaw);
  const nuevoNorm = normalizarTexto(estadoNuevoRaw);
  const combinado = `${nuevoNorm} ${accionNorm}`.trim();

  if (nuevoNorm.includes('rechaz') || accionNorm.includes('rechaz')) {
    return {
      etiqueta: 'Rechazo',
      claseBadge: 'border-red-200 bg-red-50 text-[#DC2626]',
      clasePunto: 'bg-[#DC2626]',
      claseBorde: 'border-l-[3px] border-l-[#DC2626]',
      esNegativo: true,
    };
  }

  if (nuevoNorm.includes('cancel') || accionNorm.includes('cancel')) {
    return {
      etiqueta: 'Cancelado',
      claseBadge: 'border-red-200 bg-red-50 text-[#DC2626]',
      clasePunto: 'bg-[#DC2626]',
      claseBorde: 'border-l-[3px] border-l-[#DC2626]',
      esNegativo: true,
    };
  }

  if (nuevoNorm.includes('observ') || accionNorm.includes('observ')) {
    return {
      etiqueta: 'Compra Observada',
      claseBadge: 'border-red-200 bg-red-50 text-[#DC2626]',
      clasePunto: 'bg-[#DC2626]',
      claseBorde: 'border-l-[3px] border-l-[#DC2626]',
      esNegativo: true,
    };
  }

  if (
    nuevoNorm.includes('entrega parcial') ||
    (combinado.includes('entreg') && combinado.includes('parcial'))
  ) {
    return {
      etiqueta: 'Entrega Parcial',
      claseBadge: 'border-yellow-300 bg-yellow-50 text-[#854D0E]',
      clasePunto: 'bg-[#EAB308]',
      claseBorde: 'border-l-[3px] border-l-[#EAB308]',
      esNegativo: false,
    };
  }

  if (
    nuevoNorm.includes('compra parcial') ||
    nuevoNorm.includes('comprado parcial') ||
    (combinado.includes('compr') && combinado.includes('parcial'))
  ) {
    return {
      etiqueta: 'Compra Parcial',
      claseBadge: 'border-yellow-300 bg-yellow-50 text-[#854D0E]',
      clasePunto: 'bg-[#EAB308]',
      claseBorde: 'border-l-[3px] border-l-[#EAB308]',
      esNegativo: false,
    };
  }

  if (
    nuevoNorm === 'pendiente de autorizacion' ||
    accionNorm === 'pedir_autorizacion' ||
    accionNorm.includes('pedir autorizacion') ||
    accionNorm.includes('requiere autorizacion')
  ) {
    return {
      etiqueta: 'Solicita Autorización',
      claseBadge: 'border-amber-200 bg-amber-50 text-[#D97706]',
      clasePunto: 'bg-[#D97706]',
      claseBorde: 'border-l-[3px] border-l-[#D97706]',
      esNegativo: false,
    };
  }

  if (
    nuevoNorm === 'aprobado para compra' ||
    accionNorm === 'autorizar' ||
    accionNorm === 'aprobar' ||
    nuevoNorm.includes('aprobado')
  ) {
    return {
      etiqueta: 'Autorizado',
      claseBadge: 'border-green-200 bg-green-50 text-[#16A34A]',
      clasePunto: 'bg-[#16A34A]',
      claseBorde: 'border-l-[3px] border-l-[#16A34A]',
      esNegativo: false,
    };
  }

  if (nuevoNorm === 'entregado' || accionNorm === 'entregar') {
    return {
      etiqueta: 'Entregado',
      claseBadge: 'border-green-200 bg-green-50 text-[#16A34A]',
      clasePunto: 'bg-[#16A34A]',
      claseBorde: 'border-l-[3px] border-l-[#16A34A]',
      esNegativo: false,
    };
  }

  if (nuevoNorm === 'comprado' || accionNorm === 'comprar') {
    return {
      etiqueta: 'Comprado',
      claseBadge: 'border-green-200 bg-green-50 text-[#16A34A]',
      clasePunto: 'bg-[#16A34A]',
      claseBorde: 'border-l-[3px] border-l-[#16A34A]',
      esNegativo: false,
    };
  }

  if (combinado.includes('conform')) {
    return {
      etiqueta: 'Conformidad',
      claseBadge: 'border-green-200 bg-green-50 text-[#16A34A]',
      clasePunto: 'bg-[#16A34A]',
      claseBorde: 'border-l-[3px] border-l-[#16A34A]',
      esNegativo: false,
    };
  }

  if (accionNorm.includes('crea') || nuevoNorm === 'pendiente de gestion') {
    return {
      etiqueta: accionRaw || estadoNuevoRaw || 'Creación',
      claseBadge: 'border-zinc-200 bg-zinc-50 text-zinc-700',
      clasePunto: 'bg-zinc-500',
      claseBorde: 'border-l-[3px] border-l-zinc-300',
      esNegativo: false,
    };
  }

  return {
    etiqueta: accionRaw || estadoNuevoRaw || 'Movimiento',
    claseBadge: 'border-zinc-200 bg-zinc-50 text-zinc-700',
    clasePunto: 'bg-zinc-400',
    claseBorde: 'border-l-[3px] border-l-zinc-200',
    esNegativo: false,
  };
}

function resolverItemDeRegistro(
  row: {
    detalle_id?: string | number | null;
    requerimiento_detalle_id?: string | number | null;
    item_id?: string | number | null;
    item_codigo?: string | null;
    codigo?: string | null;
    item_descripcion?: string | null;
    descripcion?: string | null;
    item_nombre?: string | null;
    unidad?: string | null;
    [key: string]: unknown;
  },
  porDetalleId: Map<string, RequerimientoItemDetalle>,
  porItemId: Map<string, RequerimientoItemDetalle>
): { codigo: string | null; descripcion: string | null; unidad: string | null } {
  const detKey = row.detalle_id ?? row.requerimiento_detalle_id;
  const itemKey = row.item_id;
  const ref =
    (detKey !== undefined && detKey !== null
      ? porDetalleId.get(String(detKey).trim())
      : undefined) ??
    (itemKey !== undefined && itemKey !== null
      ? porItemId.get(String(itemKey).trim())
      : undefined);

  const codigoRaw = row.item_codigo ?? row.codigo ?? ref?.codigo ?? null;
  const descRaw =
    row.item_descripcion ??
    row.descripcion ??
    row.item_nombre ??
    (typeof row.item === 'string' ? row.item : null) ??
    ref?.descripcion ??
    ref?.item_descripcion ??
    null;
  const unidadRaw = row.unidad ?? ref?.unidad ?? null;

  return {
    codigo: codigoRaw && String(codigoRaw).trim() !== '' ? String(codigoRaw).trim() : null,
    descripcion:
      descRaw && String(descRaw).trim() !== '' ? String(descRaw).trim() : null,
    unidad: unidadRaw && String(unidadRaw).trim() !== '' ? String(unidadRaw).trim() : null,
  };
}

export function SeguimientoDetalleDrawer({
  pedido,
  items,
  entregas,
  auditoria,
  cargandoDetalle,
  errorDetalle,
  usuario,
  serviciosAutorizadosAdminContrato = [],
  duplicando,
  onCerrar,
  onEjecutarAccion,
  onDuplicar,
}: SeguimientoDetalleDrawerProps) {
  const [seleccionadosSet, setSeleccionadosSet] = useState<Set<string>>(new Set());
  const [avisoSeleccion, setAvisoSeleccion] = useState<string | null>(null);
  const checkboxTodosRef = useRef<HTMLInputElement>(null);

  const itemsConId = useMemo(
    () =>
      items
        .map((it) => ({ item: it, detalleId: obtenerDetalleId(it) }))
        .filter(
          (entry): entry is { item: RequerimientoItemDetalle; detalleId: string | number } =>
            entry.detalleId !== null
        ),
    [items]
  );

  const itemsSeleccionables = useMemo(
    () => itemsConId.filter(({ item }) => esItemSeleccionable(item)),
    [itemsConId]
  );

  const itemsLookup = useMemo(() => {
    const porDetalleId = new Map<string, RequerimientoItemDetalle>();
    const porItemId = new Map<string, RequerimientoItemDetalle>();
    items.forEach((it) => {
      const det = obtenerDetalleId(it);
      if (det !== null) porDetalleId.set(String(det).trim(), it);
      if (it.item_id !== undefined && it.item_id !== null) {
        porItemId.set(String(it.item_id).trim(), it);
      }
    });
    return { porDetalleId, porItemId };
  }, [items]);

  useEffect(() => {
    setAvisoSeleccion(null);
    setSeleccionadosSet(determinarModoPreseleccionInicial(itemsSeleccionables));
  }, [pedido?.nro_requerimiento, itemsSeleccionables]);

  const todosSeleccionados =
    itemsSeleccionables.length > 0 &&
    itemsSeleccionables.every(({ detalleId }) => seleccionadosSet.has(String(detalleId)));
  const algunosSeleccionados =
    itemsSeleccionables.some(({ detalleId }) => seleccionadosSet.has(String(detalleId))) &&
    !todosSeleccionados;

  useEffect(() => {
    if (checkboxTodosRef.current) {
      checkboxTodosRef.current.indeterminate = algunosSeleccionados;
    }
  }, [algunosSeleccionados]);
  useEffect(() => {
    if (!pedido) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pedido, onCerrar]);

  if (!pedido) return null;

  const rol = (usuario.personal.rol ?? '').trim();
  const esAdminSistema = rol === 'Admin_Sistema';
  const esComprador = rol === 'Comprador' || esAdminSistema;
  const esAprobador = rol === 'Aprobador' || esAdminSistema;
  const esAdminContrato = rol === 'Admin_Contrato' || esAdminSistema;
  const puedeCrearPedidos =
    rol === 'Solicitante' ||
    rol === 'Admin_Contrato' ||
    rol === 'Comprador' ||
    esAdminSistema;

  const esSolicitante = esPersonaSolicitante(pedido, usuario);
  const servicioNombre = String(pedido.servicio ?? pedido.servicio_nombre ?? '—');

  // Para Admin_Contrato (y Admin_Sistema global): verificar acceso al servicio
  const perteneceASuServicio = (() => {
    if (esAdminSistema) return true;
    if (!esAdminContrato) return false;
    const servicioPedidoNorm = normalizarTexto(servicioNombre);
    const centroNorm = normalizarTexto(
      usuario.personal.centro_costo_asignado !== null &&
        usuario.personal.centro_costo_asignado !== undefined
        ? String(usuario.personal.centro_costo_asignado)
        : ''
    );
    if (centroNorm && servicioPedidoNorm === centroNorm) return true;
    if (
      serviciosAutorizadosAdminContrato.some(
        (s) => normalizarTexto(s) === servicioPedidoNorm
      )
    ) {
      return true;
    }
    return serviciosAutorizadosAdminContrato.length === 0 && !centroNorm;
  })();

  const esUrgente = esPrioridadUrgente(pedido.prioridad);
  const mostrarMotivoCierre =
    esEstadoCerradoNegativo(pedido.estado) ||
    Boolean(pedido.motivo_cierre && String(pedido.motivo_cierre).trim() !== '');

  const conformidadLabel = obtenerEstadoConformidad(pedido);
  const proveedorNombre =
    pedido.proveedor ?? pedido.proveedor_nombre ?? pedido.proveedor_razon_social;
  const proveedorCuit = pedido.proveedor_cuit ?? pedido.cuit;

  const seleccionadosEntries = itemsSeleccionables.filter(({ detalleId }) =>
    seleccionadosSet.has(String(detalleId))
  );
  const idsSeleccionados = seleccionadosEntries.map(({ detalleId }) => detalleId);

  // Ítems seleccionados habilitados por cada acción (100% por ítem)
  const idsParaComprar = seleccionadosEntries
    .filter(({ item }) => {
      const est = normalizarTexto(item.estado);
      const pendCompra = obtenerCantPendienteItem(item);
      if (pendCompra <= 0) return false;
      if (
        est === 'pendiente de autorizacion' ||
        est === 'cancelado' ||
        est === 'rechazado'
      ) {
        return false;
      }
      if (esComprador) {
        return esAdminSistema || pedido.compra_delegada !== true || est === 'pendiente de gestion';
      }
      if (esAdminContrato && perteneceASuServicio && pedido.compra_delegada === true) {
        return est === 'aprobado para compra' || est === 'compra parcial' || est === 'comprado parcial';
      }
      return false;
    })
    .map(({ detalleId }) => detalleId);

  const idsParaPedirAutorizacion = seleccionadosEntries
    .filter(({ item }) => {
      if (!esComprador) return false;
      return normalizarTexto(item.estado) === 'pendiente de gestion';
    })
    .map(({ detalleId }) => detalleId);

  const idsParaAutorizarORechazar = seleccionadosEntries
    .filter(({ item }) => {
      if (!esAprobador || (!esAdminSistema && esSolicitante)) return false;
      return normalizarTexto(item.estado) === 'pendiente de autorizacion';
    })
    .map(({ detalleId }) => detalleId);

  const idsParaCancelar = seleccionadosEntries
    .filter(({ item }) => {
      const est = normalizarTexto(item.estado);
      const esEstadoGestionable =
        est === 'pendiente de gestion' ||
        est === 'pendiente de autorizacion' ||
        est === 'aprobado para compra';
      if (!esEstadoGestionable) return false;
      if (obtenerCantCompradaItem(item) > 0) return false;
      if (esComprador) return true;
      return esSolicitante && (rol === 'Solicitante' || esAdminContrato);
    })
    .map(({ detalleId }) => detalleId);

  const idsParaEntregar = seleccionadosEntries
    .filter(({ item }) => {
      if (!esComprador) return false;
      const est = normalizarTexto(item.estado);
      if (est === 'cancelado' || est === 'rechazado') return false;
      return obtenerCantPendienteEntregaItem(item) > 0;
    })
    .map(({ detalleId }) => detalleId);

  const mostrarRegistrarCompra = idsParaComprar.length > 0;
  const mostrarPedirAutorizacion = idsParaPedirAutorizacion.length > 0;
  const mostrarAprobarRechazar = idsParaAutorizarORechazar.length > 0;
  const mostrarCancelar = idsParaCancelar.length > 0;
  const mostrarRegistrarEntrega = idsParaEntregar.length > 0;
  const mostrarConformidad = esComprador && pedido.conformidad_pendiente === true;

  const toggleTodos = () => {
    setAvisoSeleccion(null);
    if (todosSeleccionados) {
      setSeleccionadosSet(new Set());
    } else {
      setSeleccionadosSet(
        new Set(itemsSeleccionables.map(({ detalleId }) => String(detalleId)))
      );
    }
  };

  const toggleItem = (detalleId: string | number) => {
    setAvisoSeleccion(null);
    const key = String(detalleId);
    setSeleccionadosSet((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const tieneAcciones =
    itemsSeleccionables.length > 0 ||
    mostrarConformidad ||
    Boolean(puedeCrearPedidos && onDuplicar);

  const estadoCabecera = obtenerEstadoEfectivoPedido(pedido, items);
  const resumenProgreso = obtenerResumenProgresoItems(items);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-detalle-seguimiento"
    >
      <div
        className="fixed inset-0 bg-zinc-900/40"
        onClick={onCerrar}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full sm:max-w-[760px] flex-col border-l border-zinc-200 bg-white shadow-xl">
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 sm:px-6">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="titulo-detalle-seguimiento"
                className="text-lg font-semibold text-zinc-900"
              >
                Pedido N°{' '}
                <span className="font-mono tabular-nums">
                  {pedido.nro_requerimiento}
                </span>
              </h2>

              <span
                className={`inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${obtenerClasesEstado(
                  estadoCabecera
                )}`}
              >
                {estadoCabecera}
              </span>

              <span
                className={`inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
                  esUrgente
                    ? 'border-red-200 bg-red-50 text-[#DC2626]'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                }`}
              >
                {pedido.prioridad}
              </span>
            </div>

            {(pedido.compra_delegada === true ||
              pedido.compra_posterior === true ||
              conformidadLabel !== null) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {pedido.compra_delegada === true && (
                  <span className="rounded border border-zinc-200 bg-zinc-100 px-2 py-0.5 font-medium text-zinc-800 whitespace-nowrap">
                    Compra local
                  </span>
                )}
                {pedido.compra_posterior === true && (
                  <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-[#D97706] whitespace-nowrap">
                    Compra a posteriori
                  </span>
                )}
                {conformidadLabel === 'Conforme' && (
                  <span className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 font-medium text-[#16A34A] whitespace-nowrap">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Conforme
                  </span>
                )}
                {conformidadLabel === 'Observada' && (
                  <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-[#DC2626] whitespace-nowrap">
                    <MessageSquareWarning className="h-3 w-3" aria-hidden="true" />
                    Observada
                  </span>
                )}
                {conformidadLabel === 'Pendiente' && (
                  <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-[#D97706] whitespace-nowrap">
                    Conformidad: Pendiente
                  </span>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar panel de detalle"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Contenido desplazable */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 sm:px-6">
          {errorDetalle && <ErrorAlert message={errorDetalle} />}

          {/* Motivo de cierre destacado */}
          {mostrarMotivoCierre && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-red-900">
                    Motivo de cierre ({pedido.estado})
                  </p>
                  <p className="mt-1 text-sm text-red-800 whitespace-pre-wrap">
                    {pedido.motivo_cierre && String(pedido.motivo_cierre).trim() !== ''
                      ? String(pedido.motivo_cierre)
                      : 'Sin motivo especificado.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Datos principales */}
          <section aria-labelledby="subtitulo-datos-pedido">
            <h3
              id="subtitulo-datos-pedido"
              className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2.5"
            >
              Datos del requerimiento
            </h3>
            <dl className="grid grid-cols-1 gap-x-5 gap-y-3 rounded-lg border border-zinc-200 bg-zinc-50/60 p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-zinc-500">Solicitante</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">
                  {String(pedido.solicitante ?? pedido.solicitante_nombre ?? '—')}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-zinc-500">Servicio</dt>
                <dd className="mt-0.5 font-medium text-zinc-900">{servicioNombre}</dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-zinc-500">Fecha de pedido</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-zinc-900">
                  {formatearFechaAR(pedido.fecha_pedido)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-zinc-500">Días / Objetivo</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-zinc-900">
                  {pedido.dias_abierto ?? '—'} días
                  {pedido.plazo_objetivo_dias !== undefined &&
                  pedido.plazo_objetivo_dias !== null
                    ? ` (obj. ${pedido.plazo_objetivo_dias} d)`
                    : ''}
                </dd>
              </div>

              {pedido.fecha_autorizacion && (
                <div>
                  <dt className="text-xs font-medium text-zinc-500">
                    Fecha de autorización
                  </dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-zinc-900">
                    {formatearFechaAR(pedido.fecha_autorizacion)}
                  </dd>
                </div>
              )}

              {pedido.fecha_compra && (
                <div>
                  <dt className="text-xs font-medium text-zinc-500">Fecha de compra</dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-zinc-900">
                    {formatearFechaAR(pedido.fecha_compra)}
                  </dd>
                </div>
              )}

              {proveedorNombre && (
                <div>
                  <dt className="text-xs font-medium text-zinc-500">Proveedor</dt>
                  <dd className="mt-0.5 font-medium text-zinc-900">
                    {String(proveedorNombre)}
                    {proveedorCuit ? (
                      <span className="block font-mono text-xs text-zinc-500 tabular-nums">
                        CUIT {String(proveedorCuit)}
                      </span>
                    ) : null}
                  </dd>
                </div>
              )}

              {pedido.orden_compra && (
                <div>
                  <dt className="text-xs font-medium text-zinc-500">Orden de compra</dt>
                  <dd className="mt-0.5 font-mono text-zinc-900">
                    {String(pedido.orden_compra)}
                  </dd>
                </div>
              )}

              {pedido.monto_final !== null && pedido.monto_final !== undefined && (
                <div>
                  <dt className="text-xs font-medium text-zinc-500">Monto final</dt>
                  <dd className="mt-0.5 font-mono tabular-nums font-semibold text-zinc-900">
                    {formatearPesosAR(pedido.monto_final)}
                  </dd>
                </div>
              )}

              {pedido.monto_estimado !== null &&
                pedido.monto_estimado !== undefined && (
                  <div>
                    <dt className="text-xs font-medium text-zinc-500">
                      Monto estimado
                    </dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-zinc-900">
                      {formatearPesosAR(pedido.monto_estimado)}
                    </dd>
                  </div>
                )}

              {pedido.motivo_autorizacion &&
                String(pedido.motivo_autorizacion).trim() !== '' && (
                  <div className="sm:col-span-3 border-t border-zinc-200 pt-2.5">
                    <dt className="text-xs font-medium text-zinc-500">
                      Motivo de autorización
                    </dt>
                    <dd className="mt-0.5 text-sm text-zinc-800 whitespace-pre-wrap">
                      {String(pedido.motivo_autorizacion)}
                    </dd>
                  </div>
                )}

              {pedido.observaciones && String(pedido.observaciones).trim() !== '' && (
                <div className="sm:col-span-3 border-t border-zinc-200 pt-2.5">
                  <dt className="text-xs font-medium text-zinc-500">Observaciones</dt>
                  <dd className="mt-0.5 text-sm text-zinc-800 whitespace-pre-wrap">
                    {String(pedido.observaciones)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* Ítems */}
          <section aria-labelledby="subtitulo-items-pedido" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h3
                  id="subtitulo-items-pedido"
                  className="text-xs font-semibold uppercase tracking-wide text-zinc-500"
                >
                  Ítems solicitados
                </h3>
                {resumenProgreso.totalActivos > 0 && (
                  <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5">
                    <span className="h-1.5 w-14 overflow-hidden rounded-full bg-zinc-200">
                      <span
                        className={`block h-full transition-all ${
                          resumenProgreso.porcentajeCompra === 100
                            ? 'bg-[#16A34A]'
                            : resumenProgreso.porcentajeCompra > 0
                              ? 'bg-[#EAB308]'
                              : 'bg-zinc-300'
                        }`}
                        style={{ width: `${resumenProgreso.porcentajeCompra}%` }}
                      />
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-zinc-600">
                      {resumenProgreso.compradosCompletos}/{resumenProgreso.totalActivos} comprados
                      {resumenProgreso.porcentajeCompra > 0
                        ? ` (${resumenProgreso.porcentajeCompra}%)`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              {itemsConId.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-zinc-500">
                  {itemsSeleccionables.length > 0
                    ? `${idsSeleccionados.length} de ${itemsSeleccionables.length} seleccionables`
                    : 'Sin ítems pendientes'}
                </span>
              )}
            </div>

            {cargandoDetalle ? (
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-5 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
                <span>Cargando detalle...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 px-4 py-5 text-center text-sm text-zinc-500">
                No hay ítems registrados para este pedido.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <div className="grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[20px_minmax(0,1fr)_88px_44px_140px] items-center gap-x-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold text-zinc-600">
                  <div>
                    <input
                      id="seg-todos-items"
                      ref={checkboxTodosRef}
                      type="checkbox"
                      checked={todosSeleccionados}
                      onChange={toggleTodos}
                      disabled={itemsSeleccionables.length === 0}
                      aria-label="Seleccionar todos los ítems disponibles"
                      className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23] disabled:cursor-not-allowed"
                    />
                  </div>
                  <div className="flex items-center justify-between sm:justify-start gap-2">
                    <label
                      htmlFor="seg-todos-items"
                      className={`select-none ${
                        itemsSeleccionables.length === 0
                          ? 'cursor-not-allowed opacity-50'
                          : 'cursor-pointer'
                      }`}
                    >
                      Todos
                    </label>
                    <span className="hidden sm:inline text-zinc-300">·</span>
                    <span className="hidden sm:inline">Ítem</span>
                    <span className="sm:hidden">Ítem / Cant. / Estado</span>
                  </div>
                  <div className="hidden sm:block text-right">Cant.</div>
                  <div
                    className="hidden sm:block text-center"
                    title="Requiere autorización"
                  >
                    Aut.
                  </div>
                  <div className="hidden sm:block text-right">Estado</div>
                </div>

                <ul className="divide-y divide-zinc-100">
                  {items.map((it, idx) => {
                    const hayItemsExplicitosEnAutorizacion = items.some((row) => {
                      const rEst = normalizarTexto(row.estado);
                      return (
                        rEst === 'pendiente de autorizacion' ||
                        (rEst.includes('autorizacion') && !rEst.includes('aprobado'))
                      );
                    });
                    const detalleId = obtenerDetalleId(it);
                    const seleccionable =
                      detalleId !== null && esItemSeleccionable(it);
                    const seleccionado =
                      seleccionable && seleccionadosSet.has(String(detalleId));
                    const desc =
                      it.descripcion ?? it.item_descripcion ?? 'Ítem sin descripción';
                    const obs = it.observaciones_item ?? it.observaciones;
                    const provItem =
                      it.proveedor ?? it.proveedor_nombre ?? it.proveedor_razon_social;
                    const cantComprada = obtenerCantCompradaItem(it);
                    const cantPendiente = obtenerCantPendienteItem(it);
                    const cantEntregada = obtenerCantEntregadaItem(it);
                    const cantPendEntrega = obtenerCantPendienteEntregaItem(it);
                    const estadoVisual = obtenerEstadoVisualItem(it);
                    const necesitaAut = necesitaAutorizacionItem(
                      it,
                      pedido,
                      hayItemsExplicitosEnAutorizacion
                    );
                    const acentoBorde = obtenerAcentoFilaItem(estadoVisual);
                    const tieneCompraItem =
                      Boolean(provItem && String(provItem).trim() !== '') ||
                      Boolean(it.orden_compra && String(it.orden_compra).trim() !== '') ||
                      (it.monto_final !== null && it.monto_final !== undefined);
                    const tieneObs = Boolean(obs && String(obs).trim() !== '');
                    const mostrarTerceraLinea = tieneCompraItem || tieneObs;

                    return (
                      <li
                        key={String(detalleId ?? it.item_id ?? idx)}
                        className={`px-4 py-3 transition-colors ${acentoBorde} ${
                          seleccionado
                            ? 'bg-[#EF4A23]/[0.03]'
                            : !seleccionable
                              ? 'bg-zinc-50/60'
                              : 'bg-white'
                        }`}
                      >
                        <div className="grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[20px_minmax(0,1fr)_88px_44px_140px] items-start gap-x-3 gap-y-2">
                          {/* Col 1: Checkbox */}
                          <div className="pt-0.5">
                            {detalleId !== null ? (
                              <input
                                type="checkbox"
                                checked={seleccionado}
                                disabled={!seleccionable}
                                onChange={() => toggleItem(detalleId)}
                                aria-label={
                                  seleccionable
                                    ? `Seleccionar ${desc}`
                                    : `${desc} no disponible para selección`
                                }
                                className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23] disabled:cursor-not-allowed disabled:opacity-40"
                              />
                            ) : (
                              <span className="inline-block w-4 text-center text-xs text-zinc-300">
                                —
                              </span>
                            )}
                          </div>

                          {/* Col 2: Descripción, cantidades y datos de compra */}
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              {it.codigo && (
                                <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                                  {it.codigo}
                                </span>
                              )}
                              <span
                                className={`text-sm font-medium leading-snug ${
                                  !seleccionable ? 'text-zinc-500' : 'text-zinc-900'
                                }`}
                              >
                                {desc}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums text-zinc-500">
                              <span>
                                Ped.: <strong className="font-medium text-zinc-700">{it.cantidad}</strong>
                              </span>
                              <span>
                                Comp.: <strong className="font-medium text-zinc-700">{cantComprada}</strong>
                              </span>
                              <span className={cantPendiente > 0 ? 'text-[#D97706]' : ''}>
                                Pend. comp.: <strong className="font-medium">{cantPendiente}</strong>
                              </span>
                              <span>
                                Entreg.: <strong className="font-medium text-zinc-700">{cantEntregada}</strong>
                              </span>
                              <span className={cantPendEntrega > 0 ? 'text-[#854D0E]' : ''}>
                                Pend. ent.: <strong className="font-medium">{cantPendEntrega}</strong>
                              </span>
                            </div>

                            {mostrarTerceraLinea && (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                                {provItem && String(provItem).trim() !== '' && (
                                  <span>{String(provItem)}</span>
                                )}
                                {it.orden_compra &&
                                  String(it.orden_compra).trim() !== '' && (
                                    <span className="font-mono tabular-nums">
                                      {provItem && String(provItem).trim() !== '' ? '· ' : ''}
                                      OC {String(it.orden_compra)}
                                    </span>
                                  )}
                                {it.monto_final !== null &&
                                  it.monto_final !== undefined && (
                                    <span className="font-mono tabular-nums">
                                      · {formatearPesosAR(it.monto_final)}
                                    </span>
                                  )}
                                {tieneObs && (
                                  <span className="text-zinc-500">
                                    {tieneCompraItem ? '· ' : ''}
                                    Obs.: {String(obs)}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Móvil: cantidad, ícono de autorización y estado debajo del texto */}
                            <div className="flex sm:hidden items-center justify-between gap-2 pt-1">
                              <span
                                className={`font-mono text-xs font-semibold tabular-nums ${
                                  !seleccionable ? 'text-zinc-500' : 'text-zinc-900'
                                }`}
                              >
                                {it.cantidad}
                                {it.unidad ? (
                                  <span className="ml-1 font-normal text-zinc-500">
                                    {it.unidad}
                                  </span>
                                ) : null}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {necesitaAut && (
                                  <span
                                    title="Requiere autorización"
                                    aria-label="Requiere autorización"
                                    className="inline-flex items-center justify-center rounded border border-amber-200 bg-amber-50 p-1 text-[#D97706]"
                                  >
                                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                  </span>
                                )}
                                {estadoVisual ? (
                                  <span
                                    className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${obtenerClasesEstado(
                                      estadoVisual
                                    )}`}
                                  >
                                    {estadoVisual}
                                  </span>
                                ) : (
                                  <span className="text-xs text-zinc-400">—</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Col 3 (escritorio): Cantidad alineada */}
                          <div className="hidden sm:block text-right font-mono tabular-nums whitespace-nowrap pt-0.5">
                            <span
                              className={`text-sm font-semibold ${
                                !seleccionable ? 'text-zinc-500' : 'text-zinc-900'
                              }`}
                            >
                              {it.cantidad}
                            </span>
                            {it.unidad ? (
                              <span className="ml-1 text-xs font-normal text-zinc-500">
                                {it.unidad}
                              </span>
                            ) : null}
                          </div>

                          {/* Col 4 (escritorio): Ícono referencial de autorización */}
                          <div className="hidden sm:flex justify-center pt-0.5">
                            {necesitaAut ? (
                              <span
                                title="Requiere autorización"
                                aria-label="Requiere autorización"
                                className="inline-flex items-center justify-center rounded border border-amber-200 bg-amber-50 p-1 text-[#D97706]"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            ) : (
                              <span className="text-xs text-zinc-300" aria-hidden="true">
                                —
                              </span>
                            )}
                          </div>

                          {/* Col 5 (escritorio): Estado alineado */}
                          <div className="hidden sm:flex justify-end pt-0.5">
                            {estadoVisual ? (
                              <span
                                className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${obtenerClasesEstado(
                                  estadoVisual
                                )}`}
                              >
                                {estadoVisual}
                              </span>
                            ) : (
                              <span className="text-xs text-zinc-400">—</span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* Entregas cargadas */}
          <section aria-labelledby="subtitulo-entregas" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="subtitulo-entregas"
                className="text-xs font-semibold uppercase tracking-wide text-zinc-500"
              >
                Entregas cargadas
              </h3>
              {entregas.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-zinc-400">
                  {entregas.length} {entregas.length === 1 ? 'registro' : 'registros'}
                </span>
              )}
            </div>

            {cargandoDetalle ? (
              <div className="rounded-lg border border-zinc-200 px-4 py-4 text-sm text-zinc-500">
                Cargando entregas...
              </div>
            ) : entregas.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 px-4 py-4 text-sm text-zinc-500">
                Sin entregas registradas.
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 overflow-hidden rounded-lg border border-zinc-200 bg-white">
                {entregas.map((ent, idx) => {
                  const fechaEnt = ent.fecha ?? ent.fecha_entrega ?? ent.created_at;
                  const quien =
                    ent.registrado_por_nombre ??
                    ent.usuario_nombre ??
                    ent.personal_nombre ??
                    (typeof ent.nombre_completo === 'string'
                      ? ent.nombre_completo
                      : undefined) ??
                    (typeof ent.registrador_nombre === 'string'
                      ? ent.registrador_nombre
                      : undefined) ??
                    (typeof ent.registrado_nombre === 'string'
                      ? ent.registrado_nombre
                      : undefined) ??
                    ent.registrado_por ??
                    ent.usuario ??
                    ent.creado_por;

                  const infoItem = resolverItemDeRegistro(
                    ent,
                    itemsLookup.porDetalleId,
                    itemsLookup.porItemId
                  );
                  const cantEntNum = Number(
                    ent.cantidad_entregada ?? ent.cant_entregada ?? ent.cantidad ?? NaN
                  );
                  const tieneCantEnt = Number.isFinite(cantEntNum) && cantEntNum > 0;
                  const cantPedidaNum = Number(
                    ent.cantidad_pedida ?? ent.cant_pedida ?? NaN
                  );
                  const pendEntregaNum = Number(ent.cant_pendiente_entrega ?? NaN);

                  const estadoEntNorm = normalizarTexto(
                    String(ent.estado ?? ent.estado_item ?? ent.tipo_entrega ?? '')
                  );
                  const esParcialEntrega =
                    estadoEntNorm.includes('parcial') ||
                    (!estadoEntNorm.includes('complet') &&
                      !estadoEntNorm.includes('entregado') &&
                      ent.completa === false) ||
                    (Number.isFinite(pendEntregaNum) && pendEntregaNum > 0);

                  const etiquetaEntrega = esParcialEntrega
                    ? 'Entrega Parcial'
                    : 'Entrega completa';
                  const claseBadgeEntrega = esParcialEntrega
                    ? 'border-yellow-300 bg-yellow-50 text-[#854D0E]'
                    : 'border-green-200 bg-green-50 text-[#16A34A]';
                  const claseBordeEntrega = esParcialEntrega
                    ? 'border-l-[3px] border-l-[#EAB308]'
                    : 'border-l-[3px] border-l-[#16A34A]';

                  const comentarioEnt =
                    ent.comentario ?? ent.observacion ?? ent.observaciones;

                  return (
                    <li
                      key={String(ent.id ?? idx)}
                      className={`px-4 py-3 text-sm ${claseBordeEntrega}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums text-zinc-900">
                            {formatearFechaAR(fechaEnt)}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${claseBadgeEntrega}`}
                          >
                            {etiquetaEntrega}
                          </span>
                          {tieneCantEnt && (
                            <span className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-700">
                              Cant.: {cantEntNum}
                              {Number.isFinite(cantPedidaNum) && cantPedidaNum > 0
                                ? ` / ${cantPedidaNum}`
                                : ''}
                              {infoItem.unidad ? ` ${infoItem.unidad}` : ''}
                            </span>
                          )}
                        </div>
                        {quien && (
                          <span className="text-xs text-zinc-500">
                            Registró: <span className="font-medium text-zinc-700">{String(quien)}</span>
                          </span>
                        )}
                      </div>

                      {(infoItem.codigo || infoItem.descripcion) && (
                        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                            {infoItem.codigo && (
                              <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                                {infoItem.codigo}
                              </span>
                            )}
                            {infoItem.descripcion && (
                              <span className="text-sm font-medium text-zinc-900 leading-snug">
                                {infoItem.descripcion}
                              </span>
                            )}
                          </div>
                          {Number.isFinite(pendEntregaNum) && pendEntregaNum > 0 && (
                            <span className="font-mono text-[11px] font-medium tabular-nums text-[#854D0E] shrink-0">
                              Pend. entrega: {pendEntregaNum}
                            </span>
                          )}
                        </div>
                      )}

                      {comentarioEnt && String(comentarioEnt).trim() !== '' && (
                        <p className="mt-1.5 rounded border border-zinc-100 bg-zinc-50/80 px-2.5 py-1.5 text-xs text-zinc-700 whitespace-pre-wrap">
                          {String(comentarioEnt)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Línea de tiempo vertical (v_auditoria) */}
          <section aria-labelledby="subtitulo-auditoria" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="subtitulo-auditoria"
                className="text-xs font-semibold uppercase tracking-wide text-zinc-500"
              >
                Historial de movimientos
              </h3>
              {auditoria.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-zinc-400">
                  {auditoria.length} {auditoria.length === 1 ? 'evento' : 'eventos'}
                </span>
              )}
            </div>

            {cargandoDetalle ? (
              <div className="rounded-lg border border-zinc-200 px-4 py-4 text-sm text-zinc-500">
                Cargando historial...
              </div>
            ) : auditoria.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 px-4 py-4 text-sm text-zinc-500">
                Sin movimientos registrados en auditoría.
              </div>
            ) : (
              <ol className="relative ml-2.5 space-y-3 border-l border-zinc-200 pl-5">
                {auditoria.map((ev, idx) => {
                  const fechaHora =
                    ev.fecha_hora ??
                    ev.created_at ??
                    (typeof ev.fecha === 'string' ? ev.fecha : undefined);
                  const usr =
                    ev.usuario_nombre ??
                    ev.personal_nombre ??
                    (typeof ev.nombre_completo === 'string'
                      ? ev.nombre_completo
                      : undefined) ??
                    ev.usuario ??
                    'Sistema';

                  const meta = obtenerMetaMovimientoAuditoria(ev);
                  const infoItem = resolverItemDeRegistro(
                    ev,
                    itemsLookup.porDetalleId,
                    itemsLookup.porItemId
                  );

                  const transicion =
                    ev.estado_anterior &&
                    ev.estado_nuevo &&
                    normalizarTexto(ev.estado_anterior) !== normalizarTexto(ev.estado_nuevo)
                      ? `${ev.estado_anterior} → ${ev.estado_nuevo}`
                      : ev.estado_nuevo &&
                          normalizarTexto(ev.estado_nuevo) !== normalizarTexto(meta.etiqueta)
                        ? ev.estado_nuevo
                        : null;

                  const cantMovNum = Number(
                    ev.cantidad_afectada ??
                      ev.cant_comprada ??
                      ev.cant_entregada ??
                      ev.cantidad ??
                      NaN
                  );
                  const tieneCantMov = Number.isFinite(cantMovNum) && cantMovNum > 0;

                  const provEv = ev.proveedor_nombre ?? ev.proveedor;
                  const ocEv = ev.orden_compra;
                  const montoEv = ev.monto_final ?? ev.monto ?? ev.monto_estimado;
                  const tieneDatosCompra =
                    Boolean(provEv && String(provEv).trim() !== '') ||
                    Boolean(ocEv && String(ocEv).trim() !== '') ||
                    (montoEv !== null && montoEv !== undefined && Number.isFinite(Number(montoEv)));

                  const comentarioTexto =
                    ev.comentario ??
                    ev.motivo ??
                    (typeof ev.observacion === 'string' ? ev.observacion : undefined) ??
                    (typeof ev.observaciones === 'string' ? ev.observaciones : undefined) ??
                    (typeof ev.detalle === 'string' ? ev.detalle : undefined);

                  return (
                    <li key={String(ev.id ?? idx)} className="relative">
                      <span
                        className={`absolute -left-[26px] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-white ${meta.clasePunto}`}
                        aria-hidden="true"
                      />
                      <div
                        className={`rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 ${meta.claseBorde}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${meta.claseBadge}`}
                            >
                              {meta.etiqueta}
                            </span>
                            {transicion && (
                              <span className="text-xs text-zinc-500">
                                {transicion}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-mono tabular-nums text-zinc-500">
                              {formatearFechaHoraAR(fechaHora)}
                            </span>
                            <span className="text-zinc-300">·</span>
                            <span className="font-medium text-zinc-700">{String(usr)}</span>
                          </div>
                        </div>

                        {(infoItem.codigo || infoItem.descripcion || tieneCantMov) && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-100 bg-zinc-50/80 px-2.5 py-1.5">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                              {infoItem.codigo && (
                                <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                                  {infoItem.codigo}
                                </span>
                              )}
                              {infoItem.descripcion && (
                                <span className="text-xs sm:text-sm font-medium text-zinc-900 leading-snug">
                                  {infoItem.descripcion}
                                </span>
                              )}
                            </div>
                            {tieneCantMov && (
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-700 shrink-0">
                                Cant.: {cantMovNum}
                                {infoItem.unidad ? ` ${infoItem.unidad}` : ''}
                              </span>
                            )}
                          </div>
                        )}

                        {tieneDatosCompra && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
                            {provEv && String(provEv).trim() !== '' && (
                              <span>{String(provEv)}</span>
                            )}
                            {ocEv && String(ocEv).trim() !== '' && (
                              <span className="font-mono tabular-nums">
                                {provEv && String(provEv).trim() !== '' ? '· ' : ''}
                                OC {String(ocEv)}
                              </span>
                            )}
                            {montoEv !== null &&
                              montoEv !== undefined &&
                              Number.isFinite(Number(montoEv)) && (
                                <span className="font-mono tabular-nums text-zinc-700">
                                  · {formatearPesosAR(Number(montoEv))}
                                </span>
                              )}
                          </div>
                        )}

                        {comentarioTexto && String(comentarioTexto).trim() !== '' && (
                          <p
                            className={`mt-1.5 rounded px-2.5 py-1.5 text-xs whitespace-pre-wrap ${
                              meta.esNegativo
                                ? 'border border-red-100 bg-red-50/70 text-red-900'
                                : 'border border-zinc-100 bg-zinc-50/70 text-zinc-700'
                            }`}
                          >
                            {String(comentarioTexto)}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Barra de acciones (exclusivamente sobre ítems seleccionados) */}
        {tieneAcciones && (
          <div className="border-t border-zinc-200 bg-zinc-50 px-5 py-4 sm:px-6 space-y-3">
            {avisoSeleccion && (
              <ErrorAlert
                message={avisoSeleccion}
                onDismiss={() => setAvisoSeleccion(null)}
              />
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              {mostrarRegistrarCompra && (
                <button
                  type="button"
                  onClick={() => onEjecutarAccion('registrar_compra', pedido, idsParaComprar)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4A23] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap"
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  <span>Registrar compra</span>
                </button>
              )}

              {mostrarPedirAutorizacion && (
                <button
                  type="button"
                  onClick={() =>
                    onEjecutarAccion('requiere_autorizacion', pedido, idsParaPedirAutorizacion)
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-800 hover:bg-zinc-100 whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4 text-zinc-600" aria-hidden="true" />
                  <span>Pedir autorización</span>
                </button>
              )}

              {mostrarAprobarRechazar && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onEjecutarAccion('aprobar', pedido, idsParaAutorizarORechazar)
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-green-700 whitespace-nowrap"
                  >
                    <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                    <span>Autorizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onEjecutarAccion('rechazar', pedido, idsParaAutorizarORechazar)
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-[#DC2626] hover:bg-red-50 whitespace-nowrap"
                  >
                    <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                    <span>Rechazar</span>
                  </button>
                </>
              )}

              {mostrarRegistrarEntrega && (
                <button
                  type="button"
                  onClick={() => onEjecutarAccion('registrar_entrega', pedido, idsParaEntregar)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4A23] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap"
                >
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Registrar entrega</span>
                </button>
              )}

              {mostrarConformidad && (
                <>
                  <button
                    type="button"
                    onClick={() => onEjecutarAccion('dar_conformidad', pedido)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#16A34A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-green-700 whitespace-nowrap"
                  >
                    <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                    <span>Dar conformidad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEjecutarAccion('observar_compra', pedido)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-[#DC2626] hover:bg-red-50 whitespace-nowrap"
                  >
                    <MessageSquareWarning className="h-4 w-4" aria-hidden="true" />
                    <span>Observar compra</span>
                  </button>
                </>
              )}

              {mostrarCancelar && (
                <button
                  type="button"
                  onClick={() => onEjecutarAccion('cancelar', pedido, idsParaCancelar)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-[#DC2626] hover:bg-red-50 whitespace-nowrap"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  <span>Cancelar</span>
                </button>
              )}

              {itemsSeleccionables.length > 0 && idsSeleccionados.length === 0 && (
                <span className="text-xs text-zinc-500">
                  Tildá uno o más ítems de la tabla para habilitar acciones.
                </span>
              )}

              {puedeCrearPedidos && onDuplicar && (
                <button
                  type="button"
                  onClick={() => onDuplicar(pedido, items)}
                  disabled={cargandoDetalle || duplicando || items.length === 0}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap"
                >
                  {duplicando ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Duplicar pedido</span>
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
