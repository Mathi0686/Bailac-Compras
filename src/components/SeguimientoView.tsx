import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, RotateCcw, Search } from 'lucide-react';
import { supabase } from '../config/supabase';
import type { UsuarioConectado } from '../types/auth';
import type {
  AuditoriaEvento,
  CatalogoItem,
  DatosDuplicarPedido,
  EntregaDetalle,
  ItemPedidoDraft,
  RequerimientoItemDetalle,
  RequerimientoResumen,
} from '../types/requerimientos';
import {
  esPrioridadUrgente,
  indexarItemsPorPedido,
  normalizarTexto,
  obtenerClasesEstado,
  obtenerColorSemaforo,
  obtenerEstadoEfectivoPedido,
  obtenerItemsDePedido,
  type ItemsPorPedidoIndex,
} from '../utils/estados';
import { extraerFechaISO, formatearFechaAR } from '../utils/formatters';
import { BarraProgresoHitos } from './BarraProgresoHitos';
import { ErrorAlert } from './ErrorAlert';
import {
  SeguimientoDetalleDrawer,
  type TipoAccionSeguimiento,
} from './SeguimientoDetalleDrawer';
import {
  AccionComentarioModal,
  type ConfigAccionModal,
} from './modals/AccionComentarioModal';
import { RegistrarCompraModal } from './modals/RegistrarCompraModal';
import { RegistrarEntregaModal } from './modals/RegistrarEntregaModal';
import { RequiereAutorizacionModal } from './modals/RequiereAutorizacionModal';

type TarjetaFiltroId =
  | 'pendientes_gestion'
  | 'pendientes_autorizacion'
  | 'en_proceso'
  | 'urgentes_activos'
  | 'pendientes_conformidad';

interface SeguimientoViewProps {
  modo: 'seguimiento' | 'pedidos_servicio';
  usuario: UsuarioConectado;
  onDuplicarPedido?: (datos: DatosDuplicarPedido) => void;
  onIrANuevoPedido?: () => void;
}

type ColumnaEnlace = 'requerimiento_id' | 'nro_requerimiento';

async function consultarVistaPorPedido<T>(
  vista: string,
  pedido: RequerimientoResumen,
  cacheColumnaRef: { current: ColumnaEnlace | null },
  ordenColumna?: string
): Promise<{ data: T[]; error: string | null }> {
  const intentar = async (col: ColumnaEnlace, val: string | number) => {
    let q = supabase.from(vista).select('*').eq(col, val);
    if (ordenColumna) {
      q = q.order(ordenColumna, { ascending: true });
    }
    return q;
  };

  const tieneId = pedido.id !== undefined && pedido.id !== null;
  const preferida = cacheColumnaRef.current;

  if (preferida === 'nro_requerimiento' || (!preferida && !tieneId)) {
    const res = await intentar('nro_requerimiento', pedido.nro_requerimiento);
    if (!res.error) {
      cacheColumnaRef.current = 'nro_requerimiento';
      return { data: (res.data ?? []) as T[], error: null };
    }
    const esErrorColumna =
      res.error.code === '42703' ||
      res.error.code === '22P02' ||
      /does not exist|no existe/i.test(res.error.message);
    if (!esErrorColumna) {
      return { data: [], error: res.error.message };
    }
    const fallbackId = await intentar(
      'requerimiento_id',
      pedido.id ?? pedido.nro_requerimiento
    );
    if (fallbackId.error) return { data: [], error: fallbackId.error.message };
    cacheColumnaRef.current = 'requerimiento_id';
    return { data: (fallbackId.data ?? []) as T[], error: null };
  }

  const valorRequerimiento = pedido.id ?? pedido.nro_requerimiento;
  const res = await intentar('requerimiento_id', valorRequerimiento);
  if (res.error) {
    const colInexistente =
      res.error.code === '42703' ||
      res.error.code === '22P02' ||
      /does not exist|no existe/i.test(res.error.message);
    if (colInexistente) {
      const fallback = await intentar('nro_requerimiento', pedido.nro_requerimiento);
      if (fallback.error) return { data: [], error: fallback.error.message };
      cacheColumnaRef.current = 'nro_requerimiento';
      return { data: (fallback.data ?? []) as T[], error: null };
    }
    return { data: [], error: res.error.message };
  }

  cacheColumnaRef.current = 'requerimiento_id';
  return { data: (res.data ?? []) as T[], error: null };
}

