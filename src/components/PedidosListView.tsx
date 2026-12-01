import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { supabase } from '../config/supabase';
import type { UsuarioConectado } from '../types/auth';
import type {
  CatalogoItem,
  DatosDuplicarPedido,
  ItemPedidoDraft,
  RequerimientoItemDetalle,
  RequerimientoResumen,
} from '../types/requerimientos';
import {
  esPrioridadUrgente,
  indexarItemsPorPedido,
  normalizarTexto,
  obtenerClasesEstado,
  obtenerEstadoEfectivoPedido,
  obtenerItemsDePedido,
  type ItemsPorPedidoIndex,
} from '../utils/estados';
import { formatearFechaAR } from '../utils/formatters';
import { BarraProgresoHitos } from './BarraProgresoHitos';
import { CancelarPedidoModal } from './CancelarPedidoModal';
import { ErrorAlert } from './ErrorAlert';
import { PedidoDetalleDrawer } from './PedidoDetalleDrawer';

interface PedidosListViewProps {
  modo: 'mis_pedidos' | 'pedidos_servicio';
  usuario: UsuarioConectado;
  onDuplicarPedido: (datos: DatosDuplicarPedido) => void;
  onIrANuevoPedido: () => void;
}

export function PedidosListView({
  modo,
  usuario,
  onDuplicarPedido,
  onIrANuevoPedido,
}: PedidosListViewProps) {
  const [pedidos, setPedidos] = useState<RequerimientoResumen[]>([]);
  const [itemsPorPedido, setItemsPorPedido] = useState<ItemsPorPedidoIndex>({
    porNro: {},
    porId: {},
  });
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [filtroTexto, setFiltroTexto] = useState('');

  // Detalle lateral
  const [pedidoSeleccionado, setPedidoSeleccionado] =
    useState<RequerimientoResumen | null>(null);
  const [itemsDetalle, setItemsDetalle] = useState<RequerimientoItemDetalle[]>([]);
  const [cargandoItems, setCargandoItems] = useState(false);
  const [errorItems, setErrorItems] = useState<string | null>(null);
  const columnaEnlaceItemsRef = useRef<'requerimiento_id' | 'nro_requerimiento' | null>(
    null
  );

  const pedidoSeleccionadoRef = useRef<RequerimientoResumen | null>(null);
  pedidoSeleccionadoRef.current = pedidoSeleccionado;

  // Cancelación y duplicación
  const [pedidoACancelar, setPedidoACancelar] = useState<{
    pedido: RequerimientoResumen;
    detalleIds: Array<string | number>;
  } | null>(null);
  const [duplicando, setDuplicando] = useState(false);

  const titulo =
    modo === 'mis_pedidos' ? 'Mis pedidos' : 'Pedidos de mi servicio';
  const subtitulo =
    modo === 'mis_pedidos'
      ? 'Listado de requerimientos generados y seguimiento de su estado actual.'
      : 'Requerimientos correspondientes a tu servicio o centro de costo.';

  const cargarPedidos = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const [resReq, resItemsAll] = await Promise.all([
        supabase
          .from('v_requerimientos')
          .select('*')
          .order('fecha_pedido', { ascending: false }),
        supabase.from('v_requerimiento_items').select('*').limit(5000),
      ]);

      if (resReq.error) {
        setErrorServidor(resReq.error.message);
        return;
      }

      const indiceItems =
        !resItemsAll.error && Array.isArray(resItemsAll.data)
          ? indexarItemsPorPedido(resItemsAll.data as RequerimientoItemDetalle[])
          : { porNro: {}, porId: {} };

      const lista = (resReq.data ?? []) as RequerimientoResumen[];
      setItemsPorPedido(indiceItems);
      setPedidos(lista);

      // Si había un pedido abierto en el panel lateral, actualizarlo con los datos frescos
      setPedidoSeleccionado((actual) => {
        if (!actual) return null;
        return (
          lista.find(
            (p) => String(p.nro_requerimiento) === String(actual.nro_requerimiento)
          ) ?? actual
        );
      });
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudo obtener el listado de requerimientos.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarPedidos();
  }, [cargarPedidos, modo]);

  const cargarItemsDePedido = useCallback(async (pedido: RequerimientoResumen) => {
    setCargandoItems(true);
    setErrorItems(null);
    setItemsDetalle([]);

    const intentarPorColumna = async (
      columna: 'requerimiento_id' | 'nro_requerimiento',
      valor: string | number
    ) => {
      return supabase
        .from('v_requerimiento_items')
        .select('*')
        .eq(columna, valor);
    };

    try {
      const preferida = columnaEnlaceItemsRef.current;
      const valorRequerimiento = pedido.id ?? pedido.nro_requerimiento;

      if (preferida === 'nro_requerimiento') {
        const { data, error } = await intentarPorColumna(
          'nro_requerimiento',
          pedido.nro_requerimiento
        );
        if (error) {
          setErrorItems(error.message);
          return;
        }
        columnaEnlaceItemsRef.current = 'nro_requerimiento';
        setItemsDetalle((data ?? []) as RequerimientoItemDetalle[]);
        return;
      }

      const { data, error } = await intentarPorColumna(
        'requerimiento_id',
        valorRequerimiento
      );

      if (error) {
        const columnaInexistente =
          error.code === '42703' || /does not exist|no existe/i.test(error.message);
        if (columnaInexistente) {
          const fallback = await intentarPorColumna(
            'nro_requerimiento',
            pedido.nro_requerimiento
          );
          if (fallback.error) {
            setErrorItems(fallback.error.message);
            return;
          }
          columnaEnlaceItemsRef.current = 'nro_requerimiento';
          setItemsDetalle((fallback.data ?? []) as RequerimientoItemDetalle[]);
          return;
        }
        setErrorItems(error.message);
        return;
      }

      columnaEnlaceItemsRef.current = 'requerimiento_id';
      setItemsDetalle((data ?? []) as RequerimientoItemDetalle[]);
    } catch (err: unknown) {
      setErrorItems(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los ítems del requerimiento.'
      );
    } finally {
      setCargandoItems(false);
    }
  }, []);

  const abrirDetalle = (pedido: RequerimientoResumen) => {
    setPedidoSeleccionado(pedido);
    cargarItemsDePedido(pedido);
  };

  const handleDuplicar = async (
    pedido: RequerimientoResumen,
    items: RequerimientoItemDetalle[]
  ) => {
    if (items.length === 0 || duplicando) return;
    setDuplicando(true);
    setErrorItems(null);

    try {
      const itemsDraft: ItemPedidoDraft[] = [];

      for (let i = 0; i < items.length; i += 1) {
        const fila = items[i];
        let itemId = fila.item_id ?? null;
        let codigo = fila.codigo ?? null;
        let descripcion = fila.descripcion ?? fila.item_descripcion ?? '';
        let rubro = fila.rubro ?? null;
        let unidad = fila.unidad ?? null;
        let validado = fila.validado ?? true;

        // Si la vista no expuso item_id, buscar el ítem en la tabla items por código o descripción
        if ((itemId === null || itemId === undefined) && (codigo || descripcion)) {
          let query = supabase
            .from('items')
            .select('id, codigo, descripcion, rubro, unidad, validado');
          if (codigo) {
            query = query.eq('codigo', codigo);
          } else {
            query = query.eq('descripcion', descripcion);
          }
          const { data: itemEncontrado, error: errItem } = await query
            .limit(1)
            .maybeSingle();

          if (errItem) {
            setErrorItems(errItem.message);
            return;
          }
          if (itemEncontrado) {
            itemId = itemEncontrado.id;
            codigo = itemEncontrado.codigo;
            descripcion = itemEncontrado.descripcion;
            rubro = itemEncontrado.rubro;
            unidad = itemEncontrado.unidad;
            validado = itemEncontrado.validado;
          }
        }

        if (itemId === null || itemId === undefined) {
          setErrorItems(
            `No se pudo resolver el identificador del ítem "${descripcion || codigo || i + 1}" para duplicarlo.`
          );
          return;
        }

        const catalogoItem: CatalogoItem = {
          id: itemId,
          codigo,
          descripcion: descripcion || 'Ítem sin descripción',
          rubro,
          unidad,
          validado: Boolean(validado),
        };

        itemsDraft.push({
          rowKey: `dup-${pedido.nro_requerimiento}-${i}-${itemId}`,
          item: catalogoItem,
          cantidad: Number(fila.cantidad) > 0 ? Number(fila.cantidad) : 1,
          observaciones_item: String(
            fila.observaciones_item ?? fila.observaciones ?? ''
          ),
        });
      }

      setPedidoSeleccionado(null);
      onDuplicarPedido({
        nroOrigen: pedido.nro_requerimiento,
        items: itemsDraft,
      });
    } catch (err: unknown) {
      setErrorItems(
        err instanceof Error ? err.message : 'No se pudo duplicar el pedido.'
      );
    } finally {
      setDuplicando(false);
    }
  };

  const pedidosConEstado = useMemo(() => {
    return pedidos.map((p) => {
      const itemsDePedido = obtenerItemsDePedido(itemsPorPedido, p);
      const estadoEfectivo = obtenerEstadoEfectivoPedido(p, itemsDePedido);
      if (estadoEfectivo === p.estado) return p;
      return { ...p, estado: estadoEfectivo };
    });
  }, [pedidos, itemsPorPedido]);

  const pedidosFiltrados = useMemo(() => {
    const q = normalizarTexto(filtroTexto);
    if (!q) return pedidosConEstado;
    return pedidosConEstado.filter((p) => {
      const texto = normalizarTexto(
        `${p.nro_requerimiento} ${p.servicio ?? p.servicio_nombre ?? ''} ${p.prioridad} ${p.estado}`
      );
      return texto.includes(q);
    });
  }, [pedidosConEstado, filtroTexto]);

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {titulo}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">{subtitulo}</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={cargarPedidos}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={onIrANuevoPedido}
            className="inline-flex items-center rounded-md bg-[#EF4A23] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap"
          >
            Nuevo pedido
          </button>
        </div>
      </div>

      {errorServidor && (
        <ErrorAlert
          message={errorServidor}
          onDismiss={() => setErrorServidor(null)}
        />
      )}

      {/* Buscador local */}
      <div className="rounded-lg border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-4 py-3 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={filtroTexto}
              onChange={(e) => setFiltroTexto(e.target.value)}
              placeholder="Filtrar por N°, servicio, prioridad o estado..."
              aria-label="Filtrar pedidos"
              className="block w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
          </div>

          <p className="text-xs text-zinc-500 tabular-nums">
            {cargando
              ? 'Cargando...'
              : `${pedidosFiltrados.length} ${
                  pedidosFiltrados.length === 1 ? 'pedido' : 'pedidos'
                }`}
          </p>
        </div>

        {/* Tabla */}
        {cargando ? (
          <div className="divide-y divide-zinc-100">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-3.5 animate-pulse">
                <div className="h-4 w-14 rounded bg-zinc-200" />
                <div className="h-4 w-24 rounded bg-zinc-200" />
                <div className="h-4 flex-1 rounded bg-zinc-200" />
                <div className="h-5 w-20 rounded bg-zinc-200" />
                <div className="h-5 w-28 rounded bg-zinc-200" />
              </div>
            ))}
          </div>
        ) : pedidosFiltrados.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              {filtroTexto.trim()
                ? 'No hay pedidos que coincidan con el filtro.'
                : 'Todavía no hay requerimientos registrados.'}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {filtroTexto.trim()
                ? 'Probá con otro término o limpiá el buscador.'
                : 'Podés crear un nuevo requerimiento desde el botón Nuevo pedido.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
                <tr>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    N°
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    Fecha
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Servicio
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    Prioridad
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    Estado
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    Progreso
                  </th>
                  <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                    Días abiertos
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 bg-white">
                {pedidosFiltrados.map((p) => {
                  const esUrgente = esPrioridadUrgente(p.prioridad);
                  const servicio = p.servicio ?? p.servicio_nombre ?? '—';
                  const seleccionado =
                    pedidoSeleccionado &&
                    String(pedidoSeleccionado.nro_requerimiento) ===
                      String(p.nro_requerimiento);
                  const itemsDePedido = obtenerItemsDePedido(itemsPorPedido, p);

                  return (
                    <tr
                      key={String(p.nro_requerimiento)}
                      onClick={() => abrirDetalle(p)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          abrirDetalle(p);
                        }
                      }}
                      className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EF4A23] ${
                        seleccionado ? 'bg-[#EF4A23]/5' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold tabular-nums text-zinc-900 whitespace-nowrap">
                        {p.nro_requerimiento}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-zinc-600 whitespace-nowrap">
                        {formatearFechaAR(p.fecha_pedido)}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-900">
                        {servicio}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                            esUrgente
                              ? 'border-red-200 bg-red-50 text-[#DC2626]'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                          }`}
                        >
                          {p.prioridad}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${obtenerClasesEstado(
                            p.estado
                          )}`}
                        >
                          {p.estado}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <BarraProgresoHitos pedido={p} items={itemsDePedido} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                        {p.dias_abierto !== null && p.dias_abierto !== undefined
                          ? p.dias_abierto
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Panel lateral de detalle */}
      <PedidoDetalleDrawer
        pedido={pedidoSeleccionado}
        items={itemsDetalle}
        cargandoItems={cargandoItems}
        errorItems={errorItems}
        usuario={usuario}
        duplicando={duplicando}
        onCerrar={() => setPedidoSeleccionado(null)}
        onAbrirCancelar={(p, detalleIds) =>
          setPedidoACancelar({ pedido: p, detalleIds })
        }
        onDuplicar={handleDuplicar}
      />

      {/* Modal para cancelar pedido */}
      <CancelarPedidoModal
        abierto={pedidoACancelar !== null}
        nroRequerimiento={pedidoACancelar?.pedido.nro_requerimiento ?? null}
        detalleIds={pedidoACancelar?.detalleIds ?? []}
        onCerrar={() => setPedidoACancelar(null)}
        onCancelado={async () => {
          await cargarPedidos();
          const actual = pedidoSeleccionadoRef.current;
          if (actual) {
            await cargarItemsDePedido(actual);
          }
        }}
      />
    </div>
  );
}
