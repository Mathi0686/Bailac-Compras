import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Plus } from 'lucide-react';
import { supabase } from '../../config/supabase';
import type { RubroUnidadItem, UnidadAdmin } from '../../types/admin';
import { ConfirmacionModal, type ConfigConfirmacion } from '../ConfirmacionModal';
import { ErrorAlert } from '../ErrorAlert';

function mapearFilas(
  rows: Array<Record<string, unknown>>,
  campoPreferido: string
): RubroUnidadItem[] {
  return rows
    .map((r) => {
      const campo =
        'nombre' in r
          ? 'nombre'
          : 'descripcion' in r
            ? 'descripcion'
            : campoPreferido in r
              ? campoPreferido
              : 'nombre';
      const nombre = String(r.nombre ?? r[campo] ?? '').trim();
      return {
        id: nombre,
        nombre,
        activo: r.activo !== false,
        campoNombre: campo,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-AR'));
}

function mapearUnidades(rows: Array<Record<string, unknown>>): UnidadAdmin[] {
  return rows
    .map((r) => {
      const codigo = String(r.codigo ?? '').trim();
      const descRaw =
        r.descripcion !== null && r.descripcion !== undefined
          ? String(r.descripcion).trim()
          : '';
      return {
        codigo,
        descripcion: descRaw ? descRaw : null,
        activo: r.activo !== false,
      };
    })
    .filter((u) => u.codigo !== '')
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es-AR'));
}

export function RubrosUnidadesTab() {
  const [rubros, setRubros] = useState<RubroUnidadItem[]>([]);
  const [unidades, setUnidades] = useState<UnidadAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [nuevoRubro, setNuevoRubro] = useState('');
  const [agregandoRubro, setAgregandoRubro] = useState(false);

  const [nuevoCodigoUnidad, setNuevoCodigoUnidad] = useState('');
  const [nuevaDescripcionUnidad, setNuevaDescripcionUnidad] = useState('');
  const [agregandoUnidad, setAgregandoUnidad] = useState(false);

  const [confirmacion, setConfirmacion] = useState<ConfigConfirmacion | null>(null);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const [resR, resU] = await Promise.all([
        supabase.from('rubros').select('nombre, activo'),
        supabase.from('unidades').select('codigo, descripcion, activo'),
      ]);

      if (resR.error) {
        setErrorServidor(resR.error.message);
        return;
      }
      if (resU.error) {
        setErrorServidor(resU.error.message);
        return;
      }

      setRubros(
        mapearFilas((resR.data ?? []) as Array<Record<string, unknown>>, 'rubro')
      );
      setUnidades(
        mapearUnidades((resU.data ?? []) as Array<Record<string, unknown>>)
      );
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar rubros y unidades.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const handleAgregarRubro = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (agregandoRubro) return;
    setErrorServidor(null);
    setMensajeExito(null);

    const nombre = nuevoRubro.trim();
    if (!nombre) {
      setErrorServidor('Ingresá el nombre del rubro.');
      return;
    }

    setAgregandoRubro(true);
    try {
      const { error } = await supabase
        .from('rubros')
        .insert({ nombre, activo: true });

      if (error) {
        const esDuplicado =
          error.code === '23505' ||
          /duplicate|unique|primary key|duplicad|ya existe/i.test(error.message);
        setErrorServidor(
          esDuplicado ? `El rubro «${nombre}» ya existe.` : error.message
        );
        return;
      }

      setNuevoRubro('');
      setMensajeExito(`Rubro «${nombre}» agregado.`);
      await cargarTodo();
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error ? err.message : 'No se pudo agregar el rubro.'
      );
    } finally {
      setAgregandoRubro(false);
    }
  };

  const handleAgregarUnidad = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (agregandoUnidad) return;
    setErrorServidor(null);
    setMensajeExito(null);

    const codigo = nuevoCodigoUnidad.trim().toUpperCase();
    const descripcionLimpia = nuevaDescripcionUnidad.trim();

    if (!codigo) {
      setErrorServidor(
        'Ingresá el código o diminutivo de la unidad (ej. UN, LT, KG, CJ).'
      );
      return;
    }

    setAgregandoUnidad(true);
    try {
      const { error } = await supabase.from('unidades').insert({
        codigo,
        descripcion: descripcionLimpia ? descripcionLimpia : null,
        activo: true,
      });

      if (error) {
        const esDuplicado =
          error.code === '23505' ||
          /duplicate|unique|primary key|duplicad|ya existe/i.test(error.message);

        setErrorServidor(
          esDuplicado
            ? `El código de unidad «${codigo}» ya existe.`
            : error.message
        );
        return;
      }

      setNuevoCodigoUnidad('');
      setNuevaDescripcionUnidad('');
      setMensajeExito(
        descripcionLimpia
          ? `Unidad «${codigo} — ${descripcionLimpia}» agregada.`
          : `Unidad «${codigo}» agregada.`
      );
      await cargarTodo();
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error ? err.message : 'No se pudo agregar la unidad.'
      );
    } finally {
      setAgregandoUnidad(false);
    }
  };

  const toggleItem = (
    tabla: 'rubros',
    item: RubroUnidadItem
  ) => {
    const nuevoEstado = !item.activo;
    setConfirmacion({
      titulo: nuevoEstado ? 'Activar rubro' : 'Desactivar rubro',
      mensaje: nuevoEstado
        ? `¿Confirmás activar «${item.nombre}»?`
        : `¿Confirmás desactivar «${item.nombre}»? No se eliminará ningún registro histórico.`,
      textoConfirmar: nuevoEstado ? 'Activar' : 'Desactivar',
      variante: nuevoEstado ? 'verde' : 'rojo',
      onConfirmar: async () => {
        const { error } = await supabase
          .from(tabla)
          .update({ activo: nuevoEstado })
          .eq('nombre', item.nombre);
        return { error: error?.message ?? null };
      },
    });
  };

  const toggleUnidad = (unidad: UnidadAdmin) => {
    const nuevoEstado = !unidad.activo;
    const etiqueta = unidad.descripcion
      ? `${unidad.codigo} (${unidad.descripcion})`
      : unidad.codigo;
    setConfirmacion({
      titulo: nuevoEstado ? 'Activar unidad' : 'Desactivar unidad',
      mensaje: nuevoEstado
        ? `¿Confirmás activar «${etiqueta}»?`
        : `¿Confirmás desactivar «${etiqueta}»? No se eliminará ningún registro histórico.`,
      textoConfirmar: nuevoEstado ? 'Activar' : 'Desactivar',
      variante: nuevoEstado ? 'verde' : 'rojo',
      onConfirmar: async () => {
        const { error } = await supabase
          .from('unidades')
          .update({ activo: nuevoEstado })
          .eq('codigo', unidad.codigo);
        return { error: error?.message ?? null };
      },
    });
  };

  return (
    <div className="space-y-4">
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Rubros */}
        <section className="rounded-lg border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-5 py-4">
            <h2 className="text-base font-semibold text-zinc-900">Rubros</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Categorías disponibles para ítems del catálogo.
            </p>
          </div>

          <form
            onSubmit={handleAgregarRubro}
            className="flex gap-2 border-b border-zinc-100 p-4"
            noValidate
          >
            <input
              type="text"
              value={nuevoRubro}
              onChange={(e) => setNuevoRubro(e.target.value)}
              placeholder="Nuevo rubro..."
              aria-label="Nombre del nuevo rubro"
              disabled={agregandoRubro}
              className="block flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
            <button
              type="submit"
              disabled={agregandoRubro}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4A23] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60 whitespace-nowrap"
            >
              {agregandoRubro ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Agregar</span>
            </button>
          </form>

          {cargando ? (
            <div className="p-6 text-center text-sm text-zinc-500">
              Cargando rubros...
            </div>
          ) : rubros.length === 0 ? (
            <div className="p-6 text-center text-sm text-zinc-500">
              Sin rubros registrados.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 max-h-[420px] overflow-y-auto">
              {rubros.map((r) => (
                <li
                  key={r.nombre}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`font-medium truncate ${
                        r.activo ? 'text-zinc-900' : 'text-zinc-400 line-through'
                      }`}
                    >
                      {r.nombre}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[11px] font-medium shrink-0 ${
                        r.activo
                          ? 'border-green-200 bg-green-50 text-[#16A34A]'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-500'
                      }`}
                    >
                      {r.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleItem('rubros', r)}
                    className={`rounded border px-2.5 py-1 text-xs font-medium shrink-0 ${
                      r.activo
                        ? 'border-red-200 bg-white text-[#DC2626] hover:bg-red-50'
                        : 'border-green-200 bg-white text-[#16A34A] hover:bg-green-50'
                    }`}
                  >
                    {r.activo ? 'Desactivar' : 'Activar'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Unidades */}
        <section className="rounded-lg border border-zinc-200 bg-white">
          <div className="border-b border-zinc-200 px-5 py-4">
            <h2 className="text-base font-semibold text-zinc-900">Unidades</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Unidades de medida para los pedidos de compra.
            </p>
          </div>

          <form
            onSubmit={handleAgregarUnidad}
            className="flex flex-col gap-2 border-b border-zinc-100 p-4 sm:flex-row sm:items-center"
            noValidate
          >
            <input
              type="text"
              value={nuevoCodigoUnidad}
              onChange={(e) => setNuevoCodigoUnidad(e.target.value)}
              placeholder="Código / Diminutivo (ej. UN, LT)"
              aria-label="Código o diminutivo de la unidad"
              required
              disabled={agregandoUnidad}
              className="block w-full sm:w-44 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono uppercase text-zinc-900 placeholder:normal-case placeholder:font-sans placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
            <input
              type="text"
              value={nuevaDescripcionUnidad}
              onChange={(e) => setNuevaDescripcionUnidad(e.target.value)}
              placeholder="Descripción (ej. Litro, opcional)"
              aria-label="Descripción de la unidad"
              disabled={agregandoUnidad}
              className="block flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
            <button
              type="submit"
              disabled={agregandoUnidad}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#EF4A23] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60 whitespace-nowrap"
            >
              {agregandoUnidad ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Agregar</span>
            </button>
          </form>

          {cargando ? (
            <div className="p-6 text-center text-sm text-zinc-500">
              Cargando unidades...
            </div>
          ) : unidades.length === 0 ? (
            <div className="p-6 text-center text-sm text-zinc-500">
              Sin unidades registradas.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 max-h-[420px] overflow-y-auto">
              {unidades.map((u) => (
                <li
                  key={u.codigo}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`font-mono font-semibold shrink-0 ${
                        u.activo ? 'text-zinc-900' : 'text-zinc-400 line-through'
                      }`}
                    >
                      {u.codigo}
                    </span>
                    {u.descripcion && (
                      <span
                        className={`truncate ${
                          u.activo ? 'text-zinc-600' : 'text-zinc-400 line-through'
                        }`}
                      >
                        — {u.descripcion}
                      </span>
                    )}
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[11px] font-medium shrink-0 ${
                        u.activo
                          ? 'border-green-200 bg-green-50 text-[#16A34A]'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-500'
                      }`}
                    >
                      {u.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleUnidad(u)}
                    className={`rounded border px-2.5 py-1 text-xs font-medium shrink-0 ${
                      u.activo
                        ? 'border-red-200 bg-white text-[#DC2626] hover:bg-red-50'
                        : 'border-green-200 bg-white text-[#16A34A] hover:bg-green-50'
                    }`}
                  >
                    {u.activo ? 'Desactivar' : 'Activar'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmacionModal
        config={confirmacion}
        onCerrar={() => setConfirmacion(null)}
        onExito={() => {
          setMensajeExito('Estado actualizado correctamente.');
          cargarTodo();
        }}
      />
    </div>
  );
}
