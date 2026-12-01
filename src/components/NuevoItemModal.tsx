import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { supabase } from '../config/supabase';
import type { CatalogoItem } from '../types/requerimientos';
import { ErrorAlert } from './ErrorAlert';

interface NuevoItemModalProps {
  abierto: boolean;
  textoInicial?: string;
  onCerrar: () => void;
  onItemCreado: (item: CatalogoItem, cantidad: number, observacion: string) => void;
}

interface UnidadOpcion {
  codigo: string;
  descripcion: string | null;
}

function extraerNombreRubro(row: Record<string, unknown>): string {
  const candidato = row.nombre ?? row.rubro ?? row.descripcion ?? row.id;
  return candidato !== null && candidato !== undefined ? String(candidato).trim() : '';
}

export function NuevoItemModal({
  abierto,
  textoInicial = '',
  onCerrar,
  onItemCreado,
}: NuevoItemModalProps) {
  const [descripcion, setDescripcion] = useState('');
  const [rubro, setRubro] = useState('');
  const [unidad, setUnidad] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [observacion, setObservacion] = useState('');

  const [rubros, setRubros] = useState<string[]>([]);
  const [unidades, setUnidades] = useState<UnidadOpcion[]>([]);
  const [cargandoListas, setCargandoListas] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;

    setDescripcion(textoInicial.trim());
    setRubro('');
    setUnidad('');
    setCantidad('1');
    setObservacion('');
    setErrorMensaje(null);

    let activo = true;
    setCargandoListas(true);

    Promise.all([
      supabase.from('rubros').select('nombre, activo').eq('activo', true),
      supabase.from('unidades').select('codigo, descripcion, activo').eq('activo', true),
    ])
      .then(([resRubros, resUnidades]) => {
        if (!activo) return;

        if (resRubros.error) {
          setErrorMensaje(resRubros.error.message);
          return;
        }
        if (resUnidades.error) {
          setErrorMensaje(resUnidades.error.message);
          return;
        }

        const listaRubros = (resRubros.data ?? [])
          .filter((r: Record<string, unknown>) => r.activo !== false)
          .map((r: Record<string, unknown>) => extraerNombreRubro(r))
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b, 'es-AR'));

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

        const listaUnidades = Array.from(mapaUnidades.values()).sort((a, b) =>
          a.codigo.localeCompare(b.codigo, 'es-AR')
        );

        setRubros(Array.from(new Set(listaRubros)));
        setUnidades(listaUnidades);
      })
      .catch((err: unknown) => {
        if (!activo) return;
        setErrorMensaje(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los rubros y unidades.'
        );
      })
      .finally(() => {
        if (activo) setCargandoListas(false);
      });

    return () => {
      activo = false;
    };
  }, [abierto, textoInicial]);

  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !guardando) onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, guardando, onCerrar]);

  if (!abierto) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardando) return;

    setErrorMensaje(null);
    const descLimpia = descripcion.trim();

    if (!descLimpia) {
      setErrorMensaje('La descripción del ítem es obligatoria.');
      return;
    }
    if (!rubro) {
      setErrorMensaje('Seleccioná un rubro.');
      return;
    }
    if (!unidad) {
      setErrorMensaje('Seleccioná una unidad.');
      return;
    }

    const cantNum = Number(cantidad.replace(',', '.'));
    if (!Number.isFinite(cantNum) || cantNum <= 0) {
      setErrorMensaje('La cantidad debe ser un número mayor a 0.');
      return;
    }

    setGuardando(true);
    try {
      const { data, error } = await supabase
        .from('items')
        .insert({
          descripcion: descLimpia,
          rubro,
          unidad,
          validado: false,
        })
        .select()
        .single();

      if (error) {
        const esDuplicado =
          error.code === '23505' ||
          /duplicate|unique|duplicad|ya existe/i.test(error.message);

        setErrorMensaje(
          esDuplicado
            ? 'Ese ítem ya existe, buscalo en el catálogo'
            : error.message
        );
        return;
      }

      const itemCreado = data as CatalogoItem;
      onItemCreado(itemCreado, cantNum, observacion.trim());
      onCerrar();
    } catch (err: unknown) {
      setErrorMensaje(
        err instanceof Error
          ? err.message
          : 'No se pudo dar de alta el ítem nuevo.'
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-nuevo-item"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !guardando && onCerrar()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="titulo-nuevo-item" className="text-base font-semibold text-zinc-900">
              Dar de alta ítem nuevo
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Se creará como «Sin validar» y se agregará directamente a tu pedido.
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando}
            aria-label="Cerrar ventana"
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

          <div>
            <label
              htmlFor="nuevo-item-descripcion"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Descripción <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="nuevo-item-descripcion"
              type="text"
              required
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej: Filtro hidráulico de alta presión 10 micrones"
              disabled={guardando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="nuevo-item-rubro"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Rubro <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="nuevo-item-rubro"
                required
                value={rubro}
                onChange={(e) => setRubro(e.target.value)}
                disabled={cargandoListas || guardando}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50"
              >
                <option value="">
                  {cargandoListas ? 'Cargando rubros...' : 'Seleccionar rubro'}
                </option>
                {rubros.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="nuevo-item-unidad"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Unidad <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="nuevo-item-unidad"
                required
                value={unidad}
                onChange={(e) => setUnidad(e.target.value)}
                disabled={cargandoListas || guardando}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50"
              >
                <option value="">
                  {cargandoListas ? 'Cargando unidades...' : 'Seleccionar unidad'}
                </option>
                {unidades.map((u) => (
                  <option key={u.codigo} value={u.codigo}>
                    {u.descripcion ? `${u.codigo} — ${u.descripcion}` : u.codigo}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-zinc-100 pt-4">
            <div>
              <label
                htmlFor="nuevo-item-cantidad"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Cantidad <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="nuevo-item-cantidad"
                type="number"
                step="any"
                min="0.0001"
                required
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                disabled={guardando}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="nuevo-item-observacion"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Observación del ítem (opcional)
              </label>
              <input
                id="nuevo-item-observacion"
                type="text"
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                placeholder="Especificación, marca sugerida, etc."
                disabled={guardando}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || cargandoListas}
              className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-60 whitespace-nowrap"
            >
              {guardando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{guardando ? 'Guardando...' : 'Crear y agregar al pedido'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
