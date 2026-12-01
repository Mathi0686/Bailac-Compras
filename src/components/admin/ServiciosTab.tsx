import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, Edit3, Loader2, Minus, Plus, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import type { ServicioAdmin } from '../../types/admin';
import { ConfirmacionModal, type ConfigConfirmacion } from '../ConfirmacionModal';
import { ErrorAlert } from '../ErrorAlert';

interface AdminContratoOption {
  id: string | number;
  nombre_completo: string;
}

export function ServiciosTab() {
  const [servicios, setServicios] = useState<ServicioAdmin[]>([]);
  const [adminsContrato, setAdminsContrato] = useState<AdminContratoOption[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  // Modal de creación / edición
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<ServicioAdmin | null>(null);
  const [nombre, setNombre] = useState('');
  const [orden, setOrden] = useState('1');
  const [fueraProvincia, setFueraProvincia] = useState(false);
  const [compraLocal, setCompraLocal] = useState(false);
  const [adminContratoId, setAdminContratoId] = useState('');
  const [activo, setActivo] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const [confirmacion, setConfirmacion] = useState<ConfigConfirmacion | null>(null);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const [resServ, resAdmins] = await Promise.all([
        supabase
          .from('servicios')
          .select('*')
          .order('orden', { ascending: true })
          .order('nombre', { ascending: true }),
        supabase
          .from('personal')
          .select('id, nombre_completo, rol')
          .eq('rol', 'Admin_Contrato')
          .order('nombre_completo', { ascending: true }),
      ]);

      if (resServ.error) {
        setErrorServidor(resServ.error.message);
        return;
      }
      if (resAdmins.error) {
        setErrorServidor(resAdmins.error.message);
        return;
      }

      setServicios((resServ.data ?? []) as ServicioAdmin[]);
      setAdminsContrato((resAdmins.data ?? []) as AdminContratoOption[]);
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error ? err.message : 'No se pudieron cargar los servicios.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const mapaAdmins = useMemo(() => {
    const m = new Map<string, string>();
    adminsContrato.forEach((a) => m.set(String(a.id), a.nombre_completo));
    return m;
  }, [adminsContrato]);

  const abrirNuevo = () => {
    setEditando(null);
    setNombre('');
    const maxOrden = servicios.reduce((acc, s) => Math.max(acc, Number(s.orden) || 0), 0);
    setOrden(String(maxOrden + 1));
    setFueraProvincia(false);
    setCompraLocal(false);
    setAdminContratoId('');
    setActivo(true);
    setErrorModal(null);
    setModalAbierto(true);
  };

  const abrirEditar = (s: ServicioAdmin) => {
    setEditando(s);
    setNombre(s.nombre ?? '');
    setOrden(String(s.orden ?? 1));
    setFueraProvincia(Boolean(s.fuera_provincia));
    setCompraLocal(Boolean(s.compra_local));
    setAdminContratoId(
      s.admin_contrato_id !== null && s.admin_contrato_id !== undefined
        ? String(s.admin_contrato_id)
        : ''
    );
    setActivo(s.activo !== false);
    setErrorModal(null);
    setModalAbierto(true);
  };

  const handleGuardar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardando) return;
    setErrorModal(null);

    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      setErrorModal('El nombre del servicio es obligatorio.');
      return;
    }

    const ordenNum = Number(orden);
    if (!Number.isFinite(ordenNum) || ordenNum < 0) {
      setErrorModal('El orden debe ser un número válido.');
      return;
    }

    const adminIdFinal =
      adminContratoId.trim() === ''
        ? null
        : /^\d+$/.test(adminContratoId)
          ? Number(adminContratoId)
          : adminContratoId;

    setGuardando(true);
    try {
      const payload = {
        nombre: nombreLimpio,
        orden: ordenNum,
        fuera_provincia: fueraProvincia,
        compra_local: compraLocal,
        admin_contrato_id: adminIdFinal,
        activo,
      };

      const { error } = editando
        ? await supabase.from('servicios').update(payload).eq('id', editando.id)
        : await supabase.from('servicios').insert(payload);

      if (error) {
        setErrorModal(error.message);
        return;
      }

      setModalAbierto(false);
      setMensajeExito(
        editando
          ? `Servicio «${nombreLimpio}» actualizado.`
          : `Servicio «${nombreLimpio}» creado.`
      );
      await cargarDatos();
    } catch (err: unknown) {
      setErrorModal(
        err instanceof Error ? err.message : 'No se pudo guardar el servicio.'
      );
    } finally {
      setGuardando(false);
    }
  };

  const solicitarToggleActivo = (s: ServicioAdmin) => {
    const nuevoEstado = !s.activo;
    setConfirmacion({
      titulo: nuevoEstado ? 'Activar servicio' : 'Desactivar servicio',
      mensaje: nuevoEstado
        ? `¿Confirmás activar el servicio «${s.nombre}»?`
        : `¿Confirmás desactivar el servicio «${s.nombre}»? No se eliminará ningún dato histórico.`,
      textoConfirmar: nuevoEstado ? 'Activar' : 'Desactivar',
      variante: nuevoEstado ? 'verde' : 'rojo',
      onConfirmar: async () => {
        const { error } = await supabase
          .from('servicios')
          .update({ activo: nuevoEstado })
          .eq('id', s.id);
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
          Administración de centros de costo y servicios habilitados.
        </p>
        <button
          type="button"
          onClick={abrirNuevo}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nuevo servicio</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        {cargando ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
            <span>Cargando servicios...</span>
          </div>
        ) : servicios.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No hay servicios registrados.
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
                <th scope="col" className="px-4 py-3 text-center whitespace-nowrap">
                  Fuera provincia
                </th>
                <th scope="col" className="px-4 py-3 text-center whitespace-nowrap">
                  Compra local
                </th>
                <th scope="col" className="px-4 py-3">
                  Admin. de contrato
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
              {servicios.map((s) => (
                <tr key={s.id} className="hover:bg-zinc-50/70">
                  <td className="px-4 py-3 font-mono tabular-nums text-zinc-600">
                    {s.orden}
                  </td>
                  <td className="px-4 py-3 font-medium text-zinc-900">
                    {s.nombre}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {s.fuera_provincia ? (
                      <Check className="mx-auto h-4 w-4 text-[#16A34A]" aria-label="Sí" />
                    ) : (
                      <Minus className="mx-auto h-4 w-4 text-zinc-300" aria-label="No" />
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {s.compra_local ? (
                      <Check className="mx-auto h-4 w-4 text-[#16A34A]" aria-label="Sí" />
                    ) : (
                      <Minus className="mx-auto h-4 w-4 text-zinc-300" aria-label="No" />
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    {s.admin_contrato_id
                      ? mapaAdmins.get(String(s.admin_contrato_id)) ??
                        `ID ${s.admin_contrato_id}`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                        s.activo
                          ? 'border-green-200 bg-green-50 text-[#16A34A]'
                          : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {s.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => abrirEditar(s)}
                      className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => solicitarToggleActivo(s)}
                      className={`inline-flex items-center rounded border px-2.5 py-1 text-xs font-medium ${
                        s.activo
                          ? 'border-red-200 bg-white text-[#DC2626] hover:bg-red-50'
                          : 'border-green-200 bg-white text-[#16A34A] hover:bg-green-50'
                      }`}
                    >
                      {s.activo ? 'Desactivar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal crear / editar servicio */}
      {modalAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-servicio"
        >
          <div
            className="fixed inset-0 bg-zinc-900/45"
            onClick={() => !guardando && setModalAbierto(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-lg border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <h2 id="titulo-modal-servicio" className="text-base font-semibold text-zinc-900">
                {editando ? 'Editar servicio' : 'Nuevo servicio'}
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="serv-nombre"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Nombre <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="serv-nombre"
                    type="text"
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    disabled={guardando}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="serv-orden"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Orden
                  </label>
                  <input
                    id="serv-orden"
                    type="number"
                    min="0"
                    value={orden}
                    onChange={(e) => setOrden(e.target.value)}
                    disabled={guardando}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="serv-admin-contrato"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Admin. de contrato responsable
                </label>
                <select
                  id="serv-admin-contrato"
                  value={adminContratoId}
                  onChange={(e) => setAdminContratoId(e.target.value)}
                  disabled={guardando}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                >
                  <option value="">Sin asignar</option>
                  {adminsContrato.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.nombre_completo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fueraProvincia}
                    onChange={(e) => setFueraProvincia(e.target.checked)}
                    disabled={guardando}
                    className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                  />
                  <span>Fuera de provincia</span>
                </label>

                <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={compraLocal}
                    onChange={(e) => setCompraLocal(e.target.checked)}
                    disabled={guardando}
                    className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                  />
                  <span>Habilitado para compra local</span>
                </label>

                <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                    disabled={guardando}
                    className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                  />
                  <span>Activo</span>
                </label>
              </div>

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
                  <span>{guardando ? 'Guardando...' : 'Guardar servicio'}</span>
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
          setMensajeExito('Estado del servicio actualizado.');
          cargarDatos();
        }}
      />
    </div>
  );
}
