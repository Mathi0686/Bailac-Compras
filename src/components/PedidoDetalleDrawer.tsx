import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Ban, Copy, Loader2, ShieldAlert, X } from 'lucide-react';
import type {
  RequerimientoItemDetalle,
  RequerimientoResumen,
} from '../types/requerimientos';
import type { UsuarioConectado } from '../types/auth';
import {
  esEstadoCerradoNegativo,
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
  obtenerEstadoEfectivoPedido,
  obtenerEstadoVisualItem,
  obtenerResumenProgresoItems,
  puedeCancelarPorEstado,
} from '../utils/estados';
import { formatearFechaAR, formatearPesosAR } from '../utils/formatters';
import { ErrorAlert } from './ErrorAlert';

interface PedidoDetalleDrawerProps {
  pedido: RequerimientoResumen | null;
  items: RequerimientoItemDetalle[];
  cargandoItems: boolean;
  errorItems: string | null;
  usuario: UsuarioConectado;
  duplicando: boolean;
  onCerrar: () => void;
  onAbrirCancelar: (
    pedido: RequerimientoResumen,
    detalleIds: Array<string | number>
  ) => void;
  onDuplicar: (pedido: RequerimientoResumen, items: RequerimientoItemDetalle[]) => void;
}

function obtenerDetalleId(it: RequerimientoItemDetalle): string | number | null {
  const raw = it.detalle_id ?? it.id;
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const s = String(raw).trim();
  return /^\d+$/.test(s) ? Number(s) : s;
}

function esItemCancelable(it: RequerimientoItemDetalle): boolean {
  if (obtenerCantCompradaItem(it) > 0) return false;
  if (obtenerCantEntregadaItem(it) > 0) return false;
  const norm = normalizarTexto(it.estado);
  return norm === '' || puedeCancelarPorEstado(it.estado);
}

function esPreseleccionablePorDefecto(it: RequerimientoItemDetalle): boolean {
  if (!esItemCancelable(it)) return false;
  const norm = normalizarTexto(it.estado);
  if (norm === 'pendiente de gestion' || norm === 'aprobado para compra') {
    return true;
  }
  return norm !== 'pendiente de autorizacion';
}

