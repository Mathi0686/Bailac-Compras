import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import type { RequerimientoItemDetalle } from '../../types/requerimientos';
import {
  obtenerCantCompradaItem,
  obtenerCantPendienteEntregaItem,
} from '../../utils/estados';
import { obtenerFechaHoyISO } from '../../utils/formatters';
import { ErrorAlert } from '../ErrorAlert';

interface RegistrarEntregaModalProps {
  abierto: boolean;
  nroRequerimiento: number | string | null;
  detalleIds?: Array<string | number>;
  itemsSeleccionados?: RequerimientoItemDetalle[];
  onCerrar: () => void;
  onGuardado: () => Promise<void> | void;
}

export function RegistrarEntregaModal({
  abierto,
  nroRequerimiento,
  detalleIds = [],
  itemsSeleccionados = [],
  onCerrar,
  onGuardado,
}: RegistrarEntregaModalProps) {
  const [fecha, setFecha] = useState('');
  const [cantidadAEntregar, setCantidadAEntregar] = useState('');
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  const hoyISO = obtenerFechaHoyISO();

  const esUnSoloItem = detalleIds.length === 1 && itemsSeleccionados.length === 1;
  const itemUnico = esUnSoloItem ? itemsSeleccionados[0] : null;
  const saldoPendienteEntregaItemUnico = useMemo(() => {
    if (!itemUnico) return 0;
    return obtenerCantPendienteEntregaItem(itemUnico);
  }, [itemUnico]);
  const mostrarCampoCantidad = esUnSoloItem && saldoPendienteEntregaItemUnico > 0;

  useEffect(() => {
    if (!abierto) return;
    setFecha(hoyISO);
    if (mostrarCampoCantidad) {
      setCantidadAEntregar(String(saldoPendienteEntregaItemUnico));
    } else {
      setCantidadAEntregar('');
    }
    setComentario('');
    setErrorMensaje(null);
  }, [abierto, hoyISO, mostrarCampoCantidad, saldoPendienteEntregaItemUnico]);

  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !enviando) onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, enviando, onCerrar]);

  if (!abierto || nroRequerimiento === null) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;
    setErrorMensaje(null);

    if (!fecha) {
      setErrorMensaje('Indicá la fecha de entrega.');
      return;
    }
    if (fecha > hoyISO) {
      setErrorMensaje('La fecha de entrega no puede ser futura.');
      return;
    }
    if (detalleIds.length === 0) {
      setErrorMensaje('Seleccioná al menos un ítem para registrar la entrega.');
      return;
    }

    let cantAEntregarNum: number | undefined;
    if (mostrarCampoCantidad) {
      const parsedCant = Number(cantidadAEntregar.replace(',', '.'));
      if (!Number.isFinite(parsedCant) || parsedCant <= 0) {
        setErrorMensaje('La cantidad a entregar debe ser mayor a 0.');
        return;
      }
      if (parsedCant > saldoPendienteEntregaItemUnico + 1e-9) {
        setErrorMensaje(
          `La cantidad a entregar no puede superar el saldo pendiente de entrega (${saldoPendienteEntregaItemUnico}).`
        );
        return;
      }
      cantAEntregarNum = parsedCant;
    }

    setEnviando(true);
    try {
      const { error } = await supabase.rpc('gestionar_items_requerimiento', {
        p_nro: nroRequerimiento,
        p_detalle_ids: detalleIds,
        p_accion: 'ENTREGAR',
        p_comentario: comentario.trim() || null,
        p_datos: {
          fecha_entrega: fecha,
          ...(mostrarCampoCantidad && cantAEntregarNum !== undefined
            ? { cantidad_a_entregar: cantAEntregarNum }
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
        err instanceof Error ? err.message : 'No se pudo registrar la entrega.'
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
      aria-labelledby="titulo-registrar-entrega"
    >
      <div
        className="fixed inset-0 bg-zinc-900/45"
        onClick={() => !enviando && onCerrar()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 id="titulo-registrar-entrega" className="text-base font-semibold text-zinc-900">
              Registrar entrega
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
            disabled={enviando}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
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
                  htmlFor="entrega-cantidad"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Cantidad a entregar <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="entrega-cantidad"
                  type="number"
                  step="any"
                  min="0.000001"
                  max={saldoPendienteEntregaItemUnico}
                  required
                  value={cantidadAEntregar}
                  onChange={(e) => setCantidadAEntregar(e.target.value)}
                  disabled={enviando}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
                <p className="mt-1 text-xs text-zinc-500">
                  Pendiente de entrega:{' '}
                  <span className="font-mono tabular-nums font-medium text-zinc-700">
                    {saldoPendienteEntregaItemUnico}
                  </span>
                  {itemUnico.unidad ? ` ${itemUnico.unidad}` : ''} (comprado:{' '}
                  <span className="font-mono tabular-nums">
                    {obtenerCantCompradaItem(itemUnico)}
                  </span>
                  ).
                </p>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="entrega-fecha"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Fecha de entrega <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="entrega-fecha"
              type="date"
              required
              value={fecha}
              max={hoyISO}
              onChange={(e) => setFecha(e.target.value)}
              disabled={enviando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
          </div>

          <div>
            <label
              htmlFor="entrega-comentario"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Comentario (opcional)
            </label>
            <textarea
              id="entrega-comentario"
              rows={3}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              placeholder="Remito, receptor, observaciones de la entrega..."
              disabled={enviando}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onCerrar}
              disabled={enviando}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60 whitespace-nowrap"
            >
              {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{enviando ? 'Guardando...' : 'Confirmar entrega'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