export function SeguimientoView({
  modo,
  usuario,
  onDuplicarPedido,
  onIrANuevoPedido,
}: SeguimientoViewProps) {
  const rol = (usuario.personal.rol ?? '').trim();
  const mostrarTarjetaConformidad = rol === 'Comprador' || rol === 'Admin_Sistema';

  const [requerimientos, setRequerimientos] = useState<RequerimientoResumen[]>([]);
  const [itemsPorPedido, setItemsPorPedido] = useState<ItemsPorPedidoIndex>({
    porNro: {},
    porId: {},
  });
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [serviciosAdminContrato, setServiciosAdminContrato] = useState<string[]>([]);

  // Tarjetas y filtros
  const [tarjetaActiva, setTarjetaActiva] = useState<TarjetaFiltroId | null>(
    rol === 'Aprobador' ? 'pendientes_autorizacion' : null
  );
  const [filtroTexto, setFiltroTexto] = useState('');
  const [filtroServicio, setFiltroServicio] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroPrioridad, setFiltroPrioridad] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [mostrarCerrados, setMostrarCerrados] = useState(false);

  // Panel de detalle
  const [pedidoSeleccionado, setPedidoSeleccionado] =
    useState<RequerimientoResumen | null>(null);
  const [itemsDetalle, setItemsDetalle] = useState<RequerimientoItemDetalle[]>([]);
  const [entregasDetalle, setEntregasDetalle] = useState<EntregaDetalle[]>([]);
  const [auditoriaDetalle, setAuditoriaDetalle] = useState<AuditoriaEvento[]>([]);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);
  const [duplicando, setDuplicando] = useState(false);

  const colItemsRef = useRef<ColumnaEnlace | null>(null);
  const colEntregasRef = useRef<ColumnaEnlace | null>(null);
  const colAuditoriaRef = useRef<ColumnaEnlace | null>(null);

  // Modales de acción
  const [modalCompra, setModalCompra] = useState<{
    pedido: RequerimientoResumen;
    titulo: string;
    permitirFechaAnteriorPedido: boolean;
    detalleIds: Array<string | number>;
  } | null>(null);
  const [pedidoAutorizacion, setPedidoAutorizacion] = useState<{
    pedido: RequerimientoResumen;
    detalleIds: Array<string | number>;
  } | null>(null);
  const [pedidoEntrega, setPedidoEntrega] = useState<{
    pedido: RequerimientoResumen;
    detalleIds: Array<string | number>;
  } | null>(null);
  const [configAccionModal, setConfigAccionModal] =
    useState<ConfigAccionModal | null>(null);
  const pedidoSeleccionadoRef = useRef<RequerimientoResumen | null>(null);
  pedidoSeleccionadoRef.current = pedidoSeleccionado;

  const itemsSeleccionadosCompra = useMemo(() => {
    if (!modalCompra) return [];
    const idsSet = new Set(modalCompra.detalleIds.map((id) => String(id).trim()));
    return itemsDetalle.filter((it) => {
      const raw = it.detalle_id ?? it.id;
      return raw !== undefined && raw !== null && idsSet.has(String(raw).trim());
    });
  }, [modalCompra, itemsDetalle]);

  const itemsSeleccionadosEntrega = useMemo(() => {
    if (!pedidoEntrega) return [];
    const idsSet = new Set(pedidoEntrega.detalleIds.map((id) => String(id).trim()));
    return itemsDetalle.filter((it) => {
      const raw = it.detalle_id ?? it.id;
      return raw !== undefined && raw !== null && idsSet.has(String(raw).trim());
    });
  }, [pedidoEntrega, itemsDetalle]);

  // Cargar servicios autorizados si es Admin_Contrato con multicentro
  useEffect(() => {
    if (rol !== 'Admin_Contrato') return;
    let activo = true;

    const lista: string[] = [];
    if (usuario.personal.centro_costo_asignado) {
      lista.push(String(usuario.personal.centro_costo_asignado).trim());
    }

    if (!usuario.personal.permite_multicentro) {
      setServiciosAdminContrato(lista);
      return;
    }

    supabase
      .from('personal_servicios')
      .select('servicios(nombre)')
      .eq('personal_id', usuario.personal.id)
      .then(({ data }) => {
        if (!activo) return;
        (data ?? []).forEach((row: Record<string, unknown>) => {
          const rel = Array.isArray(row.servicios) ? row.servicios[0] : row.servicios;
          if (rel && typeof rel === 'object') {
            const nombre = String((rel as Record<string, unknown>).nombre ?? '').trim();
            if (nombre && !lista.includes(nombre)) lista.push(nombre);
          }
        });
        setServiciosAdminContrato(lista);
      });

    return () => {
      activo = false;
    };
  }, [
    rol,
    usuario.personal.id,
    usuario.personal.centro_costo_asignado,
    usuario.personal.permite_multicentro,
  ]);

  const cargarRequerimientos = useCallback(async (): Promise<RequerimientoResumen[]> => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const [resReq, resItemsAll] = await Promise.all([
        supabase
          .from('v_requerimientos')
          .select('*')
          .order('prioridad_orden', { ascending: true })
          .order('fecha_pedido', { ascending: true })
          .order('nro_requerimiento', { ascending: true }),
        supabase.from('v_requerimiento_items').select('*').limit(5000),
      ]);

      if (resReq.error) {
        setErrorServidor(resReq.error.message);
        return [];
      }

      const lista = ((resReq.data ?? []) as RequerimientoResumen[]).slice().sort((a, b) => {
        const prioA = a.prioridad_orden ?? 999;
        const prioB = b.prioridad_orden ?? 999;
        if (prioA !== prioB) return prioA - prioB;

        const fechaA = extraerFechaISO(a.fecha_pedido);
        const fechaB = extraerFechaISO(b.fecha_pedido);
        if (fechaA !== fechaB) return fechaA.localeCompare(fechaB);

        return Number(a.nro_requerimiento) - Number(b.nro_requerimiento);
      });

      const indiceItems =
        !resItemsAll.error && Array.isArray(resItemsAll.data)
          ? indexarItemsPorPedido(resItemsAll.data as RequerimientoItemDetalle[])
          : { porNro: {}, porId: {} };

      setItemsPorPedido(indiceItems);
      setRequerimientos(lista);
      setPedidoSeleccionado((actual) => {
        if (!actual) return null;
        return (
          lista.find(
            (p) => String(p.nro_requerimiento) === String(actual.nro_requerimiento)
          ) ?? actual
        );
      });
      return lista;
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudo obtener el listado de requerimientos.'
      );
      return [];
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarRequerimientos();
  }, [cargarRequerimientos, modo]);

  const cargarDetallePedido = useCallback(async (pedido: RequerimientoResumen) => {
    setCargandoDetalle(true);
    setErrorDetalle(null);

    try {
      const [resItems, resEntregas, resAuditoria] = await Promise.all([
        consultarVistaPorPedido<RequerimientoItemDetalle>(
          'v_requerimiento_items',
          pedido,
          colItemsRef
        ),
        consultarVistaPorPedido<EntregaDetalle>(
          'v_entregas',
          pedido,
          colEntregasRef
        ),
        consultarVistaPorPedido<AuditoriaEvento>(
          'v_auditoria',
          pedido,
          colAuditoriaRef
        ),
      ]);

      const errores = [resItems.error, resEntregas.error, resAuditoria.error].filter(
        Boolean
      );
      if (errores.length > 0) {
        setErrorDetalle(errores.join(' · '));
      }

      let entregasConNombre = resEntregas.data;
      let auditoriaConNombre = resAuditoria.data;

      const idsPorResolver = Array.from(
        new Set([
          ...entregasConNombre.map((ent) => {
            const raw =
              ent.registrado_por ??
              ent.usuario ??
              ent.creado_por ??
              ent.personal_id ??
              ent.registrado_por_id;
            return raw !== undefined && raw !== null ? String(raw).trim() : '';
          }),
          ...auditoriaConNombre.map((ev) => {
            const raw =
              ev.usuario ??
              ev.personal_id ??
              ev.usuario_id ??
              ev.registrado_por;
            return raw !== undefined && raw !== null ? String(raw).trim() : '';
          }),
        ].filter(Boolean))
      );

      if (idsPorResolver.length > 0) {
        const { data: listaPersonal } = await supabase
          .from('personal')
          .select('id, nombre_completo, auth_user_id');

        if (listaPersonal && listaPersonal.length > 0) {
          const mapaNombres = new Map<string, string>();
          (listaPersonal as Array<Record<string, unknown>>).forEach((p) => {
            const nombre = String(p.nombre_completo ?? '').trim();
            if (!nombre) return;
            if (p.id !== undefined && p.id !== null) {
              mapaNombres.set(String(p.id).trim(), nombre);
            }
            if (p.auth_user_id !== undefined && p.auth_user_id !== null) {
              mapaNombres.set(String(p.auth_user_id).trim(), nombre);
            }
          });

          entregasConNombre = entregasConNombre.map((ent) => {
            const yaTieneNombre =
              ent.registrado_por_nombre ||
              ent.usuario_nombre ||
              ent.personal_nombre;
            if (yaTieneNombre) return ent;

            const candidatoId =
              ent.registrado_por ??
              ent.usuario ??
              ent.creado_por ??
              ent.personal_id ??
              ent.registrado_por_id;
            const clave =
              candidatoId !== undefined && candidatoId !== null
                ? String(candidatoId).trim()
                : '';
            const nombreResuelto = clave ? mapaNombres.get(clave) : undefined;
            return nombreResuelto
              ? { ...ent, registrado_por_nombre: nombreResuelto }
              : ent;
          });

          auditoriaConNombre = auditoriaConNombre.map((ev) => {
            const yaTieneNombre =
              ev.usuario_nombre ||
              ev.personal_nombre ||
              (typeof ev.nombre_completo === 'string' && ev.nombre_completo.trim() !== '');
            if (yaTieneNombre) return ev;

            const candidatoId =
              ev.usuario ??
              ev.personal_id ??
              ev.usuario_id ??
              ev.registrado_por;
            const clave =
              candidatoId !== undefined && candidatoId !== null
                ? String(candidatoId).trim()
                : '';
            const nombreResuelto = clave ? mapaNombres.get(clave) : undefined;
            return nombreResuelto
              ? { ...ev, usuario_nombre: nombreResuelto }
              : ev;
          });
        }
      }

      setItemsDetalle(resItems.data);
      setEntregasDetalle(
        entregasConNombre.slice().sort((a, b) => {
          const fa = extraerFechaISO(a.fecha ?? a.fecha_entrega);
          const fb = extraerFechaISO(b.fecha ?? b.fecha_entrega);
          if (fa !== fb) return fa.localeCompare(fb);
          const ca = new Date(String(a.created_at ?? '')).getTime();
          const cb = new Date(String(b.created_at ?? '')).getTime();
          if (!Number.isNaN(ca) && !Number.isNaN(cb) && ca !== cb) {
            return ca - cb;
          }
          const ia = Number(a.id ?? 0);
          const ib = Number(b.id ?? 0);
          return (Number.isFinite(ia) ? ia : 0) - (Number.isFinite(ib) ? ib : 0);
        })
      );
      setAuditoriaDetalle(
        auditoriaConNombre.slice().sort((a, b) => {
          const da = new Date(
            String(a.fecha_hora ?? a.created_at ?? a.fecha ?? '')
          ).getTime();
          const db = new Date(
            String(b.fecha_hora ?? b.created_at ?? b.fecha ?? '')
          ).getTime();
          const diff = (Number.isNaN(da) ? 0 : da) - (Number.isNaN(db) ? 0 : db);
          if (diff !== 0) return diff;
          const ia = Number(a.id ?? 0);
          const ib = Number(b.id ?? 0);
          return (Number.isFinite(ia) ? ia : 0) - (Number.isFinite(ib) ? ib : 0);
        })
      );
    } catch (err: unknown) {
      setErrorDetalle(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el detalle completo del pedido.'
      );
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  const abrirDetalle = (pedido: RequerimientoResumen) => {
    setPedidoSeleccionado(pedido);
    cargarDetallePedido(pedido);
  };

  const refrescarTodoDespuesDeAccion = useCallback(async () => {
    const actual = pedidoSeleccionadoRef.current;
    const listaActualizada = await cargarRequerimientos();
    if (!actual) return;
    const actualizado =
      listaActualizada.find(
        (p) => String(p.nro_requerimiento) === String(actual.nro_requerimiento)
      ) ?? actual;
    setPedidoSeleccionado(actualizado);
    await cargarDetallePedido(actualizado);
  }, [cargarRequerimientos, cargarDetallePedido]);

  // Enriquecer estado con compras parciales detectadas en los ítems
  const requerimientosConEstado = useMemo(() => {
    return requerimientos.map((r) => {
      const itemsDePedido = obtenerItemsDePedido(itemsPorPedido, r);
      const estadoEfectivo = obtenerEstadoEfectivoPedido(r, itemsDePedido);
      if (estadoEfectivo === r.estado) return r;
      return { ...r, estado: estadoEfectivo };
    });
  }, [requerimientos, itemsPorPedido]);

  // Contadores de las tarjetas de filtro
  const contadores = useMemo(() => {
    let pendientesGestion = 0;
    let pendientesAutorizacion = 0;
    let enProceso = 0;
    let urgentesActivos = 0;
    let pendientesConformidad = 0;

    requerimientosConEstado.forEach((r) => {
      const est = normalizarTexto(r.estado);
      if (est === 'pendiente de gestion') pendientesGestion += 1;
      if (est === 'pendiente de autorizacion') pendientesAutorizacion += 1;
      if (
        est === 'aprobado para compra' ||
        est === 'compra parcial' ||
        est === 'comprado' ||
        est === 'entrega parcial'
      ) {
        enProceso += 1;
      }
      if (r.abierto === true && esPrioridadUrgente(r.prioridad)) {
        urgentesActivos += 1;
      }
      if (r.conformidad_pendiente === true) {
        pendientesConformidad += 1;
      }
    });

    return {
      pendientesGestion,
      pendientesAutorizacion,
      enProceso,
      urgentesActivos,
      pendientesConformidad,
    };
  }, [requerimientosConEstado]);

  // Opciones dinámicas para selectores de filtro
  const opcionesFiltro = useMemo(() => {
    const servicios = new Set<string>();
    const estados = new Set<string>();
    const prioridades = new Set<string>();

    requerimientosConEstado.forEach((r) => {
      const serv = String(r.servicio ?? r.servicio_nombre ?? '').trim();
      if (serv) servicios.add(serv);
      if (r.estado) estados.add(r.estado);
      if (r.prioridad) prioridades.add(r.prioridad);
    });

    return {
      servicios: Array.from(servicios).sort((a, b) => a.localeCompare(b, 'es-AR')),
      estados: Array.from(estados).sort((a, b) => a.localeCompare(b, 'es-AR')),
      prioridades: Array.from(prioridades).sort((a, b) => a.localeCompare(b, 'es-AR')),
    };
  }, [requerimientosConEstado]);

  // Aplicación de tarjetas + filtros
  const requerimientosFiltrados = useMemo(() => {
    const q = normalizarTexto(filtroTexto);

    return requerimientosConEstado.filter((r) => {
      // Mostrar cerrados (desactivado por defecto; cerrados = abierto false)
      // Si la tarjeta activa es 'pendientes_conformidad', permitir ver aunque abierto sea false
      if (
        !mostrarCerrados &&
        tarjetaActiva !== 'pendientes_conformidad' &&
        r.abierto === false
      ) {
        return false;
      }

      // Filtro por tarjeta clicable
      const estNorm = normalizarTexto(r.estado);
      if (tarjetaActiva === 'pendientes_gestion' && estNorm !== 'pendiente de gestion') {
        return false;
      }
      if (
        tarjetaActiva === 'pendientes_autorizacion' &&
        estNorm !== 'pendiente de autorizacion'
      ) {
        return false;
      }
      if (
        tarjetaActiva === 'en_proceso' &&
        estNorm !== 'aprobado para compra' &&
        estNorm !== 'compra parcial' &&
        estNorm !== 'comprado' &&
        estNorm !== 'entrega parcial'
      ) {
        return false;
      }
      if (
        tarjetaActiva === 'urgentes_activos' &&
        !(r.abierto === true && esPrioridadUrgente(r.prioridad))
      ) {
        return false;
      }
      if (
        tarjetaActiva === 'pendientes_conformidad' &&
        r.conformidad_pendiente !== true
      ) {
        return false;
      }

      // Búsqueda de texto: N°, solicitante, proveedor
      if (q) {
        const prov = r.proveedor ?? r.proveedor_nombre ?? r.proveedor_razon_social ?? '';
        const sol = r.solicitante ?? r.solicitante_nombre ?? '';
        const texto = normalizarTexto(`${r.nro_requerimiento} ${sol} ${prov}`);
        if (!texto.includes(q)) return false;
      }

      // Selectores
      if (filtroServicio) {
        const serv = String(r.servicio ?? r.servicio_nombre ?? '').trim();
        if (serv !== filtroServicio) return false;
      }
      if (filtroEstado && r.estado !== filtroEstado) return false;
      if (filtroPrioridad && r.prioridad !== filtroPrioridad) return false;

      // Rango de fechas
      const fechaISO = extraerFechaISO(r.fecha_pedido);
      if (fechaDesde && fechaISO && fechaISO < fechaDesde) return false;
      if (fechaHasta && fechaISO && fechaISO > fechaHasta) return false;

      return true;
    });
  }, [
    requerimientosConEstado,
    mostrarCerrados,
    tarjetaActiva,
    filtroTexto,
    filtroServicio,
    filtroEstado,
    filtroPrioridad,
    fechaDesde,
    fechaHasta,
  ]);

  const hayFiltrosActivos =
    tarjetaActiva !== null ||
    filtroTexto !== '' ||
    filtroServicio !== '' ||
    filtroEstado !== '' ||
    filtroPrioridad !== '' ||
    fechaDesde !== '' ||
    fechaHasta !== '' ||
    mostrarCerrados;

  const limpiarFiltros = () => {
    setTarjetaActiva(null);
    setFiltroTexto('');
    setFiltroServicio('');
    setFiltroEstado('');
    setFiltroPrioridad('');
    setFechaDesde('');
    setFechaHasta('');
    setMostrarCerrados(false);
  };

  const handleEjecutarAccion = (
    tipo: TipoAccionSeguimiento,
    pedido: RequerimientoResumen,
    detalleIds: Array<string | number> = []
  ) => {
    const idsSet = new Set(detalleIds.map((id) => String(id).trim()));
    const fuenteItems =
      itemsDetalle.length > 0
        ? itemsDetalle
        : obtenerItemsDePedido(itemsPorPedido, pedido) ?? [];
    const itemsSeleccionadosAccion = fuenteItems.filter((it) => {
      const raw = it.detalle_id ?? it.id;
      return raw !== undefined && raw !== null && idsSet.has(String(raw).trim());
    });
    const contextoPedido = {
      servicio: pedido.servicio ?? pedido.servicio_nombre ?? null,
      solicitante: pedido.solicitante ?? pedido.solicitante_nombre ?? null,
      prioridad: pedido.prioridad ?? null,
      montoEstimado:
        pedido.monto_estimado !== undefined && pedido.monto_estimado !== null
          ? Number(pedido.monto_estimado)
          : null,
      motivoAutorizacion: pedido.motivo_autorizacion ?? null,
    };

    switch (tipo) {
      case 'registrar_compra':
        setModalCompra({
          pedido,
          titulo: 'Registrar compra',
          permitirFechaAnteriorPedido: false,
          detalleIds,
        });
        break;

      case 'requiere_autorizacion':
        setPedidoAutorizacion({ pedido, detalleIds });
        break;

      case 'registrar_entrega':
        setPedidoEntrega({ pedido, detalleIds });
        break;

      case 'aprobar':
        setConfigAccionModal({
          titulo: 'Autorizar ítems del pedido',
          descripcion: `Se aprobarán para compra ${detalleIds.length} ${
            detalleIds.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'
          }.`,
          nroRequerimiento: pedido.nro_requerimiento,
          etiquetaComentario: 'Comentario (opcional)',
          placeholderComentario: 'Observación de autorización...',
          comentarioObligatorio: false,
          textoBoton: 'Confirmar autorización',
          varianteBoton: 'verde',
          itemsSeleccionados: itemsSeleccionadosAccion,
          contextoPedido,
          onConfirmar: async (comentario) => {
            const { error } = await supabase.rpc('gestionar_items_requerimiento', {
              p_nro: pedido.nro_requerimiento,
              p_detalle_ids: detalleIds,
              p_accion: 'AUTORIZAR',
              p_comentario: comentario || null,
              p_datos: {},
            });
            return { error: error?.message ?? null };
          },
        });
        break;

      case 'rechazar':
        setConfigAccionModal({
          titulo: 'Rechazar ítems del pedido',
          descripcion: `Se rechazarán ${detalleIds.length} ${
            detalleIds.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'
          }. Es obligatorio indicar el motivo.`,
          nroRequerimiento: pedido.nro_requerimiento,
          etiquetaComentario: 'Motivo de rechazo',
          placeholderComentario: 'Explicá el motivo del rechazo...',
          comentarioObligatorio: true,
          textoBoton: 'Confirmar rechazo',
          varianteBoton: 'rojo',
          itemsSeleccionados: itemsSeleccionadosAccion,
          contextoPedido,
          onConfirmar: async (comentario) => {
            const { error } = await supabase.rpc('gestionar_items_requerimiento', {
              p_nro: pedido.nro_requerimiento,
              p_detalle_ids: detalleIds,
              p_accion: 'RECHAZAR',
              p_comentario: comentario,
              p_datos: {},
            });
            return { error: error?.message ?? null };
          },
        });
        break;

      case 'cancelar':
        setConfigAccionModal({
          titulo: 'Cancelar ítems del pedido',
          descripcion: `Se cancelarán ${detalleIds.length} ${
            detalleIds.length === 1 ? 'ítem seleccionado' : 'ítems seleccionados'
          }. Es obligatorio indicar el motivo.`,
          nroRequerimiento: pedido.nro_requerimiento,
          etiquetaComentario: 'Motivo de cancelación',
          placeholderComentario: 'Indicá por qué se cancelan los ítems...',
          comentarioObligatorio: true,
          textoBoton: 'Confirmar cancelación',
          varianteBoton: 'rojo',
          itemsSeleccionados: itemsSeleccionadosAccion,
          contextoPedido,
          onConfirmar: async (comentario) => {
            const { error } = await supabase.rpc('gestionar_items_requerimiento', {
              p_nro: pedido.nro_requerimiento,
              p_detalle_ids: detalleIds,
              p_accion: 'CANCELAR',
              p_comentario: comentario,
              p_datos: {},
            });
            return { error: error?.message ?? null };
          },
        });
        break;

      case 'dar_conformidad':
        setConfigAccionModal({
          titulo: 'Dar conformidad',
          descripcion:
            'Confirmás que la compra recibida coincide con lo solicitado en este requerimiento.',
          nroRequerimiento: pedido.nro_requerimiento,
          etiquetaComentario: 'Comentario (opcional)',
          placeholderComentario: 'Observaciones adicionales...',
          comentarioObligatorio: false,
          textoBoton: 'Dar conformidad',
          varianteBoton: 'verde',
          onConfirmar: async (comentario) => {
            const { error } = await supabase.rpc('resolver_conformidad', {
              p_nro: pedido.nro_requerimiento,
              p_conforme: true,
              p_comentario: comentario || null,
            });
            return { error: error?.message ?? null };
          },
        });
        break;

      case 'observar_compra':
        setConfigAccionModal({
          titulo: 'Observar compra',
          descripcion:
            'Se registrará una observación sobre la compra o entrega recibida.',
          nroRequerimiento: pedido.nro_requerimiento,
          etiquetaComentario: 'Detalle de la observación',
          placeholderComentario: 'Describí el desvío o problema detectado...',
          comentarioObligatorio: true,
          textoBoton: 'Registrar observación',
          varianteBoton: 'rojo',
          onConfirmar: async (comentario) => {
            const { error } = await supabase.rpc('resolver_conformidad', {
              p_nro: pedido.nro_requerimiento,
              p_conforme: false,
              p_comentario: comentario,
            });
            return { error: error?.message ?? null };
          },
        });
        break;
    }
  };

  const handleDuplicar = async (
    pedido: RequerimientoResumen,
    items: RequerimientoItemDetalle[]
  ) => {
    if (!onDuplicarPedido || items.length === 0 || duplicando) return;
    setDuplicando(true);
    setErrorDetalle(null);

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
            setErrorDetalle(errItem.message);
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
          setErrorDetalle(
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
      setErrorDetalle(
        err instanceof Error ? err.message : 'No se pudo duplicar el pedido.'
      );
    } finally {
      setDuplicando(false);
    }
  };

  const toggleTarjeta = (id: TarjetaFiltroId) => {
    setTarjetaActiva((actual) => (actual === id ? null : id));
  };

  const titulo =
    modo === 'pedidos_servicio' ? 'Pedidos de mi servicio' : 'Seguimiento';
  const subtitulo =
    modo === 'pedidos_servicio'
      ? 'Seguimiento y gestión de requerimientos de tu servicio.'
      : rol === 'Aprobador'
        ? 'Revisión y autorización de requerimientos pendientes.'
        : 'Panel operativo de seguimiento, compras, entregas y conformidades.';

  const tarjetas: Array<{
    id: TarjetaFiltroId;
    etiqueta: string;
    valor: number;
    destacadaRojo?: boolean;
  }> = [
    {
      id: 'pendientes_gestion',
      etiqueta: 'Pendientes de gestión',
      valor: contadores.pendientesGestion,
    },
    {
      id: 'pendientes_autorizacion',
      etiqueta: 'Pendientes de autorización',
      valor: contadores.pendientesAutorizacion,
    },
    {
      id: 'en_proceso',
      etiqueta: 'En proceso',
      valor: contadores.enProceso,
    },
    {
      id: 'urgentes_activos',
      etiqueta: 'Urgentes activos',
      valor: contadores.urgentesActivos,
      destacadaRojo: true,
    },
    ...(mostrarTarjetaConformidad
      ? [
          {
            id: 'pendientes_conformidad' as const,
            etiqueta: 'Pendientes de conformidad',
            valor: contadores.pendientesConformidad,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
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
            onClick={cargarRequerimientos}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualizar</span>
          </button>

          {onIrANuevoPedido && rol !== 'Aprobador' && (
            <button
              type="button"
              onClick={onIrANuevoPedido}
              className="inline-flex items-center rounded-md bg-[#EF4A23] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap"
            >
              Nuevo pedido
            </button>
          )}
        </div>
      </div>

      {errorServidor && (
        <ErrorAlert
          message={errorServidor}
          onDismiss={() => setErrorServidor(null)}
        />
      )}

      {/* Tarjetas de filtro */}
      <div
        className={`grid grid-cols-2 gap-3 sm:grid-cols-4 ${
          mostrarTarjetaConformidad ? 'xl:grid-cols-5' : 'xl:grid-cols-4'
        }`}
      >
        {tarjetas.map((t) => {
          const activa = tarjetaActiva === t.id;
          let claseTarjeta =
            'group flex flex-col justify-between rounded-lg border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 ';

          if (t.destacadaRojo) {
            claseTarjeta += activa
              ? 'border-[#DC2626] bg-red-50 ring-1 ring-[#DC2626] focus-visible:ring-[#DC2626]'
              : 'border-red-200 bg-red-50/40 hover:border-[#DC2626] hover:bg-red-50 focus-visible:ring-[#DC2626]';
          } else {
            claseTarjeta += activa
              ? 'border-[#EF4A23] bg-[#EF4A23]/5 ring-1 ring-[#EF4A23] focus-visible:ring-[#EF4A23]'
              : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 focus-visible:ring-[#EF4A23]';
          }

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => toggleTarjeta(t.id)}
              aria-pressed={activa}
              className={claseTarjeta}
            >
              <span
                className={`text-xs font-medium ${
                  t.destacadaRojo
                    ? 'text-[#DC2626]'
                    : activa
                      ? 'text-[#EF4A23]'
                      : 'text-zinc-600'
                }`}
              >
                {t.etiqueta}
              </span>
              <span
                className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
                  t.destacadaRojo ? 'text-[#DC2626]' : 'text-zinc-900'
                }`}
              >
                {cargando ? '—' : t.valor}
              </span>
            </button>
          );
        })}
      </div>

      {/* Barra de filtros + Tabla */}
      <div className="rounded-lg border border-zinc-200 bg-white">
        {/* Filtros */}
        <div className="border-b border-zinc-200 p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {/* Búsqueda texto */}
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={filtroTexto}
                onChange={(e) => setFiltroTexto(e.target.value)}
                placeholder="Buscar N°, solicitante o proveedor..."
                aria-label="Buscar por número, solicitante o proveedor"
                className="block w-full rounded-md border border-zinc-300 bg-white pl-9 pr-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>

            {/* Servicio */}
            <select
              value={filtroServicio}
              onChange={(e) => setFiltroServicio(e.target.value)}
              aria-label="Filtrar por servicio"
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              <option value="">Todos los servicios</option>
              {opcionesFiltro.servicios.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {/* Estado */}
            <select
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              aria-label="Filtrar por estado"
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              <option value="">Todos los estados</option>
              {opcionesFiltro.estados.map((est) => (
                <option key={est} value={est}>
                  {est}
                </option>
              ))}
            </select>

            {/* Prioridad */}
            <select
              value={filtroPrioridad}
              onChange={(e) => setFiltroPrioridad(e.target.value)}
              aria-label="Filtrar por prioridad"
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              <option value="">Todas las prioridades</option>
              {opcionesFiltro.prioridades.map((pr) => (
                <option key={pr} value={pr}>
                  {pr}
                </option>
              ))}
            </select>

            {/* Mostrar cerrados */}
            <label className="flex items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mostrarCerrados}
                onChange={(e) => setMostrarCerrados(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
              />
              <span className="whitespace-nowrap">Mostrar cerrados</span>
            </label>
          </div>

          {/* Segunda fila: rango de fechas + conteo + limpiar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
              <span>Fecha pedido:</span>
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setFechaDesde(e.target.value)}
                aria-label="Fecha desde"
                className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
              <span>a</span>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => setFechaHasta(e.target.value)}
                aria-label="Fecha hasta"
                className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
            </div>

            <div className="flex items-center gap-3">
              {hayFiltrosActivos && (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 underline-offset-2 hover:underline whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Limpiar filtros</span>
                </button>
              )}

              <span className="text-xs text-zinc-500 tabular-nums">
                {cargando
                  ? 'Cargando...'
                  : `${requerimientosFiltrados.length} ${
                      requerimientosFiltrados.length === 1 ? 'pedido' : 'pedidos'
                    }`}
              </span>
            </div>
          </div>
        </div>

        {/* Tabla */}
        {cargando ? (
          <div className="divide-y divide-zinc-100">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3.5 animate-pulse">
                <div className="h-4 w-12 rounded bg-zinc-200" />
                <div className="h-4 w-20 rounded bg-zinc-200" />
                <div className="h-4 w-32 rounded bg-zinc-200" />
                <div className="h-4 flex-1 rounded bg-zinc-200" />
                <div className="h-5 w-24 rounded bg-zinc-200" />
                <div className="h-3 w-20 rounded bg-zinc-200" />
              </div>
            ))}
          </div>
        ) : requerimientosFiltrados.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900">
              No hay requerimientos para mostrar con los filtros actuales.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {hayFiltrosActivos
                ? 'Probá limpiando los filtros o activando «Mostrar cerrados».'
                : 'Todavía no hay pedidos registrados.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-zinc-200 text-sm">
              <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-600">
                <tr>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                    N°
                  </th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                    Fecha
                  </th>
                  <th scope="col" className="px-3.5 py-3">
                    Solicitante
                  </th>
                  <th scope="col" className="px-3.5 py-3">
                    Servicio
                  </th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                    Prioridad
                  </th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                    Estado
                  </th>
                  <th scope="col" className="px-3.5 py-3 text-right whitespace-nowrap">
                    Días
                  </th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">
                    Progreso
                  </th>
                  <th scope="col" className="px-3.5 py-3 text-center whitespace-nowrap">
                    Semáforo
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 bg-white">
                {requerimientosFiltrados.map((p) => {
                  const esUrgente = esPrioridadUrgente(p.prioridad);
                  const servicio = String(p.servicio ?? p.servicio_nombre ?? '—');
                  const solicitante = String(
                    p.solicitante ?? p.solicitante_nombre ?? '—'
                  );
                  const semaforoInfo = obtenerColorSemaforo(p.semaforo);
                  const diasAbierto =
                    p.dias_abierto !== null && p.dias_abierto !== undefined
                      ? p.dias_abierto
                      : 0;
                  const plazoObj =
                    p.plazo_objetivo_dias !== null &&
                    p.plazo_objetivo_dias !== undefined
                      ? p.plazo_objetivo_dias
                      : '—';
                  const tooltipSemaforo = `${diasAbierto} días de un objetivo de ${plazoObj}`;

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
                      <td className="px-3.5 py-3 font-mono font-semibold tabular-nums text-zinc-900 whitespace-nowrap">
                        {p.nro_requerimiento}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-xs tabular-nums text-zinc-600 whitespace-nowrap">
                        {formatearFechaAR(p.fecha_pedido)}
                      </td>
                      <td className="px-3.5 py-3 text-zinc-800 max-w-[160px] truncate">
                        {solicitante}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-900 max-w-[180px] truncate">
                        {servicio}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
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
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${obtenerClasesEstado(
                            p.estado
                          )}`}
                        >
                          {p.estado}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                        {p.dias_abierto !== null && p.dias_abierto !== undefined
                          ? p.dias_abierto
                          : '—'}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <BarraProgresoHitos pedido={p} items={itemsDePedido} />
                      </td>
                      <td className="px-3.5 py-3 text-center whitespace-nowrap">
                        <span
                          title={tooltipSemaforo}
                          aria-label={`${semaforoInfo.etiqueta}: ${tooltipSemaforo}`}
                          className="inline-flex items-center justify-center p-1"
                        >
                          <span
                            className={`h-3 w-3 rounded-full ${semaforoInfo.bg}`}
                          />
                        </span>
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
      <SeguimientoDetalleDrawer
        pedido={pedidoSeleccionado}
        items={itemsDetalle}
        entregas={entregasDetalle}
        auditoria={auditoriaDetalle}
        cargandoDetalle={cargandoDetalle}
        errorDetalle={errorDetalle}
        usuario={usuario}
        serviciosAutorizadosAdminContrato={serviciosAdminContrato}
        duplicando={duplicando}
        onCerrar={() => setPedidoSeleccionado(null)}
        onEjecutarAccion={handleEjecutarAccion}
        onDuplicar={onDuplicarPedido ? handleDuplicar : undefined}
      />

      {/* Modales de acciones */}
      <RegistrarCompraModal
        abierto={modalCompra !== null}
        titulo={modalCompra?.titulo ?? 'Registrar compra'}
        nroRequerimiento={modalCompra?.pedido.nro_requerimiento ?? null}
        detalleIds={modalCompra?.detalleIds ?? []}
        itemsSeleccionados={itemsSeleccionadosCompra}
        fechaPedido={modalCompra?.pedido.fecha_pedido}
        permitirFechaAnteriorPedido={
          modalCompra?.permitirFechaAnteriorPedido ?? false
        }
        onCerrar={() => setModalCompra(null)}
        onGuardado={refrescarTodoDespuesDeAccion}
      />

      <RequiereAutorizacionModal
        abierto={pedidoAutorizacion !== null}
        nroRequerimiento={pedidoAutorizacion?.pedido.nro_requerimiento ?? null}
        detalleIds={pedidoAutorizacion?.detalleIds ?? []}
        onCerrar={() => setPedidoAutorizacion(null)}
        onGuardado={refrescarTodoDespuesDeAccion}
      />

      <RegistrarEntregaModal
        abierto={pedidoEntrega !== null}
        nroRequerimiento={pedidoEntrega?.pedido.nro_requerimiento ?? null}
        detalleIds={pedidoEntrega?.detalleIds ?? []}
        itemsSeleccionados={itemsSeleccionadosEntrega}
        onCerrar={() => setPedidoEntrega(null)}
        onGuardado={refrescarTodoDespuesDeAccion}
      />

      <AccionComentarioModal
        config={configAccionModal}
        onCerrar={() => setConfigAccionModal(null)}
        onExito={refrescarTodoDespuesDeAccion}
      />
    </div>
  );
}
