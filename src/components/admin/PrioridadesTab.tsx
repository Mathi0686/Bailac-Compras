import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Edit3, Loader2, Plus, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import type { PrioridadAdmin } from '../../types/admin';
import { ConfirmacionModal, type ConfigConfirmacion } from '../ConfirmacionModal';
import { ErrorAlert } from '../ErrorAlert';

export function PrioridadesTab() {
  const [prioridades, setPrioridades] = useState<PrioridadAdmin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<PrioridadAdmin | null>(null);
  const [nombreOriginal, setNombreOriginal] = useState('');
  const [nombre, setNombre] = useState('');
  const [plazoDias, setPlazoDias] = useState('5');
  const [orden, setOrden] = useState('1');
  const [activo, setActivo] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const [confirmacion, setConfirmacion] = useState<ConfigConfirmacion | null>(null);

  const cargarPrioridades = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const { data, error } = await supabase
        .from('prioridades')
        .select('*')
        .order('orden', { ascending: true });

      if (error) {
        setErrorServidor(error.message);
        return;
      }

      setPrioridades((data ?? []) as PrioridadAdmin[]);
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las prioridades.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarPrioridades();
  }, [cargarPrioridades]);

  const abrirNuevo = () => {
    setEditando(null);
    setNombreOriginal('');
    setNombre('');
    setPlazoDias('5');
    const maxOrden = prioridades.reduce((acc, p) => Math.max(acc, Number(p.orden) || 0), 0);
    setOrden(String(maxOrden + 1));
    setActivo(true);
    setErrorModal(null);
    setModalAbierto(true);
  };

  const abrirEditar = (p: PrioridadAdmin) => {
    setEditando(p);
    setNombreOriginal(p.nombre ?? '');
    setNombre(p.nombre ?? '');
    setPlazoDias(String(p.plazo_objetivo_dias ?? 1));
    setOrden(String(p.orden ?? 1));
    setActivo(p.activo !== false);
    setErrorModal(null);
    setModalAbierto(true);
  };

  const handleGuardar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardando) return;
    setErrorModal(null);

    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setErrorModal('El nombre de la prioridad es obligatorio.');
      return;
    }

    const plazoNum = Number(plazoDias);
    if (!Number.isFinite(plazoNum) || plazoNum <= 0) {
      setErrorModal('El plazo objetivo en días debe ser mayor a 0.');
      return;
    }

    const ordenNum = Number(orden);
    if (!Number.isFinite(ordenNum) || ordenNum < 0) {
      setErrorModal('El orden debe ser un número válido.');
      return;
    }

    setGuardando(true);
    try {
      const payload = {
        nombre: nombreLimpio,
        plazo_objetivo_dias: plazoNum,
        orden: ordenNum,
        activo,
      };

      const { error } = editando
        ? await supabase
            .from('prioridades')
            .update(payload)
            .eq('nombre', nombreOriginal)
        : await supabase.from('prioridades').insert(payload);

      if (error) {
        setErrorModal(error.message);
        return;
      }

      setModalAbierto(false);
      setMensajeExito(
        editando
          ? `Prioridad «${nombreLimpio}» actualizada.`
          : `Prioridad «${nombreLimpio}» creada.`
      );
      await cargarPrioridades();
    } catch (err: unknown) {
      setErrorModal(
        err instanceof Error ? err.message : 'No se pudo guardar la prioridad.'
      );
    } finally {
      setGuardando(false);
    }
  };

  const solicitarToggleActivo = (p: PrioridadAdmin) => {
    const nuevoEstado = !p.activo;
    setConfirmacion({
      titulo: nuevoEstado ? 'Activar prioridad' : 'Desactivar prioridad',
      mensaje: nuevoEstado
        ? `¿Confirmás activar la prioridad «${p.nombre}»?`
        : `¿Confirmás desactivar la prioridad «${p.nombre}»?`,
      textoConfirmar: nuevoEstado ? 'Activar' : 'Desactivar',
      variante: nuevoEstado ? 'verde' : 'rojo',
      onConfirmar: async () => {
        const { error } = await supabase
          .from('prioridades')
          .update({ activo: nuevoEstado })
          .eq('nombre', p.nombre);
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

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-600">
          Niveles de prioridad, orden de visualización y plazo objetivo en días.
        </p>
        <button
          type="button"
          onClick={abrirNuevo}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nueva prioridad</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        {cargando ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
            <span>Cargando prioridades...</span>
          </div>
        ) : prioridades.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No hay prioridades registradas.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-zinc-200 text-sm">
            <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
              <tr>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Orden
                </th>
                <th scope="col" className="px-4 py-3">
                  Nombre
                </th>
                <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                  Plazo objetivo (días)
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
              {prioridades.map((p) => (
                <tr key={p.nombre} className="hover:bg-zinc-50/70">
                  <td className="px-4 py-3 font-mono tabular-nums text-zinc-600">
                    {p.orden}
                  </td>
                  <td className="px-4 py-3 font-medium text-zinc-900">
                    {p.nombre}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-800">
                    {p.plazo_objetivo_dias}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                        p.activo
                          ? 'border-green-200 bg-green-50 text-[#16A34A]'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {p.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => abrirEditar(p)}
                      className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => solicitarToggleActivo(p)}
                      className={`inline-flex items-center rounded border px-2.5 py-1 text-xs font-medium ${
                        p.activo
                          ? 'border-red-200 bg-white text-[#DC2626] hover:bg-red-50'
                          : 'border-green-200 bg-white text-[#16A34A] hover:bg-green-50'
                      }`}
                    >
                      {p.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-prioridad"
        >
          <div
            className="fixed inset-0 bg-zinc-900/45"
            onClick={() => !guardando && setModalAbierto(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <h2 id="titulo-modal-prioridad" className="text-base font-semibold text-zinc-900">
                {editando ? 'Editar prioridad' : 'Nueva prioridad'}
              </h2>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                disabled={guardando}
                aria-label="Cerrar"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleGuardar} className="p-5 space-y-4" noValidate>
              {errorModal && (
                <ErrorAlert
                  message={errorModal}
                  onDismiss={() => setErrorModal(null)}
                />
              )}

              <div>
                <label
                  htmlFor="prio-nombre"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Nombre <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="prio-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  disabled={guardando}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="prio-plazo"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Plazo objetivo (días) <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="prio-plazo"
                    type="number"
                    min="1"
                    required
                    value={plazoDias}
                    onChange={(e) => setPlazoDias(e.target.value)}
                    disabled={guardando}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prio-orden"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Orden <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="prio-orden"
                    type="number"
                    min="0"
                    required
                    value={orden}
                    onChange={(e) => setOrden(e.target.value)}
                    disabled={guardando}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  disabled={guardando}
                  className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                />
                <span>Activo</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  disabled={guardando}
                  className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60"
                >
                  {guardando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{guardando ? 'Guardando...' : 'Guardar prioridad'}</span>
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
          setMensajeExito('Estado de la prioridad actualizado.');
          cargarPrioridades();
        }}
      />
    </div>
  );
}
