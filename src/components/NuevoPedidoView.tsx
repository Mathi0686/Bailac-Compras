import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { supabase } from '../config/supabase';
import type { UsuarioConectado } from '../types/auth';
import type {
  CatalogoItem,
  DatosDuplicarPedido,
  ItemPedidoDraft,
  PrioridadItem,
  ServicioOption,
} from '../types/requerimientos';
import { ErrorAlert } from './ErrorAlert';
import { NuevoItemModal } from './NuevoItemModal';

interface NuevoPedidoViewProps {
  usuario: UsuarioConectado;
  datosDuplicar: DatosDuplicarPedido | null;
  onLimpiarDuplicar: () => void;
}

function sanitizarFiltroPostgrest(valor: string): string {
  return valor.replace(/[,()"]/g, ' ').trim();
}

function extraerNombrePrioridad(row: Record<string, unknown>): string {
  const candidato = row.nombre ?? row.prioridad ?? row.codigo ?? row.descripcion ?? row.id;
  return candidato !== null && candidato !== undefined ? String(candidato).trim() : '';
}

function extraerNroRequerimiento(data: unknown): string | number | null {
  if (typeof data === 'number' || typeof data === 'string') {
    return String(data).trim() !== '' ? data : null;
  }
  if (Array.isArray(data) && data.length > 0) {
    const first = data[0] as Record<string, unknown>;
    const val = first?.nro_requerimiento ?? first?.nro ?? first?.numero ?? first?.id;
    return val !== undefined && val !== null ? (val as string | number) : null;
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const val = obj.nro_requerimiento ?? obj.nro ?? obj.numero ?? obj.id;
    return val !== undefined && val !== null ? (val as string | number) : null;
  }
  return null;
}

export function NuevoPedidoView({
  usuario,
  datosDuplicar,
  onLimpiarDuplicar,
}: NuevoPedidoViewProps) {
  const [cargandoConfig, setCargandoConfig] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  // Servicios
  const [serviciosDisponibles, setServiciosDisponibles] = useState<ServicioOption[]>([]);
  const [servicioSeleccionadoId, setServicioSeleccionadoId] = useState<string>('');
  const [nombreServicioUnico, setNombreServicioUnico] = useState<string>('');

  // Prioridades
  const [prioridades, setPrioridades] = useState<PrioridadItem[]>([]);
  const [prioridadSeleccionada, setPrioridadSeleccionada] = useState<string>('');

  // Buscador de ítems
  const [busquedaItem, setBusquedaItem] = useState('');
  const [resultadosCatalogo, setResultadosCatalogo] = useState<CatalogoItem[]>([]);
  const [buscandoCatalogo, setBuscandoCatalogo] = useState(false);
  const [dropdownAbierto, setDropdownAbierto] = useState(false);
  const contenedorBuscadorRef = useRef<HTMLDivElement>(null);

  // Ítem seleccionado pendiente de agregar
  const [itemPendiente, setItemPendiente] = useState<CatalogoItem | null>(null);
  const [cantidadPendiente, setCantidadPendiente] = useState('1');
  const [observacionPendiente, setObservacionPendiente] = useState('');
  const [errorItemPendiente, setErrorItemPendiente] = useState<string | null>(null);
  const inputCantidadPendienteRef = useRef<HTMLInputElement>(null);

  // Lista de ítems del pedido
  const [itemsPedido, setItemsPedido] = useState<ItemPedidoDraft[]>([]);
  const [cantidadesTexto, setCantidadesTexto] = useState<Record<string, string>>({});
  const [observacionesGenerales, setObservacionesGenerales] = useState('');
  const [enviandoPedido, setEnviandoPedido] = useState(false);

  // Modal de ítem nuevo
  const [modalNuevoItemAbierto, setModalNuevoItemAbierto] = useState(false);

  // Precargar ítems si viene desde «Duplicar pedido»
  useEffect(() => {
    if (!datosDuplicar) return;
    const copias = datosDuplicar.items.map((it, idx) => ({
      ...it,
      rowKey: `dup-${Date.now()}-${idx}-${it.item.id}`,
    }));
    setItemsPedido(copias);
    const mapaCant: Record<string, string> = {};
    copias.forEach((c) => {
      mapaCant[c.rowKey] = String(c.cantidad);
    });
    setCantidadesTexto(mapaCant);
    setMensajeExito(null);
    setErrorServidor(null);
  }, [datosDuplicar]);

  // Cargar servicios y prioridades al montar
  useEffect(() => {
    let activo = true;
    setCargandoConfig(true);
    setErrorServidor(null);

    const cargarDatosIniciales = async () => {
      try {
        const esAdminSistema = (usuario.personal.rol ?? '').trim() === 'Admin_Sistema';
        const centroCostoRaw =
          usuario.personal.centro_costo_asignado !== null &&
          usuario.personal.centro_costo_asignado !== undefined
            ? String(usuario.personal.centro_costo_asignado).trim()
            : '';

        setNombreServicioUnico(centroCostoRaw);

        // Buscar ID del servicio asignado por nombre
        let servicioAsignado: ServicioOption | null = null;
        if (centroCostoRaw) {
          const { data: servExacto, error: errServExacto } = await supabase
            .from('servicios')
            .select('id, nombre')
            .eq('nombre', centroCostoRaw)
            .maybeSingle();

          if (errServExacto) throw new Error(errServExacto.message);

          if (servExacto) {
            servicioAsignado = {
              id: servExacto.id,
              nombre: servExacto.nombre,
            };
          } else {
            const { data: servIlike, error: errServIlike } = await supabase
              .from('servicios')
              .select('id, nombre')
              .ilike('nombre', centroCostoRaw)
              .limit(1)
              .maybeSingle();

            if (errServIlike) throw new Error(errServIlike.message);
            if (servIlike) {
              servicioAsignado = {
                id: servIlike.id,
                nombre: servIlike.nombre,
              };
            }
          }
        }

        // Para Admin_Sistema: habilitar todos los servicios activos
        // Si permite multicentro: cargar también personal_servicios (con join a servicios)
        const listaServicios: ServicioOption[] = [];
        if (servicioAsignado) {
          listaServicios.push(servicioAsignado);
        }

        if (esAdminSistema) {
          const { data: todosServicios, error: errTodosServ } = await supabase
            .from('servicios')
            .select('id, nombre')
            .eq('activo', true)
            .order('orden', { ascending: true })
            .order('nombre', { ascending: true });

          if (errTodosServ) throw new Error(errTodosServ.message);

          (todosServicios ?? []).forEach((s: { id: string | number; nombre: string }) => {
            const nombre = String(s.nombre ?? '').trim();
            if (s.id !== undefined && s.id !== null && nombre) {
              const yaExiste = listaServicios.some(
                (ex) => String(ex.id) === String(s.id)
              );
              if (!yaExiste) {
                listaServicios.push({ id: s.id, nombre });
              }
            }
          });
        } else if (usuario.personal.permite_multicentro) {
          const { data: psData, error: psError } = await supabase
            .from('personal_servicios')
            .select('servicio_id, servicios(id, nombre)')
            .eq('personal_id', usuario.personal.id);

          if (psError) throw new Error(psError.message);

          (psData ?? []).forEach((fila: Record<string, unknown>) => {
            const rel = fila.servicios;
            const relObj = Array.isArray(rel) ? rel[0] : rel;
            if (relObj && typeof relObj === 'object') {
              const s = relObj as Record<string, unknown>;
              const id = (s.id ?? fila.servicio_id) as string | number;
              const nombre = String(s.nombre ?? '').trim();
              if (id !== undefined && id !== null && nombre) {
                const yaExiste = listaServicios.some(
                  (ex) => String(ex.id) === String(id)
                );
                if (!yaExiste) {
                  listaServicios.push({ id, nombre });
                }
              }
            }
          });
        }

        // Cargar prioridades activas ordenadas por columna orden
        const { data: prioData, error: prioError } = await supabase
          .from('prioridades')
          .select('*')
          .eq('activo', true)
          .order('orden', { ascending: true });

        if (prioError) throw new Error(prioError.message);

        const listaPrio: PrioridadItem[] = (prioData ?? []).map(
          (row: Record<string, unknown>) => ({
            id: (row.id ?? extraerNombrePrioridad(row)) as string | number,
            nombre: extraerNombrePrioridad(row),
            orden: Number(row.orden ?? 0),
            plazo_objetivo_dias: Number(row.plazo_objetivo_dias ?? 0),
            activo: Boolean(row.activo ?? true),
          })
        );

        if (!activo) return;

        setServiciosDisponibles(listaServicios);
        if (servicioAsignado) {
          setServicioSeleccionadoId(String(servicioAsignado.id));
        } else if (listaServicios.length > 0) {
          setServicioSeleccionadoId(String(listaServicios[0].id));
        } else {
          setServicioSeleccionadoId('');
        }

        setPrioridades(listaPrio);
        const normal = listaPrio.find(
          (p) => p.nombre.toLowerCase() === 'normal'
        );
        setPrioridadSeleccionada(normal?.nombre ?? listaPrio[0]?.nombre ?? '');
      } catch (err: unknown) {
        if (!activo) return;
        setErrorServidor(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los datos para crear un pedido.'
        );
      } finally {
        if (activo) setCargandoConfig(false);
      }
    };

    cargarDatosIniciales();

    return () => {
      activo = false;
    };
  }, [
    usuario.personal.id,
    usuario.personal.rol,
    usuario.personal.centro_costo_asignado,
    usuario.personal.permite_multicentro,
  ]);

  // Cerrar dropdown al hacer click afuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        contenedorBuscadorRef.current &&
        !contenedorBuscadorRef.current.contains(event.target as Node)
      ) {
        setDropdownAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Buscar ítems activos en catálogo
  const buscarItemsCatalogo = useCallback(async (termino: string) => {
    setBuscandoCatalogo(true);
    try {
      const limpio = sanitizarFiltroPostgrest(termino);
      let query = supabase
        .from('items')
        .select('id, codigo, descripcion, rubro, unidad, validado')
        .eq('activo', true)
        .order('descripcion', { ascending: true })
        .limit(25);

      if (limpio.length > 0) {
        query = query.or(`codigo.ilike.%${limpio}%,descripcion.ilike.%${limpio}%`);
      }

      const { data, error } = await query;
      if (error) {
        setErrorServidor(error.message);
        setResultadosCatalogo([]);
        return;
      }
      setResultadosCatalogo((data ?? []) as CatalogoItem[]);
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'Error al consultar el catálogo de ítems.'
      );
    } finally {
      setBuscandoCatalogo(false);
    }
  }, []);

  useEffect(() => {
    if (!dropdownAbierto) return;
    const timer = setTimeout(() => {
      buscarItemsCatalogo(busquedaItem);
    }, 200);
    return () => clearTimeout(timer);
  }, [busquedaItem, dropdownAbierto, buscarItemsCatalogo]);

  const prioridadActualObj = useMemo(
    () => prioridades.find((p) => p.nombre === prioridadSeleccionada) ?? null,
    [prioridades, prioridadSeleccionada]
  );

  const seleccionarItemDeCatalogo = (item: CatalogoItem) => {
    setItemPendiente(item);
    setCantidadPendiente('1');
    setObservacionPendiente('');
    setErrorItemPendiente(null);
    setDropdownAbierto(false);
    setBusquedaItem('');
    setTimeout(() => {
      inputCantidadPendienteRef.current?.focus();
      inputCantidadPendienteRef.current?.select();
    }, 20);
  };

  const agregarItemPendienteATabla = () => {
    if (!itemPendiente) return;
    const num = Number(cantidadPendiente.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) {
      setErrorItemPendiente('Ingresá una cantidad mayor a 0.');
      return;
    }

    const rowKey = `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItemsPedido((prev) => [
      ...prev,
      {
        rowKey,
        item: itemPendiente,
        cantidad: num,
        observaciones_item: observacionPendiente.trim(),
      },
    ]);
    setCantidadesTexto((prev) => ({ ...prev, [rowKey]: String(num) }));
    setItemPendiente(null);
    setCantidadPendiente('1');
    setObservacionPendiente('');
    setErrorItemPendiente(null);
  };

  const handleAgregarItemCreado = (
    item: CatalogoItem,
    cantidad: number,
    observacion: string
  ) => {
    const rowKey = `new-${Date.now()}-${item.id}`;
    setItemsPedido((prev) => [
      ...prev,
      {
        rowKey,
        item,
        cantidad,
        observaciones_item: observacion,
      },
    ]);
    setCantidadesTexto((prev) => ({ ...prev, [rowKey]: String(cantidad) }));
    setBusquedaItem('');
    setDropdownAbierto(false);
  };

  const actualizarCantidadFila = (rowKey: string, valorTexto: string) => {
    setCantidadesTexto((prev) => ({ ...prev, [rowKey]: valorTexto }));
    const num = Number(valorTexto.replace(',', '.'));
    setItemsPedido((prev) =>
      prev.map((fila) =>
        fila.rowKey === rowKey
          ? { ...fila, cantidad: Number.isFinite(num) ? num : 0 }
          : fila
      )
    );
  };

  const actualizarObservacionFila = (rowKey: string, obs: string) => {
    setItemsPedido((prev) =>
      prev.map((fila) =>
        fila.rowKey === rowKey ? { ...fila, observaciones_item: obs } : fila
      )
    );
  };

  const quitarFila = (rowKey: string) => {
    setItemsPedido((prev) => prev.filter((f) => f.rowKey !== rowKey));
    setCantidadesTexto((prev) => {
      const copia = { ...prev };
      delete copia[rowKey];
      return copia;
    });
  };

  const handleEnviarPedido = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviandoPedido) return;

    setErrorServidor(null);
    setMensajeExito(null);

    if (!servicioSeleccionadoId) {
      setErrorServidor(
        'No se pudo identificar el servicio para este pedido. Verificá tu centro de costo asignado.'
      );
      return;
    }

    if (!prioridadSeleccionada) {
      setErrorServidor('Seleccioná una prioridad para el pedido.');
      return;
    }

    if (itemsPedido.length === 0) {
      setErrorServidor('Debés agregar al menos un ítem antes de enviar el pedido.');
      return;
    }

    const filaInvalida = itemsPedido.find(
      (f) => !Number.isFinite(f.cantidad) || f.cantidad <= 0
    );
    if (filaInvalida) {
      setErrorServidor(
        `La cantidad del ítem "${filaInvalida.item.descripcion}" debe ser mayor a 0.`
      );
      return;
    }

    setEnviandoPedido(true);
    try {
      const servicioIdFinal = /^\d+$/.test(servicioSeleccionadoId)
        ? Number(servicioSeleccionadoId)
        : servicioSeleccionadoId;

      const payloadItems = itemsPedido.map((f) => ({
        item_id: f.item.id,
        cantidad: f.cantidad,
        observaciones_item: f.observaciones_item.trim() || null,
      }));

      const { data, error } = await supabase.rpc('crear_requerimiento', {
        p_servicio_id: servicioIdFinal,
        p_prioridad: prioridadSeleccionada,
        p_observaciones: observacionesGenerales.trim() || null,
        p_items: payloadItems,
      });

      if (error) {
        setErrorServidor(error.message);
        return;
      }

      const nroCreado = extraerNroRequerimiento(data);
      setMensajeExito(
        nroCreado !== null ? `Pedido N° ${nroCreado} creado` : 'Pedido creado correctamente'
      );

      // Limpiar formulario
      setItemsPedido([]);
      setCantidadesTexto({});
      setObservacionesGenerales('');
      setItemPendiente(null);
      setBusquedaItem('');
      const normal = prioridades.find((p) => p.nombre.toLowerCase() === 'normal');
      setPrioridadSeleccionada(normal?.nombre ?? prioridades[0]?.nombre ?? '');
      onLimpiarDuplicar();
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar el requerimiento.'
      );
    } finally {
      setEnviandoPedido(false);
    }
  };

  if (cargandoConfig) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Nuevo pedido
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Cargando servicios y prioridades disponibles...
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-8 flex items-center justify-center gap-3 text-sm text-zinc-600">
          <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
          <span>Preparando formulario...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Nuevo pedido
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Cargá los ítems necesarios para generar un requerimiento de compra.
          </p>
        </div>
      </div>

      {datosDuplicar && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700">
          <span>
            Precargado desde el pedido{' '}
            <strong className="font-mono tabular-nums text-zinc-900">
              N° {datosDuplicar.nroOrigen}
            </strong>
            . Podés ajustar cantidades, agregar o quitar ítems antes de enviarlo.
          </span>
          <button
            type="button"
            onClick={onLimpiarDuplicar}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 underline whitespace-nowrap shrink-0"
          >
            Descartar aviso
          </button>
        </div>
      )}

      {mensajeExito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <span>{mensajeExito}</span>
          </div>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="text-xs font-medium text-green-800 hover:underline shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {errorServidor && (
        <ErrorAlert
          message={errorServidor}
          onDismiss={() => setErrorServidor(null)}
        />
      )}

      <form onSubmit={handleEnviarPedido} className="space-y-6" noValidate>
        {/* Bloque 1: Servicio y Prioridad */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Servicio */}
            <div>
              <label
                htmlFor="pedido-servicio"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Servicio / Centro de costo <span className="text-[#DC2626]">*</span>
              </label>

              {(usuario.personal.rol ?? '').trim() === 'Admin_Sistema' ||
              usuario.personal.permite_multicentro ? (
                <select
                  id="pedido-servicio"
                  value={servicioSeleccionadoId}
                  onChange={(e) => setServicioSeleccionadoId(e.target.value)}
                  disabled={enviandoPedido || serviciosDisponibles.length === 0}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50"
                >
                  {serviciosDisponibles.length === 0 ? (
                    <option value="">Sin servicios habilitados</option>
                  ) : (
                    serviciosDisponibles.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.nombre}
                      </option>
                    ))
                  )}
                </select>
              ) : (
                <input
                  id="pedido-servicio"
                  type="text"
                  readOnly
                  value={nombreServicioUnico || 'Sin centro de costo asignado'}
                  className="block w-full rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm font-medium text-zinc-700 focus:outline-none cursor-default"
                />
              )}

              {!servicioSeleccionadoId && (
                <p className="mt-1.5 text-xs text-[#DC2626]">
                  No se encontró el servicio en la tabla de servicios. Contactá al administrador.
                </p>
              )}
            </div>

            {/* Prioridad */}
            <div>
              <span className="block text-sm font-medium text-zinc-800 mb-1.5">
                Prioridad <span className="text-[#DC2626]">*</span>
              </span>

              <div
                role="group"
                aria-label="Seleccionar prioridad"
                className="inline-flex flex-wrap gap-2"
              >
                {prioridades.map((p) => {
                  const esActiva = p.nombre === prioridadSeleccionada;
                  const esUrgente = p.nombre.toLowerCase() === 'urgente';

                  let clases =
                    'rounded-md border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 whitespace-nowrap shrink-0 ';

                  if (esUrgente) {
                    clases += esActiva
                      ? 'border-[#DC2626] bg-[#DC2626] text-white focus-visible:ring-[#DC2626]'
                      : 'border-red-200 bg-white text-[#DC2626] hover:bg-red-50 focus-visible:ring-[#DC2626]';
                  } else {
                    clases += esActiva
                      ? 'border-[#EF4A23] bg-[#EF4A23] text-white focus-visible:ring-[#EF4A23]'
                      : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-[#EF4A23]';
                  }

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPrioridadSeleccionada(p.nombre)}
                      aria-pressed={esActiva}
                      disabled={enviandoPedido}
                      className={clases}
                    >
                      {p.nombre}
                    </button>
                  );
                })}
              </div>

              {prioridadActualObj && (
                <p className="mt-2 text-xs text-zinc-600">
                  Plazo objetivo:{' '}
                  <span className="font-mono tabular-nums font-medium text-zinc-900">
                    {prioridadActualObj.plazo_objetivo_dias}
                  </span>{' '}
                  {prioridadActualObj.plazo_objetivo_dias === 1 ? 'día' : 'días'}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Bloque 2: Buscador e Ítems del pedido */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-900">
                Ítems del pedido
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Buscá en el catálogo por código o descripción, o dá de alta un ítem nuevo.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setModalNuevoItemAbierto(true)}
              disabled={enviandoPedido}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-[#EF4A23]" aria-hidden="true" />
              <span>Dar de alta ítem nuevo</span>
            </button>
          </div>

          {/* Buscador con autocompletado */}
          <div ref={contenedorBuscadorRef} className="relative">
            <label htmlFor="buscador-items" className="sr-only">
              Buscar ítem por código o descripción
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                id="buscador-items"
                type="text"
                value={busquedaItem}
                onFocus={() => setDropdownAbierto(true)}
                onChange={(e) => {
                  setBusquedaItem(e.target.value);
                  setDropdownAbierto(true);
                }}
                placeholder="Buscar ítem por código o descripción..."
                disabled={enviandoPedido}
                className="block w-full rounded-md border border-zinc-300 bg-white pl-10 pr-10 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
              {buscandoCatalogo && (
                <Loader2
                  className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-400"
                  aria-hidden="true"
                />
              )}
            </div>

            {dropdownAbierto && (
              <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-md border border-zinc-200 bg-white shadow-lg">
                {buscandoCatalogo && resultadosCatalogo.length === 0 ? (
                  <div className="px-4 py-4 text-sm text-zinc-500">
                    Buscando en el catálogo...
                  </div>
                ) : resultadosCatalogo.length === 0 ? (
                  <div className="px-4 py-4 text-sm text-zinc-600 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      No se encontraron ítems activos para "{busquedaItem.trim()}".
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownAbierto(false);
                        setModalNuevoItemAbierto(true);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#EF4A23] hover:underline whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Dar de alta ítem nuevo</span>
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-zinc-100" role="listbox">
                    {resultadosCatalogo.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => seleccionarItemDeCatalogo(item)}
                          className="flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {item.codigo && (
                                <span className="font-mono text-xs font-medium text-zinc-500 tabular-nums">
                                  {item.codigo}
                                </span>
                              )}
                              <span className="text-sm font-medium text-zinc-900">
                                {item.descripcion}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500">
                              <span>{item.rubro || 'Sin rubro'}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.unidad || 'Sin unidad'}</span>
                            </div>
                          </div>

                          {item.validado === false && (
                            <span className="shrink-0 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-[#D97706] whitespace-nowrap">
                              Sin validar
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Panel inline cuando se eligió un ítem del catálogo */}
          {itemPendiente && (
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {itemPendiente.codigo && (
                      <span className="font-mono text-xs font-medium text-zinc-600 tabular-nums">
                        {itemPendiente.codigo}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-zinc-900">
                      {itemPendiente.descripcion}
                    </span>
                    {itemPendiente.validado === false && (
                      <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-[#D97706]">
                        Sin validar
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {itemPendiente.rubro || 'Sin rubro'} · {itemPendiente.unidad || 'Sin unidad'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setItemPendiente(null)}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
                >
                  Cambiar ítem
                </button>
              </div>

              {errorItemPendiente && (
                <p className="text-xs font-medium text-[#DC2626]">{errorItemPendiente}</p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="cantidad-item-pendiente"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Cantidad ({itemPendiente.unidad || 'u.'}){' '}
                    <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    ref={inputCantidadPendienteRef}
                    id="cantidad-item-pendiente"
                    type="number"
                    step="any"
                    min="0.0001"
                    value={cantidadPendiente}
                    onChange={(e) => {
                      setCantidadPendiente(e.target.value);
                      setErrorItemPendiente(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        agregarItemPendienteATabla();
                      }
                    }}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label
                    htmlFor="obs-item-pendiente"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Observación del ítem (opcional)
                  </label>
                  <input
                    id="obs-item-pendiente"
                    type="text"
                    value={observacionPendiente}
                    onChange={(e) => setObservacionPendiente(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        agregarItemPendienteATabla();
                      }
                    }}
                    placeholder="Marca, medidas, nro. de parte..."
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={agregarItemPendienteATabla}
                    className="w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap"
                  >
                    Agregar ítem
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tabla de ítems agregados */}
          {itemsPedido.length === 0 ? (
            <div className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500">
              Todavía no agregaste ítems al pedido. Buscá en el catálogo arriba para empezar.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-zinc-200">
              <table className="min-w-full divide-y divide-zinc-200 text-sm">
                <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Código
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Descripción
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Unidad
                    </th>
                    <th scope="col" className="px-4 py-3 w-32">
                      Cantidad
                    </th>
                    <th scope="col" className="px-4 py-3 min-w-[180px]">
                      Observación
                    </th>
                    <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                      Quitar
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 bg-white">
                  {itemsPedido.map((fila) => {
                    const valorCant = cantidadesTexto[fila.rowKey] ?? String(fila.cantidad);
                    const cantidadInvalida =
                      !Number.isFinite(fila.cantidad) || fila.cantidad <= 0;

                    return (
                      <tr key={fila.rowKey} className="hover:bg-zinc-50/60">
                        <td className="px-4 py-3 font-mono text-xs text-zinc-600 tabular-nums whitespace-nowrap align-top">
                          {fila.item.codigo || '—'}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-zinc-900">
                              {fila.item.descripcion}
                            </span>
                            {fila.item.validado === false && (
                              <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-[#D97706] whitespace-nowrap">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                Sin validar
                              </span>
                            )}
                          </div>
                          {fila.item.rubro && (
                            <div className="mt-0.5 text-xs text-zinc-500">
                              {fila.item.rubro}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-zinc-600 whitespace-nowrap align-top">
                          {fila.item.unidad || '—'}
                        </td>
                        <td className="px-4 py-2.5 align-top">
                          <input
                            type="number"
                            step="any"
                            min="0.0001"
                            aria-label={`Cantidad para ${fila.item.descripcion}`}
                            value={valorCant}
                            onChange={(e) =>
                              actualizarCantidadFila(fila.rowKey, e.target.value)
                            }
                            disabled={enviandoPedido}
                            className={`block w-28 rounded-md border px-2.5 py-1.5 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 ${
                              cantidadInvalida
                                ? 'border-[#DC2626] bg-red-50 text-red-900 focus:ring-[#DC2626]/20'
                                : 'border-zinc-300 bg-white text-zinc-900 focus:border-[#EF4A23] focus:ring-[#EF4A23]/20'
                            }`}
                          />
                        </td>
                        <td className="px-4 py-2.5 align-top">
                          <input
                            type="text"
                            aria-label={`Observación para ${fila.item.descripcion}`}
                            value={fila.observaciones_item}
                            onChange={(e) =>
                              actualizarObservacionFila(fila.rowKey, e.target.value)
                            }
                            placeholder="Opcional"
                            disabled={enviandoPedido}
                            className="block w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right align-top">
                          <button
                            type="button"
                            onClick={() => quitarFila(fila.rowKey)}
                            disabled={enviandoPedido}
                            aria-label={`Quitar ${fila.item.descripcion}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-red-50 hover:text-[#DC2626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Bloque 3: Observaciones generales y Enviar */}
        <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-5">
          <div>
            <label
              htmlFor="pedido-observaciones"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Observaciones generales (opcional)
            </label>
            <textarea
              id="pedido-observaciones"
              rows={3}
              value={observacionesGenerales}
              onChange={(e) => setObservacionesGenerales(e.target.value)}
              placeholder="Indicaciones de entrega, referencia de equipo, obra o aclaraciones generales..."
              disabled={enviandoPedido}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50"
            />
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-zinc-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-500">
              {itemsPedido.length === 0
                ? 'Agregá al menos un ítem para poder enviar el pedido.'
                : `${itemsPedido.length} ${
                    itemsPedido.length === 1 ? 'ítem cargado' : 'ítems cargados'
                  } en este requerimiento.`}
            </p>

            <button
              type="submit"
              disabled={enviandoPedido || !servicioSeleccionadoId}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#EF4A23] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
            >
              {enviandoPedido ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Enviando pedido...</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>Enviar pedido</span>
                </>
              )}
            </button>
          </div>
        </section>
      </form>

      <NuevoItemModal
        abierto={modalNuevoItemAbierto}
        textoInicial={busquedaItem}
        onCerrar={() => setModalNuevoItemAbierto(false)}
        onItemCreado={handleAgregarItemCreado}
      />
    </div>
  );
}
