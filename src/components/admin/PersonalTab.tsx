import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Edit3,
  Info,
  Loader2,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { supabase } from '../../config/supabase';
import type {
  PersonalAdmin,
  PersonalServicioRel,
  ServicioAdmin,
} from '../../types/admin';
import { normalizarTexto } from '../../utils/estados';
import { formatearNombreRol } from '../../utils/formatters';
import { ConfirmacionModal, type ConfigConfirmacion } from '../ConfirmacionModal';
import { ErrorAlert } from '../ErrorAlert';

const ROLES_OPCIONES = [
  { valor: '', etiqueta: 'Ninguno (sin acceso)' },
  { valor: 'Solicitante', etiqueta: 'Solicitante' },
  { valor: 'Comprador', etiqueta: 'Comprador' },
  { valor: 'Aprobador', etiqueta: 'Aprobador' },
  { valor: 'Admin_Contrato', etiqueta: 'Admin de Contrato (Admin_Contrato)' },
  { valor: 'Admin_Sistema', etiqueta: 'Admin de Sistema (Admin_Sistema)' },
];

export function PersonalTab() {
  const [personal, setPersonal] = useState<PersonalAdmin[]>([]);
  const [servicios, setServicios] = useState<ServicioAdmin[]>([]);
  const [relaciones, setRelaciones] = useState<PersonalServicioRel[]>([]);
  const [relTieneActivo, setRelTieneActivo] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');

  // Modal Editar empleado
  const [editando, setEditando] = useState<PersonalAdmin | null>(null);
  const [editRol, setEditRol] = useState('');
  const [editActivo, setEditActivo] = useState(true);
  const [editCentroCosto, setEditCentroCosto] = useState('');
  const [editMulticentro, setEditMulticentro] = useState(false);
  const [editServiciosExtra, setEditServiciosExtra] = useState<string[]>([]);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState<string | null>(null);

  // Modal Alta empleado nuevo
  const [modalAltaAbierto, setModalAltaAbierto] = useState(false);
  const [altaLegajo, setAltaLegajo] = useState('');
  const [altaNombre, setAltaNombre] = useState('');
  const [altaCuil, setAltaCuil] = useState('');
  const [altaEmail, setAltaEmail] = useState('');
  const [altaCargo, setAltaCargo] = useState('');
  const [altaCentroCosto, setAltaCentroCosto] = useState('');
  const [altaRol, setAltaRol] = useState('');
  const [guardandoAlta, setGuardandoAlta] = useState(false);
  const [errorAlta, setErrorAlta] = useState<string | null>(null);

  const [confirmacion, setConfirmacion] = useState<ConfigConfirmacion | null>(null);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const [resPers, resServ, resRel] = await Promise.all([
        supabase
          .from('personal')
          .select('*')
          .order('nombre_completo', { ascending: true }),
        supabase
          .from('servicios')
          .select('*')
          .order('orden', { ascending: true })
          .order('nombre', { ascending: true }),
        supabase.from('personal_servicios').select('*'),
      ]);

      if (resPers.error) {
        setErrorServidor(resPers.error.message);
        return;
      }
      if (resServ.error) {
        setErrorServidor(resServ.error.message);
        return;
      }
      if (resRel.error) {
        setErrorServidor(resRel.error.message);
        return;
      }

      setPersonal((resPers.data ?? []) as PersonalAdmin[]);
      setServicios((resServ.data ?? []) as ServicioAdmin[]);
      const listaRel = (resRel.data ?? []) as Array<Record<string, unknown>>;
      setRelTieneActivo(listaRel.length > 0 && 'activo' in listaRel[0]);
      setRelaciones(listaRel as unknown as PersonalServicioRel[]);
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error ? err.message : 'No se pudo cargar la nómina de personal.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const mapaExtrasPorPersona = useMemo(() => {
    const map = new Map<string, string[]>();
    relaciones.forEach((rel) => {
      if (rel.activo === false) return;
      const key = String(rel.personal_id);
      const actual = map.get(key) ?? [];
      actual.push(String(rel.servicio_id));
      map.set(key, actual);
    });
    return map;
  }, [relaciones]);

  const personalFiltrado = useMemo(() => {
    const q = normalizarTexto(busqueda);
    if (!q) return personal;
    return personal.filter((p) =>
      normalizarTexto(
        `${p.legajo ?? ''} ${p.nombre_completo} ${p.cargo ?? ''} ${
          p.centro_costo_asignado ?? ''
        } ${p.email ?? ''}`
      ).includes(q)
    );
  }, [personal, busqueda]);

  const abrirEdicion = (emp: PersonalAdmin) => {
    setEditando(emp);
    setEditRol(emp.rol ?? '');
    setEditActivo(emp.activo !== false);
    setEditCentroCosto(emp.centro_costo_asignado ?? '');
    setEditMulticentro(Boolean(emp.permite_multicentro));
    setEditServiciosExtra(mapaExtrasPorPersona.get(String(emp.id)) ?? []);
    setErrorEdicion(null);
  };

  const toggleServicioExtra = (servId: string) => {
    setEditServiciosExtra((prev) =>
      prev.includes(servId) ? prev.filter((id) => id !== servId) : [...prev, servId]
    );
  };

  const handleGuardarEdicion = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editando || guardandoEdicion) return;
    setErrorEdicion(null);
    setMensajeExito(null);

    if (!editCentroCosto.trim()) {
      setErrorEdicion('El centro de costo asignado es obligatorio.');
      return;
    }

    setGuardandoEdicion(true);
    try {
      const { error: errPersonal } = await supabase
        .from('personal')
        .update({
          rol: editRol.trim() || null,
          activo: editActivo,
          centro_costo_asignado: editCentroCosto.trim(),
          permite_multicentro: editMulticentro,
        })
        .eq('id', editando.id);

      if (errPersonal) {
        setErrorEdicion(errPersonal.message);
        return;
      }

      // Sincronizar personal_servicios
      const actuales = mapaExtrasPorPersona.get(String(editando.id)) ?? [];
      const nuevosSet = new Set(editServiciosExtra);
      const actualesSet = new Set(actuales);

      const paraAgregar = editServiciosExtra.filter((id) => !actualesSet.has(id));
      const paraQuitar = actuales.filter((id) => !nuevosSet.has(id));

      if (paraQuitar.length > 0) {
        const idsQuitar = paraQuitar.map((v) => (/^\d+$/.test(v) ? Number(v) : v));
        if (relTieneActivo) {
          const { error: errDes } = await supabase
            .from('personal_servicios')
            .update({ activo: false })
            .eq('personal_id', editando.id)
            .in('servicio_id', idsQuitar);
          if (errDes) {
            setErrorEdicion(errDes.message);
            return;
          }
        } else {
          const { error: errDel } = await supabase
            .from('personal_servicios')
            .delete()
            .eq('personal_id', editando.id)
            .in('servicio_id', idsQuitar);
          if (errDel) {
            setErrorEdicion(errDel.message);
            return;
          }
        }
      }

      if (paraAgregar.length > 0) {
        for (const servIdStr of paraAgregar) {
          const servIdVal = /^\d+$/.test(servIdStr) ? Number(servIdStr) : servIdStr;
          const existeInactivo = relaciones.some(
            (r) =>
              String(r.personal_id) === String(editando.id) &&
              String(r.servicio_id) === servIdStr &&
              r.activo === false
          );

          if (existeInactivo && relTieneActivo) {
            const { error: errAct } = await supabase
              .from('personal_servicios')
              .update({ activo: true })
              .eq('personal_id', editando.id)
              .eq('servicio_id', servIdVal);
            if (errAct) {
              setErrorEdicion(errAct.message);
              return;
            }
          } else {
            const { error: errIns } = await supabase
              .from('personal_servicios')
              .insert({
                personal_id: editando.id,
                servicio_id: servIdVal,
              });
            if (errIns) {
              setErrorEdicion(errIns.message);
              return;
            }
          }
        }
      }

      const nombreGuardado = editando.nombre_completo;
      setEditando(null);
      setMensajeExito(`Permisos y datos de «${nombreGuardado}» guardados.`);
      await cargarTodo();
    } catch (err: unknown) {
      setErrorEdicion(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los cambios del empleado.'
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const abrirModalAlta = () => {
    setAltaLegajo('');
    setAltaNombre('');
    setAltaCuil('');
    setAltaEmail('');
    setAltaCargo('');
    setAltaCentroCosto('');
    setAltaRol('');
    setErrorAlta(null);
    setModalAltaAbierto(true);
  };

  const handleCrearEmpleado = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardandoAlta) return;
    setErrorAlta(null);
    setMensajeExito(null);

    if (!altaLegajo.trim()) {
      setErrorAlta('El legajo es obligatorio.');
      return;
    }
    if (!altaNombre.trim()) {
      setErrorAlta('El nombre completo es obligatorio.');
      return;
    }
    if (!altaCuil.trim()) {
      setErrorAlta('El CUIL es obligatorio.');
      return;
    }
    if (!altaEmail.trim()) {
      setErrorAlta('El email es obligatorio.');
      return;
    }
    if (!altaCentroCosto.trim()) {
      setErrorAlta('El centro de costos es obligatorio.');
      return;
    }

    setGuardandoAlta(true);
    try {
      const { error } = await supabase.from('personal').insert({
        legajo: altaLegajo.trim(),
        nombre_completo: altaNombre.trim(),
        cuil: altaCuil.trim(),
        email: altaEmail.trim().toLowerCase(),
        cargo: altaCargo.trim() || null,
        centro_costo_asignado: altaCentroCosto.trim(),
        rol: altaRol.trim() || null,
        permite_multicentro: false,
        activo: true,
      });

      if (error) {
        setErrorAlta(error.message);
        return;
      }

      const nombreCreado = altaNombre.trim();
      setModalAltaAbierto(false);
      setMensajeExito(`Empleado «${nombreCreado}» dado de alta correctamente.`);
      await cargarTodo();
    } catch (err: unknown) {
      setErrorAlta(
        err instanceof Error ? err.message : 'No se pudo crear el empleado.'
      );
    } finally {
      setGuardandoAlta(false);
    }
  };

  const solicitarToggleActivo = (emp: PersonalAdmin) => {
    const nuevoEstado = !emp.activo;
    setConfirmacion({
      titulo: nuevoEstado ? 'Activar empleado' : 'Desactivar empleado',
      mensaje: nuevoEstado
        ? `¿Confirmás activar a «${emp.nombre_completo}»?`
        : `¿Confirmás desactivar a «${emp.nombre_completo}»? No se eliminará ningún registro histórico.`,
      textoConfirmar: nuevoEstado ? 'Activar' : 'Desactivar',
      variante: nuevoEstado ? 'verde' : 'rojo',
      onConfirmar: async () => {
        const { error } = await supabase
          .from('personal')
          .update({ activo: nuevoEstado })
          .eq('id', emp.id);
        return { error: error?.message ?? null };
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Aviso obligatorio de Supabase Auth */}
      <div className="flex items-start gap-2.5 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-xs sm:text-sm text-zinc-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4A23]" aria-hidden="true" />
        <span>
          Para que una persona pueda ingresar, además hay que crearle el usuario en Supabase (Authentication → Users) con el mismo email.
        </span>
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

      {/* Barra superior: búsqueda + alta */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por legajo, nombre, cargo o servicio..."
            aria-label="Buscar empleado"
            className="block w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
          />
        </div>

        <button
          type="button"
          onClick={abrirModalAlta}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Alta de empleado nuevo</span>
        </button>
      </div>

      {/* Tabla de personal */}
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        {cargando ? (
          <div className="p-8 flex items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
            <span>Cargando personal...</span>
          </div>
        ) : personalFiltrado.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            No se encontraron empleados con el criterio de búsqueda.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-zinc-200 text-sm">
            <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
              <tr>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Legajo
                </th>
                <th scope="col" className="px-4 py-3">
                  Nombre completo
                </th>
                <th scope="col" className="px-4 py-3">
                  Cargo
                </th>
                <th scope="col" className="px-4 py-3 whitespace-nowrap">
                  Rol
                </th>
                <th scope="col" className="px-4 py-3">
                  Centro de costo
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
              {personalFiltrado.map((emp) => {
                const cantExtras = (mapaExtrasPorPersona.get(String(emp.id)) ?? []).length;
                return (
                  <tr key={emp.id} className="hover:bg-zinc-50/70">
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-zinc-600 whitespace-nowrap">
                      {emp.legajo || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-900">
                        {emp.nombre_completo}
                      </div>
                      {emp.email && (
                        <div className="text-xs text-zinc-500">{emp.email}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      {emp.cargo || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {emp.rol ? (
                        <span className="inline-block rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-800">
                          {formatearNombreRol(emp.rol)}
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-400">Ninguno</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-zinc-700">
                      <span>{emp.centro_costo_asignado || '—'}</span>
                      {emp.permite_multicentro && (
                        <span className="block text-[11px] text-zinc-500">
                          Multicentro{cantExtras > 0 ? ` (+${cantExtras})` : ''}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${
                          emp.activo !== false
                            ? 'border-green-200 bg-green-50 text-[#16A34A]'
                            : 'border-zinc-200 bg-zinc-100 text-zinc-600'
                        }`}
                      >
                        {emp.activo !== false ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => abrirEdicion(emp)}
                        className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => solicitarToggleActivo(emp)}
                        className={`inline-flex items-center rounded border px-2.5 py-1 text-xs font-medium ${
                          emp.activo !== false
                            ? 'border-red-200 bg-white text-[#DC2626] hover:bg-red-50'
                            : 'border-green-200 bg-white text-[#16A34A] hover:bg-green-50'
                        }`}
                      >
                        {emp.activo !== false ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal Editar empleado */}
      {editando && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-empleado"
        >
          <div
            className="fixed inset-0 bg-zinc-900/45"
            onClick={() => !guardandoEdicion && setEditando(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <div>
                <h2 id="titulo-editar-empleado" className="text-base font-semibold text-zinc-900">
                  Editar permisos y centro de costo
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {editando.nombre_completo}
                  {editando.legajo ? ` · Legajo ${editando.legajo}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditando(null)}
                disabled={guardandoEdicion}
                aria-label="Cerrar"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleGuardarEdicion} className="p-5 space-y-4" noValidate>
              {errorEdicion && (
                <ErrorAlert
                  message={errorEdicion}
                  onDismiss={() => setErrorEdicion(null)}
                />
              )}

              <div>
                <label
                  htmlFor="emp-edit-rol"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Rol en el sistema
                </label>
                <select
                  id="emp-edit-rol"
                  value={editRol}
                  onChange={(e) => setEditRol(e.target.value)}
                  disabled={guardandoEdicion}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                >
                  {ROLES_OPCIONES.map((op) => (
                    <option key={op.valor} value={op.valor}>
                      {op.etiqueta}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="emp-edit-cc"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Centro de costo asignado <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  id="emp-edit-cc"
                  value={editCentroCosto}
                  onChange={(e) => setEditCentroCosto(e.target.value)}
                  disabled={guardandoEdicion}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                >
                  <option value="">Seleccionar servicio</option>
                  {editCentroCosto &&
                    !servicios.some((s) => s.nombre === editCentroCosto) && (
                      <option value={editCentroCosto}>{editCentroCosto}</option>
                    )}
                  {servicios.map((s) => (
                    <option key={s.id} value={s.nombre}>
                      {s.nombre}
                      {s.activo ? '' : ' (Inactivo)'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editActivo}
                    onChange={(e) => setEditActivo(e.target.checked)}
                    disabled={guardandoEdicion}
                    className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                  />
                  <span>Usuario activo</span>
                </label>

                <label className="flex items-center gap-2.5 text-sm text-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editMulticentro}
                    onChange={(e) => setEditMulticentro(e.target.checked)}
                    disabled={guardandoEdicion}
                    className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                  />
                  <span>Permite multicentro (servicios extra)</span>
                </label>
              </div>

              {/* Servicios extra (personal_servicios) */}
              <div className="border-t border-zinc-200 pt-4 space-y-2">
                <p className="text-sm font-medium text-zinc-800">
                  Servicios extra habilitados
                </p>
                <p className="text-xs text-zinc-500">
                  Se muestran cuando el empleado tiene habilitado multicentro.
                </p>
                <div className="max-h-44 overflow-y-auto rounded-md border border-zinc-200 divide-y divide-zinc-100">
                  {servicios.map((s) => {
                    const checked = editServiciosExtra.includes(String(s.id));
                    return (
                      <label
                        key={s.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-zinc-50"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleServicioExtra(String(s.id))}
                            disabled={guardandoEdicion}
                            className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
                          />
                          <span className="text-zinc-800">{s.nombre}</span>
                        </span>
                        {!s.activo && (
                          <span className="text-[11px] text-zinc-400">Inactivo</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setEditando(null)}
                  disabled={guardandoEdicion}
                  className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEdicion}
                  className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60"
                >
                  {guardandoEdicion && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{guardandoEdicion ? 'Guardando...' : 'Guardar cambios'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Alta de empleado nuevo */}
      {modalAltaAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-alta-empleado"
        >
          <div
            className="fixed inset-0 bg-zinc-900/45"
            onClick={() => !guardandoAlta && setModalAltaAbierto(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <h2 id="titulo-alta-empleado" className="text-base font-semibold text-zinc-900">
                Alta de empleado nuevo
              </h2>
              <button
                type="button"
                onClick={() => setModalAltaAbierto(false)}
                disabled={guardandoAlta}
                aria-label="Cerrar"
                className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCrearEmpleado} className="p-5 space-y-4" noValidate>
              <div className="flex items-start gap-2.5 rounded-md border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-700">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4A23]" aria-hidden="true" />
                <span>
                  Para que una persona pueda ingresar, además hay que crearle el usuario en Supabase (Authentication → Users) con el mismo email.
                </span>
              </div>

              {errorAlta && (
                <ErrorAlert
                  message={errorAlta}
                  onDismiss={() => setErrorAlta(null)}
                />
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="alta-legajo"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Legajo <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="alta-legajo"
                    type="text"
                    value={altaLegajo}
                    onChange={(e) => setAltaLegajo(e.target.value)}
                    disabled={guardandoAlta}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="alta-nombre"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Nombre completo <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="alta-nombre"
                    type="text"
                    required
                    value={altaNombre}
                    onChange={(e) => setAltaNombre(e.target.value)}
                    disabled={guardandoAlta}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="alta-cuil"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    CUIL <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="alta-cuil"
                    type="text"
                    value={altaCuil}
                    onChange={(e) => setAltaCuil(e.target.value)}
                    placeholder="20-12345678-9"
                    disabled={guardandoAlta}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="alta-email"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Email <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="alta-email"
                    type="email"
                    required
                    value={altaEmail}
                    onChange={(e) => setAltaEmail(e.target.value)}
                    placeholder="persona@bailac.com.ar"
                    disabled={guardandoAlta}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="alta-cargo"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Cargo
                  </label>
                  <input
                    id="alta-cargo"
                    type="text"
                    value={altaCargo}
                    onChange={(e) => setAltaCargo(e.target.value)}
                    disabled={guardandoAlta}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="alta-cc"
                    className="block text-sm font-medium text-zinc-800 mb-1"
                  >
                    Centro de costos <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    id="alta-cc"
                    value={altaCentroCosto}
                    onChange={(e) => setAltaCentroCosto(e.target.value)}
                    disabled={guardandoAlta}
                    className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                  >
                    <option value="">Seleccionar servicio</option>
                    {servicios
                      .filter((s) => s.activo)
                      .map((s) => (
                        <option key={s.id} value={s.nombre}>
                          {s.nombre}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="alta-rol"
                  className="block text-sm font-medium text-zinc-800 mb-1"
                >
                  Rol inicial
                </label>
                <select
                  id="alta-rol"
                  value={altaRol}
                  onChange={(e) => setAltaRol(e.target.value)}
                  disabled={guardandoAlta}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
                >
                  {ROLES_OPCIONES.map((op) => (
                    <option key={op.valor} value={op.valor}>
                      {op.etiqueta}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalAltaAbierto(false)}
                  disabled={guardandoAlta}
                  className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoAlta}
                  className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60"
                >
                  {guardandoAlta && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{guardandoAlta ? 'Guardando...' : 'Crear empleado'}</span>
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
          setMensajeExito('Estado del empleado actualizado.');
          cargarTodo();
        }}
      />
    </div>
  );
}
