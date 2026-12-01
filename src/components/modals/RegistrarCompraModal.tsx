import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Loader2, Plus, Search, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import type {
  ProveedorItem,
  RequerimientoItemDetalle,
} from '../../types/requerimientos';
import { extraerFechaISO, obtenerFechaHoyISO } from '../../utils/formatters';
import { normalizarTexto, obtenerCantPendienteItem } from '../../utils/estados';
import { ErrorAlert } from '../ErrorAlert';

interface RegistrarCompraModalProps {
  abierto: boolean;
  titulo: string;
  nroRequerimiento: number | string | null;
  detalleIds?: Array<string | number>;
  itemsSeleccionados?: RequerimientoItemDetalle[];
  fechaPedido: string | null | undefined;
  permitirFechaAnteriorPedido?: boolean;
  onCerrar: () => void;
  onGuardado: () => Promise<void> | void;
}

export function RegistrarCompraModal({
  abierto,
  titulo,
  nroRequerimiento,
  detalleIds = [],
  itemsSeleccionados = [],
  fechaPedido,
  permitirFechaAnteriorPedido = false,
  onCerrar,
  onGuardado,
}: RegistrarCompraModalProps) {
  const [proveedores, setProveedores] = useState<ProveedorItem[]>([]);
  const [cargandoProveedores, setCargandoProveedores] = useState(false);
  const [busquedaProveedor, setBusquedaProveedor] = useState('');
  const [dropdownAbierto, setDropdownAbierto] = useState(false);
  const [proveedorSeleccionado, setProveedorSeleccionado] =
    useState<ProveedorItem | null>(null);
  const contenedorProvRef = useRef<HTMLDivElement>(null);

  // Subformulario de proveedor nuevo
  const [modoNuevoProveedor, setModoNuevoProveedor] = useState(false);
  const [nuevaRazonSocial, setNuevaRazonSocial] = useState('');
  const [nuevoCuit, setNuevoCuit] = useState('');
  const [nuevoIibb, setNuevoIibb] = useState('');
  const [nuevoDomicilio, setNuevoDomicilio] = useState('');
  const [guardandoProveedor, setGuardandoProveedor] = useState(false);
  const [columnaIibb, setColumnaIibb] = useState<'nro_iibb' | 'iibb'>('nro_iibb');

  // Campos de la compra
  const [ordenCompra, setOrdenCompra] = useState('');
  const [montoFinal, setMontoFinal] = useState('');
  const [fechaCompra, setFechaCompra] = useState('');
  const [cantidadAComprar, setCantidadAComprar] = useState('');

  const [enviando, setEnviando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  const hoyISO = obtenerFechaHoyISO();
  const fechaPedidoISO = extraerFechaISO(fechaPedido);

  const esUnSoloItem = detalleIds.length === 1 && itemsSeleccionados.length === 1;
  const itemUnico = esUnSoloItem ? itemsSeleccionados[0] : null;
  const saldoPendienteItemUnico = useMemo(() => {
    if (!itemUnico) return 0;
    return obtenerCantPendienteItem(itemUnico);
  }, [itemUnico]);
  const mostrarCampoCantidad = esUnSoloItem && saldoPendienteItemUnico > 0;

  useEffect(() => {
    if (!abierto) return;
    if (mostrarCampoCantidad) {
      setCantidadAComprar(String(saldoPendienteItemUnico));
    } else {
      setCantidadAComprar('');
    }
  }, [abierto, mostrarCampoCantidad, saldoPendienteItemUnico]);

  useEffect(() => {
    if (!abierto) return;
    setBusquedaProveedor('');
    setProveedorSeleccionado(null);
    setDropdownAbierto(false);
    setModoNuevoProveedor(false);
    setNuevaRazonSocial('');
    setNuevoCuit('');
    setNuevoIibb('');
    setNuevoDomicilio('');
    setOrdenCompra('');
    setMontoFinal('');
    setFechaCompra(hoyISO);
    setErrorMensaje(null);

    let activo = true;
    setCargandoProveedores(true);

    const cargarProveedores = async () => {
      try {
        const { data, error } = await supabase
          .from('proveedores')
          .select('*')
          .eq('activo', true)
          .order('razon_social', { ascending: true });

        if (!activo) return;
        if (error) {
          setErrorMensaje(error.message);
          return;
        }
        const lista = (data ?? []) as ProveedorItem[];
        setProveedores(lista);
        if (lista.length > 0) {
          const sample = lista[0];
          if ('iibb' in sample && !('nro_iibb' in sample)) {
            setColumnaIibb('iibb');
          } else {
            setColumnaIibb('nro_iibb');
          }
        }
      } catch (err: unknown) {
        if (!activo) return;
        setErrorMensaje(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los proveedores.'
        );
      } finally {
        if (activo) setCargandoProveedores(false);
      }
    };

    cargarProveedores();

    return () => {
      activo = false;
    };
  }, [abierto, hoyISO]);

  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !enviando && !guardandoProveedor) onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, enviando, guardandoProveedor, onCerrar]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        contenedorProvRef.current &&
        !contenedorProvRef.current.contains(event.target as Node)
      ) {
        setDropdownAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const proveedoresFiltrados = useMemo(() => {
    const q = normalizarTexto(busquedaProveedor);
    if (!q) return proveedores.slice(0, 40);
    return proveedores
      .filter((p) =>
        normalizarTexto(`${p.razon_social} ${p.cuit ?? ''}`).includes(q)
      )
      .slice(0, 40);
  }, [proveedores, busquedaProveedor]);

  if (!abierto || nroRequerimiento === null) return null;

  const handleCrearProveedor = async () => {
    if (guardandoProveedor) return;
    setErrorMensaje(null);

    const razon = nuevaRazonSocial.trim();
    if (!razon) {
      setErrorMensaje('La razón social del proveedor es obligatoria.');
      return;
    }

    setGuardandoProveedor(true);
    try {
      const construirPayload = (colIibb: 'nro_iibb' | 'iibb') => {
        const base: Record<string, unknown> = {
          razon_social: razon,
          cuit: nuevoCuit.trim() || null,
          domicilio: nuevoDomicilio.trim() || null,
          validado: true,
        };
        if (nuevoIibb.trim()) {
          base[colIibb] = nuevoIibb.trim();
        }
        return base;
      };

      let resultado = await supabase
        .from('proveedores')
        .insert(construirPayload(columnaIibb))
        .select()
        .single();

      // Si el campo IIBB tiene otro nombre (nro_iibb vs iibb), reintentar con el alternativo
      if (
        resultado.error &&
        nuevoIibb.trim() &&
        (resultado.error.code === '42703' ||
          /does not exist|no existe/i.test(resultado.error.message))
      ) {
        const altCol = columnaIibb === 'nro_iibb' ? 'iibb' : 'nro_iibb';
        resultado = await supabase
          .from('proveedores')
          .insert(construirPayload(altCol))
          .select()
          .single();
      }

      if (resultado.error) {
        setErrorMensaje(resultado.error.message);
        return;
      }

      const nuevo = resultado.data as ProveedorItem;
      setProveedores((prev) =>
        [...prev, nuevo].sort((a, b) =>
          a.razon_social.localeCompare(b.razon_social, 'es-AR')
        )
      );
      setProveedorSeleccionado(nuevo);
      setBusquedaProveedor(
        nuevo.cuit ? `${nuevo.razon_social} (${nuevo.cuit})` : nuevo.razon_social
      );
      setModoNuevoProveedor(false);
      setDropdownAbierto(false);
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error ? err.message : 'No se pudo crear el proveedor.'
      );
    } finally {
      setGuardandoProveedor(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando || guardandoProveedor) return;

    setErrorMensaje(null);

    if (!proveedorSeleccionado) {
      setErrorMensaje('Seleccioná un proveedor o agregá uno nuevo.');
      return;
    }

    let montoNum: number | null = null;
    if (montoFinal.trim() !== '') {
      const parsed = Number(montoFinal.replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMensaje('Si ingresás un monto final, debe ser mayor a 0.');
        return;
      }
      montoNum = parsed;
    }

    if (!fechaCompra) {
      setErrorMensaje('Indicá la fecha de compra.');
      return;
    }

    if (fechaCompra > hoyISO) {
      setErrorMensaje('La fecha de compra no puede ser futura.');
      return;
    }

    if (detalleIds.length === 0) {
      setErrorMensaje('Seleccioná al menos un ítem para registrar la compra.');
      return;
    }

    let cantAComprarNum: number | undefined;
    if (mostrarCampoCantidad) {
      const parsedCant = Number(cantidadAComprar.replace(',', '.'));
      if (!Number.isFinite(parsedCant) || parsedCant <= 0) {
        setErrorMensaje('La cantidad a comprar debe ser mayor a 0.');
        return;
      }
      if (parsedCant > saldoPendienteItemUnico + 1e-9) {
        setErrorMensaje(
          `La cantidad a comprar no puede superar el saldo pendiente (${saldoPendienteItemUnico}).`
        );
        return;
      }
      cantAComprarNum = parsedCant;
    }

    setEnviando(true);
    try {
      const { error } = await supabase.rpc('gestionar_items_requerimiento', {
        p_nro: nroRequerimiento,
        p_detalle_ids: detalleIds,
        p_accion: 'COMPRAR',
        p_comentario: null,
        p_datos: {
          proveedor_id: proveedorSeleccionado.id,
          orden_compra: ordenCompra.trim() || null,
          monto_final: montoNum,
          fecha_compra: fechaCompra,
          ...(mostrarCampoCantidad && cantAComprarNum !== undefined
            ? { cantidad_a_comprar: cantAComprarNum }
            : {}),
        },
      });

      if (error) {
        setErrorMensaje(error.message);
        return;
      }

      await onGuardado();
      onCerrar();
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error ? err.message : 'No se pudo registrar la compra.'
      );
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-registrar-compra"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !enviando && !guardandoProveedor && onCerrar()}
        aria-hidden="true"
      />

      <div className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="titulo-registrar-compra" className="text-base font-semibold text-zinc-900">
              {titulo}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Pedido N° <span className="font-mono tabular-nums">{nroRequerimiento}</span>
              {detalleIds.length > 0 && (
                <>
                  {' · '}
                  <span className="font-mono tabular-nums">{detalleIds.length}</span>{' '}
                  {detalleIds.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'}
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando || guardandoProveedor}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4" noValidate>
          {errorMensaje && (
            <ErrorAlert
              message={errorMensaje}
              onDismiss={() => setErrorMensaje(null)}
            />
          )}

          {/* Selector con búsqueda de proveedor */}
          <div ref={contenedorProvRef} className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="compra-proveedor-busqueda"
                className="block text-sm font-medium text-zinc-800"
              >
                Proveedor <span className="text-[#DC2626]">*</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setModoNuevoProveedor((prev) => !prev);
                  setDropdownAbierto(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#EF4A23] hover:underline whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {modoNuevoProveedor ? 'Elegir existente' : 'Agregar proveedor nuevo'}
                </span>
              </button>
            </div>

            {!modoNuevoProveedor ? (
              <>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    id="compra-proveedor-busqueda"
                    type="text"
                    value={busquedaProveedor}
                    onFocus={() => setDropdownAbierto(true)}
                    onChange={(e) => {
                      setBusquedaProveedor(e.target.value);
                      setProveedorSeleccionado(null);
                      setDropdownAbierto(true);
                    }}
                    placeholder={
                      cargandoProveedores
                        ? 'Cargando proveedores...'
                        : 'Buscar por razón social o CUIT...'
                    }
                    disabled={cargandoProveedores || enviando}
                    className="block w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>

                {proveedorSeleccionado && (
                  <p className="mt-1 text-xs text-zinc-600">
                    Seleccionado: <strong className="text-zinc-900">{proveedorSeleccionado.razon_social}</strong>
                    {proveedorSeleccionado.cuit ? ` · CUIT ${proveedorSeleccionado.cuit}` : ''}
                  </p>
                )}

                {dropdownAbierto && !cargandoProveedores && (
                  <div className="absolute left-0 right-0 z-20 mt-1 max-h-52 overflow-y-auto rounded-md border border-zinc-200 bg-white shadow-lg">
                    {proveedoresFiltrados.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-zinc-600 flex items-center justify-between gap-2">
                        <span>No se encontraron proveedores.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setNuevaRazonSocial(busquedaProveedor.trim());
                            setModoNuevoProveedor(true);
                            setDropdownAbierto(false);
                          }}
                          className="font-semibold text-[#EF4A23] hover:underline whitespace-nowrap"
                        >
                          Agregar proveedor nuevo
                        </button>
                      </div>
                    ) : (
                      <ul className="divide-y divide-zinc-100">
                        {proveedoresFiltrados.map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setProveedorSeleccionado(p);
                                setBusquedaProveedor(
                                  p.cuit ? `${p.razon_social} (${p.cuit})` : p.razon_social
                                );
                                setDropdownAbierto(false);
                              }}
                              className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm hover:bg-zinc-50"
                            >
                              <span className="font-medium text-zinc-900 truncate">
                                {p.razon_social}
                              </span>
                              {p.cuit && (
                                <span className="font-mono text-xs text-zinc-500 tabular-nums shrink-0">
                                  {p.cuit}
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-3.5">
                <p className="text-xs font-semibold text-zinc-800">
                  Nuevo proveedor
                </p>

                <div>
                  <label
                    htmlFor="prov-razon"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Razón social <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="prov-razon"
                    type="text"
                    value={nuevaRazonSocial}
                    onChange={(e) => setNuevaRazonSocial(e.target.value)}
                    placeholder="Ej: Hidráulica Sur S.A."
                    disabled={guardandoProveedor}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prov-cuit"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      CUIT (opcional)
                    </label>
                    <input
                      id="prov-cuit"
                      type="text"
                      value={nuevoCuit}
                      onChange={(e) => setNuevoCuit(e.target.value)}
                      placeholder="30-12345678-9"
                      disabled={guardandoProveedor}
                      className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-mono text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prov-iibb"
                      className="block text-xs font-medium text-zinc-700 mb-1"
                    >
                      N° IIBB (opcional)
                    </label>
                    <input
                      id="prov-iibb"
                      type="text"
                      value={nuevoIibb}
                      onChange={(e) => setNuevoIibb(e.target.value)}
                      disabled={guardandoProveedor}
                      className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-mono text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="prov-domicilio"
                    className="block text-xs font-medium text-zinc-700 mb-1"
                  >
                    Domicilio (opcional)
                  </label>
                  <input
                    id="prov-domicilio"
                    type="text"
                    value={nuevoDomicilio}
                    onChange={(e) => setNuevoDomicilio(e.target.value)}
                    disabled={guardandoProveedor}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setModoNuevoProveedor(false)}
                    disabled={guardandoProveedor}
                    className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleCrearProveedor}
                    disabled={guardandoProveedor}
                    className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
                  >
                    {guardandoProveedor && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>Guardar proveedor</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {mostrarCampoCantidad && itemUnico && (
            <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-3.5 space-y-2">
              <div className="text-xs text-zinc-600">
                Ítem:{' '}
                <span className="font-medium text-zinc-900">
                  {itemUnico.codigo ? `${itemUnico.codigo} · ` : ''}
                  {itemUnico.descripcion ?? itemUnico.item_descripcion ?? 'Ítem seleccionado'}
                </span>
              </div>
              <div>
                <label
                  htmlFor="compra-cantidad"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Cantidad a comprar <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="compra-cantidad"
                  type="number"
                  step="any"
                  min="0.000001"
                  max={saldoPendienteItemUnico}
                  required
                  value={cantidadAComprar}
                  onChange={(e) => setCantidadAComprar(e.target.value)}
                  disabled={enviando}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
                <p className="mt-1 text-xs text-zinc-500">
                  Saldo pendiente:{' '}
                  <span className="font-mono tabular-nums font-medium text-zinc-700">
                    {saldoPendienteItemUnico}
                  </span>
                  {itemUnico.unidad ? ` ${itemUnico.unidad}` : ''} (pedido:{' '}
                  <span className="font-mono tabular-nums">{itemUnico.cantidad}</span>).
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="compra-orden"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Orden de compra (opcional)
              </label>
              <input
                id="compra-orden"
                type="text"
                value={ordenCompra}
                onChange={(e) => setOrdenCompra(e.target.value)}
                placeholder="Ej: OC-2026-0142"
                disabled={enviando}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>

            <div>
              <label
                htmlFor="compra-monto"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Monto final ($) (opcional)
              </label>
              <input
                id="compra-monto"
                type="number"
                step="any"
                min="0.01"
                value={montoFinal}
                onChange={(e) => setMontoFinal(e.target.value)}
                placeholder="0.00"
                disabled={enviando}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="compra-fecha"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Fecha de compra <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="compra-fecha"
              type="date"
              required
              value={fechaCompra}
              max={hoyISO}
              onChange={(e) => setFechaCompra(e.target.value)}
              disabled={enviando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              disabled={enviando || guardandoProveedor}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando || guardandoProveedor || modoNuevoProveedor}
              className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60 whitespace-nowrap"
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{enviando ? 'Guardando...' : 'Confirmar compra'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