export function PedidoDetalleDrawer({
  pedido,
  items,
  cargandoItems,
  errorItems,
  usuario,
  duplicando,
  onCerrar,
  onAbrirCancelar,
  onDuplicar,
}: PedidoDetalleDrawerProps) {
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
    () => itemsConId.filter(({ item }) => esItemCancelable(item)),
    [itemsConId]
  );

  useEffect(() => {
    setAvisoSeleccion(null);
    const iniciales = new Set<string>();
    itemsSeleccionables.forEach(({ item, detalleId }) => {
      if (esPreseleccionablePorDefecto(item)) {
        iniciales.add(String(detalleId));
      }
    });
    setSeleccionadosSet(iniciales);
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

  const servicioNombre = pedido.servicio ?? pedido.servicio_nombre ?? '—';
  const esUrgente = esPrioridadUrgente(pedido.prioridad);
  const mostrarMotivoCierre = esEstadoCerradoNegativo(pedido.estado);
  const hayItemCancelable = items.some((it) => esItemCancelable(it));
  const esAdminSistema = (usuario.personal.rol ?? '').trim() === 'Admin_Sistema';
  const puedeCancelar =
    hayItemCancelable &&
    (esAdminSistema || esPersonaSolicitante(pedido, usuario));

  const idsSeleccionados = itemsSeleccionables
    .filter(({ detalleId }) => seleccionadosSet.has(String(detalleId)))
    .map(({ detalleId }) => detalleId);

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

  const handleClickCancelar = () => {
    if (idsSeleccionados.length === 0) {
      setAvisoSeleccion(
        'Seleccioná al menos un ítem de la lista para cancelar.'
      );
      return;
    }
    setAvisoSeleccion(null);
    onAbrirCancelar(pedido, idsSeleccionados);
  };

  const estadoPedidoVisible = obtenerEstadoEfectivoPedido(pedido, items);
  const resumenProgreso = obtenerResumenProgresoItems(items);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-detalle-pedido"
    >
      <div
        className="fixed inset-0 bg-zinc-900/40"
        onClick={onCerrar}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full sm:max-w-[760px] flex-col border-l border-zinc-200 bg-white shadow-xl">
        {/* Encabezado del panel lateral */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 sm:px-6">
          <div>
            <h2
              id="titulo-detalle-pedido"
              className="text-lg font-semibold text-zinc-900"
            >
              Pedido N°{' '}
              <span className="font-mono tabular-nums">
                {pedido.nro_requerimiento}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Fecha: <span className="font-mono tabular-nums">{formatearFechaAR(pedido.fecha_pedido)}</span>
              {' · '}
              <span>{servicioNombre}</span>
            </p>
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
          {/* Motivo de cierre destacado si es Rechazado o Cancelado */}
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

          {/* Metadatos del pedido */}
          <dl className="grid grid-cols-2 gap-4 rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 text-sm">
            <div>
              <dt className="text-xs font-medium text-zinc-500">Estado</dt>
              <dd className="mt-1">
                <span
                  className={`inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${obtenerClasesEstado(
                    estadoPedidoVisible
                  )}`}
                >
                  {estadoPedidoVisible}
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-zinc-500">Prioridad</dt>
              <dd className="mt-1">
                <span
                  className={`inline-block rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
                    esUrgente
                      ? 'border-red-200 bg-red-50 text-[#DC2626]'
                      : 'border-zinc-200 bg-white text-zinc-700'
                  }`}
                >
                  {pedido.prioridad}
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-zinc-500">Servicio</dt>
              <dd className="mt-1 font-medium text-zinc-900">{servicioNombre}</dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-zinc-500">Días abiertos</dt>
              <dd className="mt-1 font-mono tabular-nums font-medium text-zinc-900">
                {pedido.dias_abierto !== null && pedido.dias_abierto !== undefined
                  ? pedido.dias_abierto
                  : '—'}
              </dd>
            </div>

            {(pedido.solicitante || pedido.solicitante_nombre) && (
              <div className="col-span-2 border-t border-zinc-200 pt-3">
                <dt className="text-xs font-medium text-zinc-500">Solicitante</dt>
                <dd className="mt-1 font-medium text-zinc-900">
                  {String(pedido.solicitante ?? pedido.solicitante_nombre)}
                </dd>
              </div>
            )}

            {pedido.observaciones && String(pedido.observaciones).trim() !== '' && (
              <div className="col-span-2 border-t border-zinc-200 pt-3">
                <dt className="text-xs font-medium text-zinc-500">Observaciones generales</dt>
                <dd className="mt-1 text-sm text-zinc-800 whitespace-pre-wrap">
                  {String(pedido.observaciones)}
                </dd>
              </div>
            )}
          </dl>

          {/* Ítems del requerimiento */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-semibold text-zinc-900">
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
              {puedeCancelar && itemsConId.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-zinc-500">
                  {itemsSeleccionables.length > 0
                    ? `${idsSeleccionados.length} de ${itemsSeleccionables.length} seleccionables`
                    : 'Sin ítems pendientes'}
                </span>
              )}
            </div>

            {errorItems && <ErrorAlert message={errorItems} />}

            {cargandoItems ? (
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-6 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
                <span>Cargando ítems del pedido...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-lg border border-zinc-200 px-4 py-6 text-sm text-zinc-500 text-center">
                No se encontraron ítems para este requerimiento.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <div
                  className={`grid items-center gap-x-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold text-zinc-600 ${
                    puedeCancelar
                      ? 'grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[20px_minmax(0,1fr)_88px_44px_140px]'
                      : 'grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_88px_44px_140px]'
                  }`}
                >
                  {puedeCancelar && (
                    <div>
                      <input
                        id="ped-todos-items"
                        ref={checkboxTodosRef}
                        type="checkbox"
                        checked={todosSeleccionados}
                        onChange={toggleTodos}
                        disabled={itemsSeleccionables.length === 0}
                        aria-label="Seleccionar todos los ítems disponibles"
                        className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23] disabled:cursor-not-allowed"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between sm:justify-start gap-2">
                    {puedeCancelar ? (
                      <>
                        <label
                          htmlFor="ped-todos-items"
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
                      </>
                    ) : (
                      <>
                        <span>Ítem</span>
                        <span className="sm:hidden">Cant. / Estado</span>
                      </>
                    )}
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
                      detalleId !== null && esItemCancelable(it);
                    const seleccionado =
                      puedeCancelar &&
                      seleccionable &&
                      seleccionadosSet.has(String(detalleId));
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
                    const atenuado = puedeCancelar
                      ? !seleccionable
                      : esEstadoCerradoNegativo(estadoVisual);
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
                            : atenuado
                              ? 'bg-zinc-50/60'
                              : 'bg-white'
                        }`}
                      >
                        <div
                          className={`grid items-start gap-x-3 gap-y-2 ${
                            puedeCancelar
                              ? 'grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[20px_minmax(0,1fr)_88px_44px_140px]'
                              : 'grid-cols-[minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_88px_44px_140px]'
                          }`}
                        >
                          {puedeCancelar && (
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
                          )}

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              {it.codigo && (
                                <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                                  {it.codigo}
                                </span>
                              )}
                              <span
                                className={`text-sm font-medium leading-snug ${
                                  atenuado ? 'text-zinc-500' : 'text-zinc-900'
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

                            <div className="flex sm:hidden items-center justify-between gap-2 pt-1">
                              <span
                                className={`font-mono text-xs font-semibold tabular-nums ${
                                  atenuado ? 'text-zinc-500' : 'text-zinc-900'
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

                          <div className="hidden sm:block text-right font-mono tabular-nums whitespace-nowrap pt-0.5">
                            <span
                              className={`text-sm font-semibold ${
                                atenuado ? 'text-zinc-500' : 'text-zinc-900'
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
          </div>
        </div>

        {/* Pie de acciones */}
        <div className="border-t border-zinc-200 bg-zinc-50 px-5 py-4 sm:px-6 space-y-3">
          {avisoSeleccion && (
            <ErrorAlert
              message={avisoSeleccion}
              onDismiss={() => setAvisoSeleccion(null)}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {puedeCancelar && (
                <button
                  type="button"
                  onClick={handleClickCancelar}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-[#DC2626] hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] whitespace-nowrap"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDuplicar(pedido, items)}
              disabled={cargandoItems || duplicando || items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-50 whitespace-nowrap"
            >
              {duplicando ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Duplicar pedido</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
