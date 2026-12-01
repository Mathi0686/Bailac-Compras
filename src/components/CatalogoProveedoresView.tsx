import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building,
  CheckCircle2,
  Edit3,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { supabase } from '../config/supabase';
import type { CatalogoItem, ProveedorItem } from '../types/requerimientos';
import { normalizarTexto } from '../utils/estados';
import { ConfirmacionModal, type ConfigConfirmacion } from './ConfirmacionModal';
import { ErrorAlert } from './ErrorAlert';

type TabCatalogoId = 'items' | 'proveedores';

interface UnidadOpcion {
  codigo: string;
  descripcion: string | null;
}

function extraerNombreRubro(row: Record<string, unknown>): string {
  const val = row.nombre ?? row.rubro ?? row.descripcion ?? row.id;
  return val !== null && val !== undefined ? String(val).trim() : '';
}

export function CatalogoProveedoresView() {
  const [tabActiva, setTabActiva] = useState<TabCatalogoId>('items');
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<ConfigConfirmacion | null>(null);

  // ---------------- ÍTEMS ----------------
  const [items, setItems] = useState<CatalogoItem[]>([]);
  const [rubros, setRubros] = useState<string[]>([]);
  const [unidades, setUnidades] = useState<UnidadOpcion[]>([]);
  const [cargandoItems, setCargandoItems] = useState(true);
  const [busquedaItems, setBusquedaItems] = useState('');
  const [soloPendientesItems, setSoloPendientesItems] = useState(false);

  const [itemEditando, setItemEditando] = useState<CatalogoItem | null>(null);
  const [itemDesc, setItemDesc] = useState('');
  const [itemRubro, setItemRubro] = useState('');
  const [itemUnidad, setItemUnidad] = useState('');
  const [itemActivo, setItemActivo] = useState(true);
  const [guardandoItem, setGuardandoItem] = useState(false);
  const [errorModalItem, setErrorModalItem] = useState<string | null>(null);

  // ---------------- PROVEEDORES ----------------
  const [proveedores, setProveedores] = useState<ProveedorItem[]>([]);
  const [cargandoProveedores, setCargandoProveedores] = useState(true);
  const [busquedaProveedores, setBusquedaProveedores] = useState('');
  const [soloPendientesProveedores, setSoloPendientesProveedores] = useState(false);
  const [columnaIibb, setColumnaIibb] = useState<'nro_iibb' | 'iibb'>('nro_iibb');

  const [modalProvAbierto, setModalProvAbierto] = useState(false);
  const [provEditando, setProvEditando] = useState<ProveedorItem | null>(null);
  const [provRazonSocial, setProvRazonSocial] = useState('');
  const [provCuit, setProvCuit] = useState('');
  const [provIibb, setProvIibb] = useState('');
  const [provDomicilio, setProvDomicilio] = useState('');
  const [provActivo, setProvActivo] = useState(true);
  const [guardandoProv, setGuardandoProv] = useState(false);
  const [errorModalProv, setErrorModalProv] = useState<string | null>(null);

  const cargarItemsYMaestros = useCallback(async () => {
    setCargandoItems(true);
    setErrorServidor(null);
    try {
      const [resItems, resRubros, resUnidades] = await Promise.all([
        supabase
          .from('items')
          .select('id, codigo, descripcion, rubro, unidad, validado, activo')
          .order('descripcion', { ascending: true }),
        supabase.from('rubros').select('nombre, activo'),
        supabase.from('unidades').select('codigo, descripcion, activo'),
      ]);

      if (resItems.error) {
        setErrorServidor(resItems.error.message);
        return;
      }
      if (resRubros.error) {
        setErrorServidor(resRubros.error.message);
        return;
      }
      if (resUnidades.error) {
        setErrorServidor(resUnidades.error.message);
        return;
      }

      setItems((resItems.data ?? []) as CatalogoItem[]);
      setRubros(
        Array.from(
          new Set(
            (resRubros.data ?? [])
              .filter((r: Record<string, unknown>) => r.activo !== false)
              .map((r: Record<string, unknown>) => extraerNombreRubro(r))
              .filter(Boolean)
          )
        ).sort((a, b) => a.localeCompare(b, 'es-AR'))
      );

      const mapaUnidades = new Map<string, UnidadOpcion>();
      (resUnidades.data ?? [])
        .filter((u: Record<string, unknown>) => u.activo !== false)
        .forEach((u: Record<string, unknown>) => {
          const codigo = String(u.codigo ?? '').trim();
          if (!codigo) return;
          const desc =
            u.descripcion !== null && u.descripcion !== undefined
              ? String(u.descripcion).trim()
              : '';
          mapaUnidades.set(codigo, {
            codigo,
            descripcion: desc ? desc : null,
          });
        });

      setUnidades(
        Array.from(mapaUnidades.values()).sort((a, b) =>
          a.codigo.localeCompare(b.codigo, 'es-AR')
        )
      );
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error ? err.message : 'No se pudo cargar el catálogo de ítems.'
      );
    } finally {
      setCargandoItems(false);
    }
  }, []);

  const cargarProveedores = useCallback(async () => {
    setCargandoProveedores(true);
    setErrorServidor(null);
    try {
      const { data, error } = await supabase
        .from('proveedores')
        .select('*')
        .order('razon_social', { ascending: true });

      if (error) {
        setErrorServidor(error.message);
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
      setErrorServidor(
        err instanceof Error ? err.message : 'No se pudieron cargar los proveedores.'
      );
    } finally {
      setCargandoProveedores(false);
    }
  }, []);

  useEffect(() => {
    cargarItemsYMaestros();
    cargarProveedores();
  }, [cargarItemsYMaestros, cargarProveedores]);

  // Filtrado de ítems
  const itemsFiltrados = useMemo(() => {
    const q = normalizarTexto(busquedaItems);
    return items.filter((it) => {
      if (soloPendientesItems && it.validado !== false) return false;
      if (q) {
        const texto = normalizarTexto(
          `${it.codigo ?? ''} ${it.descripcion} ${it.rubro ?? ''} ${it.unidad ?? ''}`
        );
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [items, busquedaItems, soloPendientesItems]);

  const cantidadPendientesItems = useMemo(
    () => items.filter((it) => it.validado === false).length,
    [items]
  );

  // Filtrado de proveedores
  const proveedoresFiltrados = useMemo(() => {
    const q = normalizarTexto(busquedaProveedores);
    return proveedores.filter((p) => {
      if (soloPendientesProveedores && p.validado !== false) return false;
      if (q) {
        const texto = normalizarTexto(`${p.razon_social} ${p.cuit ?? ''}`);
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [proveedores, busquedaProveedores, soloPendientesProveedores]);

  const cantidadPendientesProveedores = useMemo(
    () => proveedores.filter((p) => p.validado === false).length,
    [proveedores]
  );

  // Handlers Ítems
  const abrirEditarItem = (it: CatalogoItem) => {
    setItemEditando(it);
    setItemDesc(it.descripcion ?? '');
    setItemRubro(it.rubro ?? '');
    setItemUnidad(it.unidad ?? '');
    setItemActivo(it.activo !== false);
    setErrorModalItem(null);
  };

  const handleGuardarItem = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!itemEditando || guardandoItem) return;
    setErrorModalItem(null);
    setMensajeExito(null);

    const descLimpia = itemDesc.trim();
    if (!descLimpia) {
      setErrorModalItem('La descripción es obligatoria.');
      return;
    }
    if (!itemRubro.trim()) {
      setErrorModalItem('Seleccioná un rubro.');
      return;
    }
    if (!itemUnidad.trim()) {
      setErrorModalItem('Seleccioná una unidad.');
      return;
    }

    setGuardandoItem(true);
    try {
      const { error } = await supabase
        .from('items')
        .update({
          descripcion: descLimpia,
          rubro: itemRubro.trim(),
          unidad: itemUnidad.trim(),
          activo: itemActivo,
        })
        .eq('id', itemEditando.id);

      if (error) {
        setErrorModalItem(error.message);
        return;
      }

      setItemEditando(null);
      setMensajeExito(`Ítem «${descLimpia}» actualizado correctamente.`);
      await cargarItemsYMaestros();
    } catch (err: unknown) {
      setErrorModalItem(
        err instanceof Error ? err.message : 'No se pudo actualizar el ítem.'
      );
    } finally {
      setGuardandoItem(false);
    }
  };

  const solicitarValidarItem = (it: CatalogoItem) => {
    setConfirmacion({
      titulo: 'Validar ítem',
      mensaje: `¿Confirmás validar el ítem «${it.descripcion}» en el catálogo oficial?`,
      textoConfirmar: 'Validar ítem',
      variante: 'verde',
      onConfirmar: async () => {
        const { error } = await supabase
          .from('items')
          .update({ validado: true })
          .eq('id', it.id);
        return { error: error?.message ?? null };
      },
    });
  };

  // Handlers Proveedores
  const abrirNuevoProveedor = () => {
    setProvEditando(null);
    setProvRazonSocial('');
    setProvCuit('');
    setProvIibb('');
    setProvDomicilio('');
    setProvActivo(true);
    setErrorModalProv(null);
    setModalProvAbierto(true);
  };

  const abrirEditarProveedor = (p: ProveedorItem) => {
    setProvEditando(p);
    setProvRazonSocial(p.razon_social ?? '');
    setProvCuit(p.cuit ?? '');
    setProvIibb(String(p.nro_iibb ?? p.iibb ?? ''));
    setProvDomicilio(p.domicilio ?? '');
    setProvActivo(p.activo !== false);
    setErrorModalProv(null);
    setModalProvAbierto(true);
  };

  const handleGuardarProveedor = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardandoProv) return;
    setErrorModalProv(null);
    setMensajeExito(null);

    const razon = provRazonSocial.trim();
    if (!razon) {
      setErrorModalProv('La razón social es obligatoria.');
      return;
    }

    setGuardandoProv(true);
    try {
      const construirPayload = (colIibb: 'nro_iibb' | 'iibb') => {
        const base: Record<string, unknown> = {
          razon_social: razon,
          cuit: provCuit.trim() || null,
          domicilio: provDomicilio.trim() || null,
          activo: provActivo,
        };
        base[colIibb] = provIibb.trim() || null;
        if (!provEditando) {
          base.validado = true;
        }
        return base;
      };

      let resultado = provEditando
        ? await supabase
            .from('proveedores')
            .update(construirPayload(columnaIibb))
            .eq('id', provEditando.id)
        : await supabase.from('proveedores').insert(construirPayload(columnaIibb));

      if (
        resultado.error &&
        (resultado.error.code === '42703' ||
          /does not exist|no existe/i.test(resultado.error.message))
      ) {
        const altCol = columnaIibb === 'nro_iibb' ? 'iibb' : 'nro_iibb';
        resultado = provEditando
          ? await supabase
              .from('proveedores')
              .update(construirPayload(altCol))
              .eq('id', provEditando.id)
          : await supabase.from('proveedores').insert(construirPayload(altCol));
      }

      if (resultado.error) {
        setErrorModalProv(resultado.error.message);
        return;
      }

      setModalProvAbierto(false);
      setMensajeExito(
        provEditando
          ? `Proveedor «${razon}» actualizado.`
          : `Proveedor «${razon}» agregado.`
      );
      await cargarProveedores();
    } catch (err: unknown) {
      setErrorModalProv(
        err instanceof Error ? err.message : 'No se pudo guardar el proveedor.'
      );
    } finally {
      setGuardandoProv(false);
    }
  };

  const solicitarValidarProveedor = (p: ProveedorItem) => {
    setConfirmacion({
      titulo: 'Validar proveedor',
      mensaje: `¿Confirmás validar al proveedor «${p.razon_social}»?`,
      textoConfirmar: 'Validar proveedor',
      variante: 'verde',
      onConfirmar: async () => {
        const { error } = await supabase
          .from('proveedores')
          .update({ validado: true })
          .eq('id', p.id);
        return { error: error?.message ?? null };
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Catálogo y proveedores
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Gestión, edición y validación de ítems del catálogo y padrón de proveedores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (tabActiva === 'items') cargarItemsYMaestros();
            else cargarProveedores();
          }}
          disabled={tabActiva === 'items' ? cargandoItems : cargandoProveedores}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 hover:bg-zinc-50 self-start sm:self-auto whitespace-nowrap"
        >
          <RefreshCw
            className={`h-4 w-4 ${
              (tabActiva === 'items' ? cargandoItems : cargandoProveedores)
                ? 'animate-spin'
                : ''
            }`}
            aria-hidden="true"
          />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Pestañas */}
      <div className="border-b border-zinc-200">
        <nav aria-label="Catálogo y proveedores" className="-mb-px flex gap-2">
          <button
            type="button"
            onClick={() => {
              setTabActiva('items');
              setMensajeExito(null);
            }}
            aria-current={tabActiva === 'items' ? 'page' : undefined}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              tabActiva === 'items'
                ? 'border-[#EF4A23] text-[#EF4A23]'
                : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
            }`}
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>Ítems ({items.length})</span>
            {cantidadPendientesItems > 0 && (
              <span className="font-mono text-xs text-[#D97706]">
                · {cantidadPendientesItems} sin validar
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setTabActiva('proveedores');
              setMensajeExito(null);
            }}
            aria-current={tabActiva === 'proveedores' ? 'page' : undefined}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              tabActiva === 'proveedores'
                ? 'border-[#EF4A23] text-[#EF4A23]'
                : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
            }`}
          >
            <Building className="h-4 w-4" aria-hidden="true" />
            <span>Proveedores ({proveedores.length})</span>
            {cantidadPendientesProveedores > 0 && (
              <span className="font-mono text-xs text-[#D97706]">
                · {cantidadPendientesProveedores} sin validar
              </span>
            )}
          </button>
        </nav>
      </div>

      {errorServidor && (
        <ErrorAlert
          message={errorServidor}
          onDismiss={() => setErrorServidor(null)}
        />
      )}

      {mensajeExito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <span>{mensajeExito}</span>
          </div>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="text-xs font-medium text-green-800 hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* ---------------- TAB ÍTEMS ---------------- */}
      {tabActiva === 'items' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={busquedaItems}
                onChange={(e) => setBusquedaItems(e.target.value)}
                placeholder="Buscar ítem por código, descripción, rubro o unidad..."
                aria-label="Buscar ítems"
                className="block w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>

            <label className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-800 cursor-pointer select-none self-start sm:self-auto">
              <input
                type="checkbox"
                checked={soloPendientesItems}
                onChange={(e) => setSoloPendientesItems(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
              />
              <span>Pendientes de validación</span>
            </label>
          </div>

          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
            {cargandoItems ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
                <span>Cargando ítems...</span>
              </div>
            ) : itemsFiltrados.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                No se encontraron ítems con los filtros seleccionados.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-zinc-200 text-sm">
                <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Código
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Descripción
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Rubro
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Unidad
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Validación
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Estado
                    </th>
                    <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 bg-white">
                  {itemsFiltrados.map((it) => (
                    <tr key={it.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-zinc-600 whitespace-nowrap">
                        {it.codigo || '—'}
                      </td>
                      <td className="px-4 py-3 font-medium text-zinc-900">
                        {it.descripcion}
                      </td>
                      <td className="px-4 py-3 text-zinc-700">
                        {it.rubro || '—'}
                      </td>
                      <td className="px-4 py-3 text-zinc-700 whitespace-nowrap">
                        {it.unidad || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {it.validado === false ? (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-[#D97706]">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Sin validar
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Validado
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                            it.activo !== false
                              ? 'border-green-200 bg-green-50 text-[#16A34A]'
                              : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                          }`}
                        >
                          {it.activo !== false ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        {it.validado === false && (
                          <button
                            type="button"
                            onClick={() => solicitarValidarItem(it)}
                            className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-semibold text-[#16A34A] hover:bg-green-100"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Validar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => abrirEditarItem(it)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ---------------- TAB PROVEEDORES ---------------- */}
      {tabActiva === 'proveedores' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
              <div className="relative w-full sm:max-w-md">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={busquedaProveedores}
                  onChange={(e) => setBusquedaProveedores(e.target.value)}
                  placeholder="Buscar por razón social o CUIT..."
                  aria-label="Buscar proveedores"
                  className="block w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
              </div>

              <label className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-800 cursor-pointer select-none self-start sm:self-auto">
                <input
                  type="checkbox"
                  checked={soloPendientesProveedores}
                  onChange={(e) => setSoloPendientesProveedores(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                />
                <span>Pendientes de validación</span>
              </label>
            </div>

            <button
              type="button"
              onClick={abrirNuevoProveedor}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap self-start lg:self-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nuevo proveedor</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
            {cargandoProveedores ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
                <span>Cargando proveedores...</span>
              </div>
            ) : proveedoresFiltrados.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                No se encontraron proveedores con los filtros seleccionados.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-zinc-200 text-sm">
                <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Razón social
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      CUIT
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      N° IIBB
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Domicilio
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Validación
                    </th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">
                      Estado
                    </th>
                    <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 bg-white">
                  {proveedoresFiltrados.map((p) => {
                    const iibb = p.nro_iibb ?? p.iibb;
                    return (
                      <tr key={p.id} className="hover:bg-zinc-50/70">
                        <td className="px-4 py-3 font-medium text-zinc-900">
                          {p.razon_social}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-zinc-700 whitespace-nowrap">
                          {p.cuit || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-zinc-700 whitespace-nowrap">
                          {iibb ? String(iibb) : '—'}
                        </td>
                        <td className="px-4 py-3 text-zinc-700">
                          {p.domicilio || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {p.validado === false ? (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-[#D97706]">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Sin validar
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2 py-0.5 text-xs font-medium text-[#16A34A]">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Validado
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                              p.activo !== false
                                ? 'border-green-200 bg-green-50 text-[#16A34A]'
                                : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                            }`}
                          >
                            {p.activo !== false ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {p.validado === false && (
                            <button
                              type="button"
                              onClick={() => solicitarValidarProveedor(p)}
                              className="inline-flex items-center gap-1 rounded border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-semibold text-[#16A34A] hover:bg-green-100"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Validar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => abrirEditarProveedor(p)}
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Editar</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Modal Editar Ítem */}
      {itemEditando && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-item-cat"
        >
          <div
            className="fixed inset-0 bg-zinc-900/45"
            onClick={() => !guardandoItem && setItemEditando(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div>
                <h2 id="titulo-editar-item-cat" className="text-base font-semibold text-zinc-900">
                  Editar ítem
                </h2>
                {itemEditando.codigo && (
                  <p className="mt-0.5 font-mono text-xs text-zinc-500">
                    Código {itemEditando.codigo}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setItemEditando(null)}
                disabled={guardandoItem}
                aria-label="Cerrar"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleGuardarItem} className="p-5 space-y-4" noValidate>
              {errorModalItem && (
                <ErrorAlert
                  message={errorModalItem}
                  onDismiss={() => setErrorModalItem(null)}
                />
              )}

              <div>
                <label
                  htmlFor="cat-item-desc"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Descripción <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="cat-item-desc"
                  type="text"
                  required
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  disabled={guardandoItem}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cat-item-rubro"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Rubro
                  </label>
                  <select
                    id="cat-item-rubro"
                    value={itemRubro}
                    onChange={(e) => setItemRubro(e.target.value)}
                    disabled={guardandoItem}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  >
                    <option value="">Sin rubro</option>
                    {itemRubro && !rubros.includes(itemRubro) && (
                      <option value={itemRubro}>{itemRubro}</option>
                    )}
                    {rubros.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cat-item-unidad"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Unidad
                  </label>
                  <select
                    id="cat-item-unidad"
                    value={itemUnidad}
                    onChange={(e) => setItemUnidad(e.target.value)}
                    disabled={guardandoItem}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  >
                    <option value="">Seleccionar unidad</option>
                    {itemUnidad && !unidades.some((u) => u.codigo === itemUnidad) && (
                      <option value={itemUnidad}>{itemUnidad}</option>
                    )}
                    {unidades.map((u) => (
                      <option key={u.codigo} value={u.codigo}>
                        {u.descripcion ? `${u.codigo} — ${u.descripcion}` : u.codigo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={itemActivo}
                  onChange={(e) => setItemActivo(e.target.checked)}
                  disabled={guardandoItem}
                  className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                />
                <span>Ítem activo</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setItemEditando(null)}
                  disabled={guardandoItem}
                  className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoItem}
                  className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60"
                >
                  {guardandoItem && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{guardandoItem ? 'Guardando...' : 'Guardar cambios'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Proveedor */}
      {modalProvAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-prov"
        >
          <div
            className="fixed inset-0 bg-zinc-900/45"
            onClick={() => !guardandoProv && setModalProvAbierto(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <h2 id="titulo-modal-prov" className="text-base font-semibold text-zinc-900">
                {provEditando ? 'Editar proveedor' : 'Nuevo proveedor'}
              </h2>
              <button
                type="button"
                onClick={() => setModalProvAbierto(false)}
                disabled={guardandoProv}
                aria-label="Cerrar"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleGuardarProveedor} className="p-5 space-y-4" noValidate>
              {errorModalProv && (
                <ErrorAlert
                  message={errorModalProv}
                  onDismiss={() => setErrorModalProv(null)}
                />
              )}

              <div>
                <label
                  htmlFor="cat-prov-razon"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Razón social <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="cat-prov-razon"
                  type="text"
                  required
                  value={provRazonSocial}
                  onChange={(e) => setProvRazonSocial(e.target.value)}
                  disabled={guardandoProv}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cat-prov-cuit"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    CUIT
                  </label>
                  <input
                    id="cat-prov-cuit"
                    type="text"
                    value={provCuit}
                    onChange={(e) => setProvCuit(e.target.value)}
                    placeholder="30-12345678-9"
                    disabled={guardandoProv}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cat-prov-iibb"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    N° IIBB
                  </label>
                  <input
                    id="cat-prov-iibb"
                    type="text"
                    value={provIibb}
                    onChange={(e) => setProvIibb(e.target.value)}
                    disabled={guardandoProv}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cat-prov-domicilio"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Domicilio
                </label>
                <input
                  id="cat-prov-domicilio"
                  type="text"
                  value={provDomicilio}
                  onChange={(e) => setProvDomicilio(e.target.value)}
                  disabled={guardandoProv}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={provActivo}
                  onChange={(e) => setProvActivo(e.target.checked)}
                  disabled={guardandoProv}
                  className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                />
                <span>Proveedor activo</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalProvAbierto(false)}
                  disabled={guardandoProv}
                  className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoProv}
                  className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60"
                >
                  {guardandoProv && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {guardandoProv
                      ? 'Guardando...'
                      : provEditando
                        ? 'Guardar cambios'
                        : 'Guardar proveedor'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmacionModal
        config={confirmacion}
        onCerrar={() => setConfirmacion(null)}
        onExito={() => {
          if (tabActiva === 'items') {
            setMensajeExito('Ítem validado correctamente.');
            cargarItemsYMaestros();
          } else {
            setMensajeExito('Proveedor validado correctamente.');
            cargarProveedores();
          }
        }}
      />
    </div>
  );
}
