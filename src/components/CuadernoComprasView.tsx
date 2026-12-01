import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  FileDown,
  PackageCheck,
  RefreshCw,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabase } from '../config/supabase';
import type {
  EntregaDetalle,
  PrioridadItem,
  ProveedorItem,
  RequerimientoItemDetalle,
  RequerimientoResumen,
  ServicioOption,
} from '../types/requerimientos';
import {
  esEstadoCerradoNegativo,
  necesitaAutorizacionItem,
  normalizarTexto,
  obtenerCantCompradaItem,
  obtenerCantPendienteItem,
} from '../utils/estados';
import {
  extraerFechaISO,
  formatearFechaAR,
  formatearFechaHoraAR,
  obtenerFechaHoyISO,
} from '../utils/formatters';
import { ErrorAlert } from './ErrorAlert';
import { RegistrarCompraModal } from './modals/RegistrarCompraModal';

type PestanaCuaderno = 'lista' | 'calendario';
type FiltroUrgencia = 'todos' | 'vencidos' | 'vence_hoy' | 'esta_semana';
type EstadoPlazo = 'vencido' | 'vence_hoy' | 'a_tiempo';

interface ItemCuaderno {
  claveUnica: string;
  detalleId: string | number | null;
  itemOriginal: RequerimientoItemDetalle;
  pedidoOriginal: RequerimientoResumen | null;
  nroRequerimiento: string | number;
  servicio: string;
  codigo: string;
  descripcion: string;
  unidad: string;
  cantidadPedida: number;
  cantComprada: number;
  cantPendiente: number;
  proveedorSugerido: string | null;
  observaciones: string | null;
  prioridad: string;
  fechaPedidoISO: string;
  fechaLimiteISO: string;
  estadoPlazo: EstadoPlazo;
  etiquetaPlazo: string;
}

interface MovimientoAgenda {
  clave: string;
  tipo: 'compra' | 'entrega';
  fechaISO: string;
  nroRequerimiento: string | number;
  servicio: string;
  descripcion: string;
  cantidadTexto: string;
  detalleExtra: string | null;
}

const DIAS_SEMANA_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MESES_LARGO = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function sumarDiasISO(fechaISO: string, dias: number): string {
  const m = fechaISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const fecha = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + dias);
  return extraerFechaISO(fecha);
}

function formatearFechaLargaAR(fechaISO: string): string {
  const m = fechaISO.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return fechaISO;
  const fecha = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const texto = fecha.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function obtenerDetalleId(it: RequerimientoItemDetalle): string | number | null {
  const raw = it.detalle_id ?? it.id;
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const s = String(raw).trim();
  return /^\d+$/.test(s) ? Number(s) : s;
}

function construirTextoWhatsApp(items: ItemCuaderno[]): string {
  if (items.length === 0) return '';
  const bloques = items.map((it) => {
    const unidadTxt = it.unidad ? ` ${it.unidad}` : '';
    return `• *Req #${it.nroRequerimiento}* — ${it.servicio}\n  ${it.cantPendiente}${unidadTxt} x ${it.descripcion} (${it.etiquetaPlazo})`;
  });
  return `📋 *Para comprar*\n\n${bloques.join('\n\n')}`;
}

async function copiarAlPortapapelesSeguro(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Continuar con fallback de textarea oculto
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = texto;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CuadernoComprasView() {
  const hoyISO = obtenerFechaHoyISO();

  const [pestana, setPestana] = useState<PestanaCuaderno>('lista');
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [avisoInline, setAvisoInline] = useState<string | null>(null);

  // Datos crudos desde Supabase
  const [itemsRaw, setItemsRaw] = useState<RequerimientoItemDetalle[]>([]);
  const [requerimientosRaw, setRequerimientosRaw] = useState<RequerimientoResumen[]>([]);
  const [prioridadesRaw, setPrioridadesRaw] = useState<PrioridadItem[]>([]);
  const [serviciosRaw, setServiciosRaw] = useState<ServicioOption[]>([]);
  const [proveedoresRaw, setProveedoresRaw] = useState<ProveedorItem[]>([]);
  const [entregasRaw, setEntregasRaw] = useState<EntregaDetalle[]>([]);

  // Filtros
  const [filtroUrgencia, setFiltroUrgencia] = useState<FiltroUrgencia>('todos');
  const [filtroServicio, setFiltroServicio] = useState('');
  const [filtroTexto, setFiltroTexto] = useState('');

  // Selección por checkbox en Lista para comprar
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());

  // Feedback WhatsApp y PDF (2.5s)
  const [copiadoLista, setCopiadoLista] = useState(false);
  const [copiadoAgenda, setCopiadoAgenda] = useState(false);
  const [pdfExportado, setPdfExportado] = useState(false);
  const timerListaRef = useRef<number | null>(null);
  const timerAgendaRef = useRef<number | null>(null);
  const timerPdfRef = useRef<number | null>(null);

  // Calendario
  const [mesCalendario, setMesCalendario] = useState<{ anio: number; mes: number }>(() => {
    const ahora = new Date();
    return { anio: ahora.getFullYear(), mes: ahora.getMonth() };
  });
  const [fechaSeleccionadaISO, setFechaSeleccionadaISO] = useState<string>(hoyISO);

  // Modal de compra (reutilizando el componente existente)
  const [modalCompra, setModalCompra] = useState<{
    titulo: string;
    nroRequerimiento: number | string;
    detalleIds: Array<string | number>;
    itemsSeleccionados: RequerimientoItemDetalle[];
    fechaPedido: string | null | undefined;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (timerListaRef.current) window.clearTimeout(timerListaRef.current);
      if (timerAgendaRef.current) window.clearTimeout(timerAgendaRef.current);
      if (timerPdfRef.current) window.clearTimeout(timerPdfRef.current);
    };
  }, []);

  const cargarCuaderno = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const [resItems, resReqs, resPrioridades, resServicios, resProveedores, resEntregas] =
        await Promise.all([
          supabase.from('v_requerimiento_items').select('*').limit(5000),
          supabase.from('v_requerimientos').select('*').limit(2000),
          supabase
            .from('prioridades')
            .select('id, nombre, orden, plazo_objetivo_dias, activo'),
          supabase
            .from('servicios')
            .select('id, nombre')
            .eq('activo', true)
            .order('orden', { ascending: true })
            .order('nombre', { ascending: true }),
          supabase.from('proveedores').select('id, razon_social').limit(2000),
          supabase.from('v_entregas').select('*').limit(2000),
        ]);

      if (resItems.error) {
        setErrorServidor(resItems.error.message);
        return;
      }
      if (resReqs.error) {
        setErrorServidor(resReqs.error.message);
        return;
      }

      setItemsRaw((resItems.data ?? []) as RequerimientoItemDetalle[]);
      setRequerimientosRaw((resReqs.data ?? []) as RequerimientoResumen[]);
      setPrioridadesRaw((resPrioridades.data ?? []) as PrioridadItem[]);
      setServiciosRaw((resServicios.data ?? []) as ServicioOption[]);
      setProveedoresRaw((resProveedores.data ?? []) as ProveedorItem[]);
      setEntregasRaw(
        resEntregas.error ? [] : ((resEntregas.data ?? []) as EntregaDetalle[])
      );
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el cuaderno de compras.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarCuaderno();
  }, [cargarCuaderno]);

  // Índices auxiliares para cruzar requerimientos, prioridades y proveedores
  const mapas = useMemo(() => {
    const reqPorId = new Map<string, RequerimientoResumen>();
    const reqPorNro = new Map<string, RequerimientoResumen>();
    requerimientosRaw.forEach((req) => {
      if (req.id !== undefined && req.id !== null) {
        reqPorId.set(String(req.id).trim(), req);
      }
      if (req.nro_requerimiento !== undefined && req.nro_requerimiento !== null) {
        reqPorNro.set(String(req.nro_requerimiento).trim(), req);
      }
    });

    const plazoPorPrioridad = new Map<string, number>();
    prioridadesRaw.forEach((p) => {
      if (p.nombre && Number.isFinite(Number(p.plazo_objetivo_dias))) {
        plazoPorPrioridad.set(normalizarTexto(p.nombre), Number(p.plazo_objetivo_dias));
      }
    });

    const proveedorPorId = new Map<string, string>();
    proveedoresRaw.forEach((prov) => {
      if (prov.id !== undefined && prov.id !== null && prov.razon_social) {
        proveedorPorId.set(String(prov.id).trim(), prov.razon_social);
      }
    });

    return { reqPorId, reqPorNro, plazoPorPrioridad, proveedorPorId };
  }, [requerimientosRaw, prioridadesRaw, proveedoresRaw]);

  // Lista completa de ítems habilitados para comprar con saldo pendiente
  const itemsParaComprar = useMemo<ItemCuaderno[]>(() => {
    const resultado: ItemCuaderno[] = [];

    itemsRaw.forEach((it, idx) => {
      const cantPendiente = obtenerCantPendienteItem(it);
      if (cantPendiente <= 0) return;

      const reqIdKey =
        it.requerimiento_id !== undefined && it.requerimiento_id !== null
          ? String(it.requerimiento_id).trim()
          : '';
      const nroKey =
        it.nro_requerimiento !== undefined && it.nro_requerimiento !== null
          ? String(it.nro_requerimiento).trim()
          : '';

      const pedido =
        (reqIdKey ? mapas.reqPorId.get(reqIdKey) : undefined) ??
        (nroKey ? mapas.reqPorNro.get(nroKey) : undefined) ??
        (reqIdKey ? mapas.reqPorNro.get(reqIdKey) : undefined) ??
        null;

      if (pedido && esEstadoCerradoNegativo(pedido.estado)) return;

      const estItemNorm = normalizarTexto(it.estado);
      const estPedidoNorm = normalizarTexto(pedido?.estado);

      const estadoPermitido =
        estItemNorm === 'pendiente de gestion' ||
        estItemNorm === 'aprobado para compra' ||
        estItemNorm === 'compra parcial' ||
        estItemNorm === 'comprado parcial' ||
        (estItemNorm === '' && estPedidoNorm !== 'pendiente de autorizacion');

      if (!estadoPermitido) return;
      if (necesitaAutorizacionItem(it, pedido)) return;

      const nroRequerimiento =
        it.nro_requerimiento ?? pedido?.nro_requerimiento ?? it.requerimiento_id ?? '—';

      const servicio = String(
        pedido?.servicio_nombre ??
          pedido?.servicio ??
          (typeof it.servicio_nombre === 'string' ? it.servicio_nombre : '') ??
          (typeof it.servicio === 'string' ? it.servicio : '') ??
          'Sin servicio'
      ).trim() || 'Sin servicio';

      const prioridad = String(
        pedido?.prioridad ?? (typeof it.prioridad === 'string' ? it.prioridad : '') ?? 'Normal'
      ).trim() || 'Normal';

      const fechaPedidoISO = extraerFechaISO(
        pedido?.fecha_pedido ??
          (typeof it.fecha_pedido === 'string' ? it.fecha_pedido : null)
      );

      let plazoDias: number | null = null;
      if (
        pedido?.plazo_objetivo_dias !== undefined &&
        pedido?.plazo_objetivo_dias !== null &&
        Number.isFinite(Number(pedido.plazo_objetivo_dias))
      ) {
        plazoDias = Number(pedido.plazo_objetivo_dias);
      } else {
        const diasPrioridad = mapas.plazoPorPrioridad.get(normalizarTexto(prioridad));
        if (diasPrioridad !== undefined) {
          plazoDias = diasPrioridad;
        }
      }

      const fechaLimiteISO =
        fechaPedidoISO && plazoDias !== null
          ? sumarDiasISO(fechaPedidoISO, plazoDias)
          : fechaPedidoISO;

      let estadoPlazo: EstadoPlazo = 'a_tiempo';
      let etiquetaPlazo = 'A tiempo';
      if (fechaLimiteISO) {
        if (fechaLimiteISO < hoyISO) {
          estadoPlazo = 'vencido';
          etiquetaPlazo = 'Vencido';
        } else if (fechaLimiteISO === hoyISO) {
          estadoPlazo = 'vence_hoy';
          etiquetaPlazo = 'Vence hoy';
        }
      }

      const provIdRaw =
        it.proveedor_id !== undefined && it.proveedor_id !== null
          ? String(it.proveedor_id).trim()
          : '';
      const proveedorSugeridoRaw =
        it.proveedor_nombre ??
        it.proveedor_razon_social ??
        it.proveedor ??
        (provIdRaw ? mapas.proveedorPorId.get(provIdRaw) : null) ??
        pedido?.proveedor_nombre ??
        pedido?.proveedor_razon_social ??
        pedido?.proveedor ??
        null;

      const detalleId = obtenerDetalleId(it);
      const claveUnica = `${nroRequerimiento}-${detalleId ?? idx}`;

      resultado.push({
        claveUnica,
        detalleId,
        itemOriginal: it,
        pedidoOriginal: pedido,
        nroRequerimiento,
        servicio,
        codigo: (it.codigo ?? '').trim(),
        descripcion: (it.descripcion ?? it.item_descripcion ?? 'Ítem sin descripción').trim(),
        unidad: (it.unidad ?? '').trim(),
        cantidadPedida: Number(it.cantidad ?? 0),
        cantComprada: obtenerCantCompradaItem(it),
        cantPendiente,
        proveedorSugerido:
          typeof proveedorSugeridoRaw === 'string' && proveedorSugeridoRaw.trim() !== ''
            ? proveedorSugeridoRaw.trim()
            : null,
        observaciones:
          (it.observaciones_item ?? it.observaciones ?? '').trim() || null,
        prioridad,
        fechaPedidoISO,
        fechaLimiteISO,
        estadoPlazo,
        etiquetaPlazo,
      });
    });

    // Ordenar más urgentes primero (vencidos arriba, luego fecha límite más próxima, luego Req #)
    resultado.sort((a, b) => {
      const fA = a.fechaLimiteISO || '9999-12-31';
      const fB = b.fechaLimiteISO || '9999-12-31';
      if (fA !== fB) return fA.localeCompare(fB);
      return Number(a.nroRequerimiento) - Number(b.nroRequerimiento);
    });

    return resultado;
  }, [itemsRaw, mapas, hoyISO]);

  // Opciones de servicio combinando tabla servicios + servicios presentes en ítems
  const opcionesServicio = useMemo(() => {
    const mapa = new Map<string, string>();
    serviciosRaw.forEach((s) => {
      if (s.nombre) mapa.set(normalizarTexto(s.nombre), s.nombre.trim());
    });
    itemsParaComprar.forEach((it) => {
      if (it.servicio && it.servicio !== 'Sin servicio') {
        mapa.set(normalizarTexto(it.servicio), it.servicio);
      }
    });
    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, 'es-AR'));
  }, [serviciosRaw, itemsParaComprar]);

  // Filtro base (Servicio + Texto) compartido para contadores y calendario
  const itemsFiltradosBase = useMemo(() => {
    const q = normalizarTexto(filtroTexto);
    const servNorm = normalizarTexto(filtroServicio);

    return itemsParaComprar.filter((it) => {
      if (servNorm && normalizarTexto(it.servicio) !== servNorm) return false;
      if (q) {
        const textoItem = normalizarTexto(
          `${it.nroRequerimiento} ${it.codigo} ${it.descripcion} ${it.servicio} ${it.proveedorSugerido ?? ''}`
        );
        if (!textoItem.includes(q)) return false;
      }
      return true;
    });
  }, [itemsParaComprar, filtroServicio, filtroTexto]);

  const limiteSemanaISO = useMemo(() => sumarDiasISO(hoyISO, 7), [hoyISO]);

  const contadoresUrgencia = useMemo(() => {
    let vencidos = 0;
    let venceHoy = 0;
    let estaSemana = 0;
    itemsFiltradosBase.forEach((it) => {
      if (it.estadoPlazo === 'vencido') vencidos += 1;
      if (it.estadoPlazo === 'vence_hoy') venceHoy += 1;
      if (
        it.fechaLimiteISO &&
        it.fechaLimiteISO >= hoyISO &&
        it.fechaLimiteISO <= limiteSemanaISO
      ) {
        estaSemana += 1;
      }
    });
    return {
      todos: itemsFiltradosBase.length,
      vencidos,
      venceHoy,
      estaSemana,
    };
  }, [itemsFiltradosBase, hoyISO, limiteSemanaISO]);

  // Items finales visibles en Lista para comprar
  const itemsVisibles = useMemo(() => {
    if (filtroUrgencia === 'todos') return itemsFiltradosBase;
    if (filtroUrgencia === 'vencidos') {
      return itemsFiltradosBase.filter((it) => it.estadoPlazo === 'vencido');
    }
    if (filtroUrgencia === 'vence_hoy') {
      return itemsFiltradosBase.filter((it) => it.estadoPlazo === 'vence_hoy');
    }
    return itemsFiltradosBase.filter(
      (it) =>
        it.fechaLimiteISO &&
        it.fechaLimiteISO >= hoyISO &&
        it.fechaLimiteISO <= limiteSemanaISO
    );
  }, [itemsFiltradosBase, filtroUrgencia, hoyISO, limiteSemanaISO]);

  // Limpiar selecciones que ya no estén visibles tras refrescar o filtrar
  useEffect(() => {
    const clavesVisibles = new Set(itemsVisibles.map((it) => it.claveUnica));
    setSeleccionados((prev) => {
      let cambio = false;
      const next = new Set<string>();
      prev.forEach((k) => {
        if (clavesVisibles.has(k)) {
          next.add(k);
        } else {
          cambio = true;
        }
      });
      return cambio ? next : prev;
    });
  }, [itemsVisibles]);

  const itemsSeleccionadosLista = useMemo(
    () => itemsVisibles.filter((it) => seleccionados.has(it.claveUnica)),
    [itemsVisibles, seleccionados]
  );

  const itemsObjetivoAccion =
    itemsSeleccionadosLista.length > 0 ? itemsSeleccionadosLista : itemsVisibles;

  const todosVisiblesSeleccionados =
    itemsVisibles.length > 0 && itemsSeleccionadosLista.length === itemsVisibles.length;

  const toggleSeleccion = (clave: string) => {
    setAvisoInline(null);
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(clave)) next.delete(clave);
      else next.add(clave);
      return next;
    });
  };

  const toggleSeleccionarTodos = () => {
    setAvisoInline(null);
    if (todosVisiblesSeleccionados) {
      setSeleccionados(new Set());
    } else {
      setSeleccionados(new Set(itemsVisibles.map((it) => it.claveUnica)));
    }
  };

  const abrirCompraParaItem = (it: ItemCuaderno) => {
    setAvisoInline(null);
    if (it.detalleId === null) {
      setAvisoInline('No se pudo identificar el ítem para registrar la compra.');
      return;
    }
    setModalCompra({
      titulo: 'Registrar compra',
      nroRequerimiento: it.nroRequerimiento,
      detalleIds: [it.detalleId],
      itemsSeleccionados: [it.itemOriginal],
      fechaPedido: it.pedidoOriginal?.fecha_pedido ?? it.fechaPedidoISO,
    });
  };

  const handleCompraDesdeBarra = () => {
    setAvisoInline(null);
    if (itemsObjetivoAccion.length === 0) return;

    const conDetalle = itemsObjetivoAccion.filter((it) => it.detalleId !== null);
    if (conDetalle.length === 0) {
      setAvisoInline('Los ítems elegidos no tienen un identificador válido para compra.');
      return;
    }

    const reqsDistintos = Array.from(
      new Set(conDetalle.map((it) => String(it.nroRequerimiento)))
    );

    if (reqsDistintos.length > 1) {
      setAvisoInline(
        `Los ítems pertenecen a ${reqsDistintos.length} pedidos distintos (Req #${reqsDistintos
          .slice(0, 4)
          .join(', #')}${reqsDistintos.length > 4 ? '...' : ''}). Tildá ítems de un mismo Req # para comprarlos juntos, o usá el botón "Comprar" de cada renglón.`
      );
      return;
    }

    const primero = conDetalle[0];
    setModalCompra({
      titulo:
        conDetalle.length === 1
          ? 'Registrar compra'
          : `Registrar compra (${conDetalle.length} ítems)`,
      nroRequerimiento: primero.nroRequerimiento,
      detalleIds: conDetalle.map((it) => it.detalleId as string | number),
      itemsSeleccionados: conDetalle.map((it) => it.itemOriginal),
      fechaPedido: primero.pedidoOriginal?.fecha_pedido ?? primero.fechaPedidoISO,
    });
  };

  const handleCopiarWhatsAppLista = async () => {
    if (itemsObjetivoAccion.length === 0) return;
    const texto = construirTextoWhatsApp(itemsObjetivoAccion);
    const ok = await copiarAlPortapapelesSeguro(texto);
    if (!ok) {
      setAvisoInline('No pudimos copiar automáticamente al portapapeles en este navegador.');
      return;
    }
    setCopiadoLista(true);
    if (timerListaRef.current) window.clearTimeout(timerListaRef.current);
    timerListaRef.current = window.setTimeout(() => {
      setCopiadoLista(false);
    }, 2500);
  };

  const handleExportarPDF = () => {
    setAvisoInline(null);
    if (itemsObjetivoAccion.length === 0) return;

    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margenX = 14;
      const anchoUtil = pageWidth - margenX * 2;
      const ahora = new Date();

      // Encabezado estilo hoja / planilla A4
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(120, 113, 108);
      doc.text('BAILAC ARGENTINA · CUADERNO DE COMPRAS', margenX, 15);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(24, 24, 27);
      doc.text('Lista de Compras', margenX, 23);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(87, 83, 78);
      doc.text(`Emitido: ${formatearFechaHoraAR(ahora)}`, pageWidth - margenX, 17, {
        align: 'right',
      });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(24, 24, 27);
      doc.text(
        `Total de renglones: ${itemsObjetivoAccion.length}`,
        pageWidth - margenX,
        23,
        { align: 'right' }
      );

      // Línea divisoria acentuada
      doc.setDrawColor(239, 74, 35);
      doc.setLineWidth(0.7);
      doc.line(margenX, 26.5, pageWidth - margenX, 26.5);

      // Filtros aplicados
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(87, 83, 78);
      const textoFiltros = doc.splitTextToSize(
        `Filtros aplicados: ${resumenFiltrosPDF}`,
        anchoUtil
      );
      doc.text(textoFiltros, margenX, 32);

      const inicioTablaY = 32 + textoFiltros.length * 4 + 3;

      const filas = itemsObjetivoAccion.map((it) => {
        const descCompleta = [
          `${it.codigo ? `[${it.codigo}] ` : ''}${it.descripcion}`,
          it.proveedorSugerido ? `Prov: ${it.proveedorSugerido}` : null,
        ]
          .filter(Boolean)
          .join('\n');

        return [
          `#${it.nroRequerimiento}`,
          it.servicio,
          descCompleta,
          `${it.cantPendiente}${it.unidad ? ` ${it.unidad}` : ''}`,
          it.fechaLimiteISO ? formatearFechaAR(it.fechaLimiteISO) : '—',
          it.etiquetaPlazo,
        ];
      });

      autoTable(doc, {
        startY: inicioTablaY,
        margin: { left: margenX, right: margenX, bottom: 18 },
        head: [
          ['Req #', 'Servicio', 'Ítem', 'Cantidad pendiente', 'Fecha límite', 'Estado'],
        ],
        body: filas,
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8.5,
          cellPadding: 2.5,
          textColor: [24, 24, 27],
          lineColor: [226, 218, 202],
          lineWidth: 0.2,
          valign: 'middle',
        },
        headStyles: {
          fillColor: [245, 240, 228],
          textColor: [41, 37, 36],
          fontStyle: 'bold',
          lineColor: [214, 206, 190],
          lineWidth: 0.3,
        },
        alternateRowStyles: {
          fillColor: [252, 251, 247],
        },
        columnStyles: {
          0: { cellWidth: 16, fontStyle: 'bold', halign: 'left' },
          1: { cellWidth: 30 },
          2: { cellWidth: 68 },
          3: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
          4: { cellWidth: 22, halign: 'center' },
          5: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 5) {
            const val = String(data.cell.raw ?? '');
            if (val === 'Vencido') {
              data.cell.styles.textColor = [185, 28, 28];
            } else if (val === 'Vence hoy') {
              data.cell.styles.textColor = [180, 83, 9];
            } else {
              data.cell.styles.textColor = [21, 128, 61];
            }
          }
        },
        didDrawPage: (data) => {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(120, 113, 108);
          doc.text(
            `Cuaderno de Compras · ${itemsObjetivoAccion.length} ${
              itemsObjetivoAccion.length === 1 ? 'renglón' : 'renglones'
            }`,
            margenX,
            pageHeight - 8
          );
          const totalPaginas = doc.getNumberOfPages();
          doc.text(
            `Página ${data.pageNumber} de ${totalPaginas}`,
            pageWidth - margenX,
            pageHeight - 8,
            { align: 'right' }
          );
        },
      });

      const nombreArchivo = `lista-de-compras-${hoyISO}.pdf`;
      const blob = doc.output('blob');
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombreArchivo;
      enlace.style.display = 'none';
      document.body.appendChild(enlace);
      enlace.click();
      document.body.removeChild(enlace);
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);

      setPdfExportado(true);
      if (timerPdfRef.current) window.clearTimeout(timerPdfRef.current);
      timerPdfRef.current = window.setTimeout(() => {
        setPdfExportado(false);
      }, 2500);
    } catch (err: unknown) {
      setAvisoInline(
        err instanceof Error
          ? `No se pudo generar el PDF: ${err.message}`
          : 'No se pudo generar el archivo PDF.'
      );
    }
  };

  // --- Datos para Calendario y Agenda ---
  const movimientosRegistrados = useMemo<MovimientoAgenda[]>(() => {
    const movs: MovimientoAgenda[] = [];

    // Compras registradas por ítem (con fecha_compra y cant_comprada > 0)
    itemsRaw.forEach((it, idx) => {
      const fechaCompraISO = extraerFechaISO(it.fecha_compra);
      const cantComp = obtenerCantCompradaItem(it);
      if (!fechaCompraISO || cantComp <= 0) return;

      const reqIdKey =
        it.requerimiento_id !== undefined && it.requerimiento_id !== null
          ? String(it.requerimiento_id).trim()
          : '';
      const nroKey =
        it.nro_requerimiento !== undefined && it.nro_requerimiento !== null
          ? String(it.nro_requerimiento).trim()
          : '';
      const pedido =
        (reqIdKey ? mapas.reqPorId.get(reqIdKey) : undefined) ??
        (nroKey ? mapas.reqPorNro.get(nroKey) : undefined) ??
        null;

      const nroReq =
        it.nro_requerimiento ?? pedido?.nro_requerimiento ?? it.requerimiento_id ?? '—';
      const servicio = String(
        pedido?.servicio_nombre ?? pedido?.servicio ?? 'Sin servicio'
      ).trim();

      if (filtroServicio && normalizarTexto(servicio) !== normalizarTexto(filtroServicio)) {
        return;
      }

      const descripcion = (it.descripcion ?? it.item_descripcion ?? 'Ítem comprado').trim();
      const unidad = (it.unidad ?? '').trim();
      const prov =
        it.proveedor_nombre ?? it.proveedor_razon_social ?? it.proveedor ?? null;
      const oc = it.orden_compra ? `OC ${it.orden_compra}` : null;
      const detalleExtra = [prov, oc].filter(Boolean).join(' · ') || null;

      movs.push({
        clave: `compra-${nroReq}-${it.detalle_id ?? it.id ?? idx}`,
        tipo: 'compra',
        fechaISO: fechaCompraISO,
        nroRequerimiento: nroReq,
        servicio,
        descripcion,
        cantidadTexto: `${cantComp}${unidad ? ` ${unidad}` : ''}`,
        detalleExtra,
      });
    });

    // Entregas registradas desde v_entregas
    entregasRaw.forEach((ent, idx) => {
      const fechaEntISO = extraerFechaISO(ent.fecha ?? ent.fecha_entrega ?? ent.created_at);
      if (!fechaEntISO) return;

      const reqIdKey =
        ent.requerimiento_id !== undefined && ent.requerimiento_id !== null
          ? String(ent.requerimiento_id).trim()
          : '';
      const nroKey =
        ent.nro_requerimiento !== undefined && ent.nro_requerimiento !== null
          ? String(ent.nro_requerimiento).trim()
          : '';
      const pedido =
        (reqIdKey ? mapas.reqPorId.get(reqIdKey) : undefined) ??
        (nroKey ? mapas.reqPorNro.get(nroKey) : undefined) ??
        null;

      const nroReq =
        ent.nro_requerimiento ?? pedido?.nro_requerimiento ?? ent.requerimiento_id ?? '—';
      const servicio = String(
        pedido?.servicio_nombre ?? pedido?.servicio ?? 'Sin servicio'
      ).trim();

      if (filtroServicio && normalizarTexto(servicio) !== normalizarTexto(filtroServicio)) {
        return;
      }

      const descripcion = String(
        ent.item_descripcion ?? ent.descripcion ?? ent.item_nombre ?? 'Entrega registrada'
      ).trim();
      const cantEnt = ent.cantidad_entregada ?? ent.cant_entregada ?? ent.cantidad ?? null;
      const unidad = (ent.unidad ?? '').trim();
      const cantidadTexto =
        cantEnt !== null && cantEnt !== undefined
          ? `${cantEnt}${unidad ? ` ${unidad}` : ''}`
          : 'Registrada';
      const quien =
        ent.registrado_por ?? ent.personal_nombre ?? ent.usuario_nombre ?? ent.usuario ?? null;
      const obs = ent.comentario ?? ent.observacion ?? ent.observaciones ?? null;
      const detalleExtra = [quien, obs].filter(Boolean).join(' · ') || null;

      movs.push({
        clave: `entrega-${nroReq}-${ent.id ?? idx}`,
        tipo: 'entrega',
        fechaISO: fechaEntISO,
        nroRequerimiento: nroReq,
        servicio,
        descripcion,
        cantidadTexto,
        detalleExtra,
      });
    });

    return movs;
  }, [itemsRaw, entregasRaw, mapas, filtroServicio]);

  const vencimientosPorFecha = useMemo(() => {
    const mapa = new Map<string, ItemCuaderno[]>();
    itemsFiltradosBase.forEach((it) => {
      if (!it.fechaLimiteISO) return;
      const lista = mapa.get(it.fechaLimiteISO);
      if (lista) lista.push(it);
      else mapa.set(it.fechaLimiteISO, [it]);
    });
    return mapa;
  }, [itemsFiltradosBase]);

  const movimientosPorFecha = useMemo(() => {
    const mapa = new Map<string, MovimientoAgenda[]>();
    movimientosRegistrados.forEach((mov) => {
      const lista = mapa.get(mov.fechaISO);
      if (lista) lista.push(mov);
      else mapa.set(mov.fechaISO, [mov]);
    });
    return mapa;
  }, [movimientosRegistrados]);

  const celdasCalendario = useMemo(() => {
    const { anio, mes } = mesCalendario;
    const primerDia = new Date(anio, mes, 1);
    const diaSemanaJS = primerDia.getDay(); // 0=Dom..6=Sáb
    const offsetLunes = (diaSemanaJS + 6) % 7; // 0=Lun..6=Dom
    const diasEnMes = new Date(anio, mes + 1, 0).getDate();

    const celdas: Array<{
      fechaISO: string;
      numeroDia: number;
      esMesActual: boolean;
    }> = [];

    // Días del mes anterior para completar la primera semana
    for (let i = offsetLunes - 1; i >= 0; i--) {
      const d = new Date(anio, mes, -i);
      celdas.push({
        fechaISO: extraerFechaISO(d),
        numeroDia: d.getDate(),
        esMesActual: false,
      });
    }

    // Días del mes actual
    for (let d = 1; d <= diasEnMes; d++) {
      const fecha = new Date(anio, mes, d);
      celdas.push({
        fechaISO: extraerFechaISO(fecha),
        numeroDia: d,
        esMesActual: true,
      });
    }

    // Días del mes siguiente para completar filas de 7
    let extra = 1;
    while (celdas.length % 7 !== 0) {
      const fecha = new Date(anio, mes + 1, extra++);
      celdas.push({
        fechaISO: extraerFechaISO(fecha),
        numeroDia: fecha.getDate(),
        esMesActual: false,
      });
    }

    return celdas;
  }, [mesCalendario]);

  const vencimientosDiaSeleccionado = useMemo(
    () => vencimientosPorFecha.get(fechaSeleccionadaISO) ?? [],
    [vencimientosPorFecha, fechaSeleccionadaISO]
  );

  const movimientosDiaSeleccionado = useMemo(
    () => movimientosPorFecha.get(fechaSeleccionadaISO) ?? [],
    [movimientosPorFecha, fechaSeleccionadaISO]
  );

  const handleCopiarWhatsAppAgenda = async () => {
    if (vencimientosDiaSeleccionado.length === 0) return;
    const texto = construirTextoWhatsApp(vencimientosDiaSeleccionado);
    const ok = await copiarAlPortapapelesSeguro(texto);
    if (!ok) {
      setAvisoInline('No pudimos copiar automáticamente al portapapeles en este navegador.');
      return;
    }
    setCopiadoAgenda(true);
    if (timerAgendaRef.current) window.clearTimeout(timerAgendaRef.current);
    timerAgendaRef.current = window.setTimeout(() => {
      setCopiadoAgenda(false);
    }, 2500);
  };

  const cambiarMes = (delta: number) => {
    setMesCalendario((prev) => {
      const nuevaFecha = new Date(prev.anio, prev.mes + delta, 1);
      return { anio: nuevaFecha.getFullYear(), mes: nuevaFecha.getMonth() };
    });
  };

  const irAHoyCalendario = () => {
    const ahora = new Date();
    setMesCalendario({ anio: ahora.getFullYear(), mes: ahora.getMonth() });
    setFechaSeleccionadaISO(hoyISO);
  };

  const etiquetaFiltroUrgencia: Record<FiltroUrgencia, string> = {
    todos: 'Todos',
    vencidos: 'Vencidos',
    vence_hoy: 'Vence hoy',
    esta_semana: 'Esta semana',
  };

  const resumenFiltrosPDF = [
    `Urgencia: ${etiquetaFiltroUrgencia[filtroUrgencia]}`,
    `Servicio: ${filtroServicio || 'Todos'}`,
    filtroTexto.trim() ? `Búsqueda: "${filtroTexto.trim()}"` : null,
    itemsSeleccionadosLista.length > 0
      ? `Selección manual (${itemsSeleccionadosLista.length} ítems)`
      : 'Todos los ítems visibles',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      {/* VISTA INTERACTIVA DE PANTALLA (se oculta al imprimir PDF) */}
      <div className="space-y-5 print:hidden">
        {/* Encabezado amigable */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#EF4A23]/10 text-[#EF4A23]">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                Cuaderno de Compras y Agenda
              </h1>
            </div>
            <p className="text-sm sm:text-base text-zinc-600">
              Tu anotador diario con lo que falta comprar, las fechas límite y la agenda de cada día.
            </p>
          </div>

          <button
            type="button"
            onClick={cargarCuaderno}
            disabled={cargando}
            className="inline-flex items-center justify-center gap-2 self-start sm:self-auto rounded-lg border border-stone-300 bg-[#FFFDF8] px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualizar</span>
          </button>
        </div>

        {/* Selector de dos pestañas grandes y claras */}
        <div
          role="tablist"
          aria-label="Secciones del Cuaderno de Compras"
          className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5DEC9] bg-[#F5F0E4] p-1.5 sm:grid-cols-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={pestana === 'lista'}
            onClick={() => setPestana('lista')}
            className={`flex items-center justify-center gap-2.5 rounded-lg px-4 py-3 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap ${
              pestana === 'lista'
                ? 'bg-[#EF4A23] text-white shadow-sm'
                : 'text-stone-700 hover:bg-white/70 hover:text-stone-900'
            }`}
          >
            <ClipboardCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Lista para comprar</span>
            <span
              className={`rounded-md px-2 py-0.5 font-mono text-xs tabular-nums ${
                pestana === 'lista'
                  ? 'bg-white/20 text-white'
                  : 'bg-stone-200/80 text-stone-700'
              }`}
            >
              {itemsParaComprar.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={pestana === 'calendario'}
            onClick={() => setPestana('calendario')}
            className={`flex items-center justify-center gap-2.5 rounded-lg px-4 py-3 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap ${
              pestana === 'calendario'
                ? 'bg-[#EF4A23] text-white shadow-sm'
                : 'text-stone-700 hover:bg-white/70 hover:text-stone-900'
            }`}
          >
            <CalendarIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Calendario y agenda</span>
          </button>
        </div>

        {errorServidor && (
          <ErrorAlert
            message={errorServidor}
            onDismiss={() => setErrorServidor(null)}
          />
        )}

        {/* Barra de filtros sencillos */}
        <section
          aria-label="Filtros del cuaderno"
          className="rounded-xl border border-[#E6DFD0] bg-[#FCFBF7] p-4 shadow-sm space-y-3.5"
        >
          {pestana === 'lista' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
                Urgencia:
              </span>
              {(
                [
                  { id: 'todos', label: 'Todos', count: contadoresUrgencia.todos },
                  { id: 'vencidos', label: 'Vencidos', count: contadoresUrgencia.vencidos },
                  { id: 'vence_hoy', label: 'Vence hoy', count: contadoresUrgencia.venceHoy },
                  {
                    id: 'esta_semana',
                    label: 'Esta semana',
                    count: contadoresUrgencia.estaSemana,
                  },
                ] as const
              ).map((pill) => {
                const activo = filtroUrgencia === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFiltroUrgencia(pill.id)}
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap ${
                      activo
                        ? 'border-[#EF4A23] bg-[#EF4A23] text-white'
                        : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        activo ? 'text-white/90' : 'text-stone-500'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <label htmlFor="cuaderno-servicio" className="sr-only">
                Filtrar por servicio o centro de costo
              </label>
              <select
                id="cuaderno-servicio"
                value={filtroServicio}
                onChange={(e) => setFiltroServicio(e.target.value)}
                className="block w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm sm:text-base text-stone-800 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              >
                <option value="">Todos los servicios / centros de costo</option>
                {opcionesServicio.map((serv) => (
                  <option key={serv} value={serv}>
                    {serv}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative md:col-span-7">
              <label htmlFor="cuaderno-buscador" className="sr-only">
                Buscar por código, descripción o número de requerimiento
              </label>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                id="cuaderno-buscador"
                type="text"
                value={filtroTexto}
                onChange={(e) => setFiltroTexto(e.target.value)}
                placeholder="Buscar por código, descripción o N° de requerimiento..."
                className="block w-full rounded-lg border border-stone-300 bg-white pl-10 pr-9 py-2.5 text-sm sm:text-base text-stone-900 placeholder:text-stone-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
              />
              {filtroTexto && (
                <button
                  type="button"
                  onClick={() => setFiltroTexto('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* PESTAÑA 1: LISTA PARA COMPRAR (ESTILO HOJA DE CUADERNO) */}
        {pestana === 'lista' && (
          <section
            aria-label="Hoja de compras pendientes"
            className="overflow-hidden rounded-xl border border-[#DFD7C4] bg-[#FCFBF7] shadow-sm"
          >
            {/* Barra de acciones rápidas en el encabezado de la hoja */}
            <div className="border-b border-[#E5DEC9] bg-[#F7F3E8] px-4 py-3.5 sm:px-6 space-y-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 select-none">
                    <input
                      type="checkbox"
                      checked={todosVisiblesSeleccionados}
                      onChange={toggleSeleccionarTodos}
                      disabled={itemsVisibles.length === 0}
                      className="h-5 w-5 rounded border-stone-400 text-[#EF4A23] focus:ring-[#EF4A23] cursor-pointer"
                    />
                    <span className="text-sm font-semibold text-stone-800">
                      {todosVisiblesSeleccionados ? 'Deseleccionar todos' : 'Seleccionar todos'}
                    </span>
                  </label>

                  <span className="text-stone-300" aria-hidden="true">
                    |
                  </span>

                  {itemsSeleccionadosLista.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#EF4A23]/12 px-2.5 py-1 text-sm font-semibold text-[#C93B19]">
                        <span className="font-mono tabular-nums">
                          {itemsSeleccionadosLista.length}
                        </span>{' '}
                        {itemsSeleccionadosLista.length === 1
                          ? 'ítem seleccionado'
                          : 'ítems seleccionados'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSeleccionados(new Set())}
                        className="text-xs font-medium text-stone-600 underline hover:text-stone-900"
                      >
                        Limpiar
                      </button>
                    </div>
                  ) : (
                    <span className="text-sm text-stone-600">
                      Sin selección: las acciones toman los{' '}
                      <strong className="font-mono tabular-nums text-stone-800">
                        {itemsVisibles.length}
                      </strong>{' '}
                      {itemsVisibles.length === 1 ? 'ítem visible' : 'ítems visibles'}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCompraDesdeBarra}
                    disabled={itemsObjetivoAccion.length === 0}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#EF4A23] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                    <span>Registrar compra</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopiarWhatsAppLista}
                    disabled={itemsObjetivoAccion.length === 0}
                    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-50 whitespace-nowrap shrink-0 ${
                      copiadoLista
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                    }`}
                  >
                    {copiadoLista ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                        <span>¡Copiado para WhatsApp!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 text-stone-600" aria-hidden="true" />
                        <span>Copiar para WhatsApp</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportarPDF}
                    disabled={itemsObjetivoAccion.length === 0}
                    className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-50 whitespace-nowrap shrink-0 ${
                      pdfExportado
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                    }`}
                  >
                    {pdfExportado ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                        <span>¡PDF descargado!</span>
                      </>
                    ) : (
                      <>
                        <FileDown className="h-4 w-4 text-stone-600" aria-hidden="true" />
                        <span>Exportar PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {avisoInline && (
                <div
                  role="status"
                  className="flex items-start justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                    <span>{avisoInline}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAvisoInline(null)}
                    aria-label="Cerrar aviso"
                    className="rounded p-0.5 text-amber-800 hover:bg-amber-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* Cuerpo de la hoja rayada */}
            {cargando ? (
              <div className="py-16 text-center text-base text-stone-600">
                Cargando cuaderno...
              </div>
            ) : itemsVisibles.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-2">
                <p className="text-lg font-semibold text-stone-800">
                  No hay compras pendientes con estos filtros
                </p>
                <p className="text-sm text-stone-600">
                  Probá tocando &ldquo;Todos&rdquo; arriba o limpiando el buscador para ver más renglones.
                </p>
              </div>
            ) : (
              <div className="relative">
                {/* Línea vertical suave de margen de cuaderno en escritorio */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden md:block absolute inset-y-0 left-16 border-r border-[#EBD2CA]"
                />

                <ul className="divide-y divide-[#EAE3D2]">
                  {itemsVisibles.map((it) => {
                    const marcado = seleccionados.has(it.claveUnica);
                    const claseBadgePlazo =
                      it.estadoPlazo === 'vencido'
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : it.estadoPlazo === 'vence_hoy'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700';

                    return (
                      <li
                        key={it.claveUnica}
                        className={`relative flex flex-col gap-4 px-4 py-4 sm:px-6 md:flex-row md:items-center md:gap-5 transition-colors ${
                          marcado ? 'bg-[#FFF5EE]' : 'hover:bg-[#F9F6EE]'
                        }`}
                      >
                        {/* Checkbox grande a la izquierda (en el margen del cuaderno) */}
                        <div className="flex items-start gap-3.5 md:items-center flex-1 min-w-0">
                          <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-stone-200/50">
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => toggleSeleccion(it.claveUnica)}
                              aria-label={`Seleccionar ${it.descripcion} del Req #${it.nroRequerimiento}`}
                              className="h-5 w-5 rounded border-stone-400 text-[#EF4A23] focus:ring-[#EF4A23] cursor-pointer"
                            />
                          </label>

                          {/* Datos del renglón */}
                          <div className="min-w-0 flex-1 space-y-1.5 md:pl-2">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="rounded-md border border-[#E2D9C5] bg-white px-2 py-0.5 font-mono text-xs font-bold text-stone-800 tabular-nums">
                                Req #{it.nroRequerimiento}
                              </span>
                              <span className="font-semibold text-stone-700">
                                {it.servicio}
                              </span>
                              <span className="text-stone-300" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold ${claseBadgePlazo}`}
                              >
                                <span>{it.etiquetaPlazo}</span>
                                {it.fechaLimiteISO && (
                                  <span className="font-mono tabular-nums opacity-85">
                                    ({formatearFechaAR(it.fechaLimiteISO)})
                                  </span>
                                )}
                              </span>
                              {it.cantComprada > 0 && (
                                <span className="rounded-md border border-amber-200 bg-amber-50/70 px-2 py-0.5 text-xs font-medium text-amber-800">
                                  Compra parcial ({it.cantComprada} de {it.cantidadPedida})
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                              {it.codigo && (
                                <span className="font-mono text-xs font-medium text-stone-500">
                                  [{it.codigo}]
                                </span>
                              )}
                              <p className="text-base sm:text-[17px] font-semibold leading-snug text-stone-900">
                                {it.descripcion}
                              </p>
                            </div>

                            {(it.proveedorSugerido || it.observaciones) && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-600">
                                {it.proveedorSugerido && (
                                  <span>
                                    Proveedor:{' '}
                                    <strong className="font-medium text-stone-800">
                                      {it.proveedorSugerido}
                                    </strong>
                                  </span>
                                )}
                                {it.observaciones && (
                                  <span className="italic text-stone-500">
                                    Nota: {it.observaciones}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Cantidad pendiente destacada + Botón Comprar */}
                        <div className="flex items-center justify-between gap-4 border-t border-stone-200/70 pt-3 md:border-t-0 md:pt-0 md:justify-end shrink-0">
                          <div className="rounded-lg border border-[#E5DEC9] bg-white px-3.5 py-2 text-left md:text-right min-w-[125px]">
                            <span className="block text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                              Por comprar
                            </span>
                            <span className="font-mono text-lg font-bold text-[#EF4A23] tabular-nums">
                              {it.cantPendiente}
                              {it.unidad ? (
                                <span className="ml-1 text-sm font-semibold text-stone-700">
                                  {it.unidad}
                                </span>
                              ) : null}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => abrirCompraParaItem(it)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF4A23] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap shrink-0"
                          >
                            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                            <span>Comprar</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* PESTAÑA 2: CALENDARIO Y AGENDA */}
        {pestana === 'calendario' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Calendario mensual navegable */}
            <section
              aria-label="Calendario mensual de compras y entregas"
              className="lg:col-span-7 rounded-xl border border-[#DFD7C4] bg-[#FCFBF7] p-4 sm:p-5 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-stone-900">
                  {MESES_LARGO[mesCalendario.mes]} {mesCalendario.anio}
                </h2>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => cambiarMes(-1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Mes anterior</span>
                  </button>

                  <button
                    type="button"
                    onClick={irAHoyCalendario}
                    className="rounded-lg border border-[#EF4A23]/40 bg-[#FFF5EE] px-3 py-1.5 text-sm font-semibold text-[#D93D18] hover:bg-[#FFE9DA] whitespace-nowrap"
                  >
                    Hoy
                  </button>

                  <button
                    type="button"
                    onClick={() => cambiarMes(1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                  >
                    <span>Mes siguiente</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Referencias suaves */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF4A23]" aria-hidden="true" />
                  Vencimientos de compra
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                  Compras o entregas registradas
                </span>
              </div>

              {/* Grilla de días */}
              <div className="grid grid-cols-7 gap-1.5">
                {DIAS_SEMANA_CORTOS.map((dia) => (
                  <div
                    key={dia}
                    className="py-1.5 text-center text-xs font-semibold uppercase tracking-wide text-stone-500"
                  >
                    {dia}
                  </div>
                ))}

                {celdasCalendario.map((celda) => {
                  const vencs = vencimientosPorFecha.get(celda.fechaISO) ?? [];
                  const movs = movimientosPorFecha.get(celda.fechaISO) ?? [];
                  const esHoy = celda.fechaISO === hoyISO;
                  const estaSeleccionado = celda.fechaISO === fechaSeleccionadaISO;

                  return (
                    <button
                      key={celda.fechaISO}
                      type="button"
                      onClick={() => setFechaSeleccionadaISO(celda.fechaISO)}
                      className={`flex min-h-[70px] sm:min-h-[80px] flex-col items-start justify-between rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] ${
                        estaSeleccionado
                          ? 'border-[#EF4A23] bg-[#FFF5EE] ring-1 ring-[#EF4A23]'
                          : celda.esMesActual
                            ? 'border-[#E6DFD0] bg-white hover:bg-stone-50'
                            : 'border-transparent bg-stone-100/50 text-stone-400 hover:bg-stone-100'
                      }`}
                    >
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-bold tabular-nums ${
                          esHoy
                            ? 'bg-[#EF4A23] text-white'
                            : celda.esMesActual
                              ? 'text-stone-800'
                              : 'text-stone-400'
                        }`}
                      >
                        {celda.numeroDia}
                      </span>

                      <div className="w-full space-y-1">
                        {vencs.length > 0 && (
                          <div className="flex items-center gap-1 rounded bg-[#EF4A23]/12 px-1.5 py-0.5 text-[11px] font-semibold text-[#C93B19]">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#EF4A23]"
                              aria-hidden="true"
                            />
                            <span className="truncate font-mono tabular-nums">
                              {vencs.length} {vencs.length === 1 ? 'vence' : 'vencen'}
                            </span>
                          </div>
                        )}
                        {movs.length > 0 && (
                          <div className="flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600"
                              aria-hidden="true"
                            />
                            <span className="truncate font-mono tabular-nums">
                              {movs.length} {movs.length === 1 ? 'reg.' : 'regs.'}
                            </span>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Agenda del día seleccionado */}
            <section
              aria-label="Agenda del día"
              className="lg:col-span-5 rounded-xl border border-[#DFD7C4] bg-[#FCFBF7] shadow-sm flex flex-col overflow-hidden"
            >
              <div className="border-b border-[#E5DEC9] bg-[#F7F3E8] px-4 py-4 sm:px-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#C93B19]">
                      {fechaSeleccionadaISO === hoyISO ? 'Agenda de hoy' : 'Agenda del día'}
                    </span>
                    <h2 className="text-lg font-bold text-stone-900">
                      {formatearFechaLargaAR(fechaSeleccionadaISO)}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopiarWhatsAppAgenda}
                    disabled={vencimientosDiaSeleccionado.length === 0}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-45 whitespace-nowrap shrink-0 ${
                      copiadoAgenda
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                    }`}
                  >
                    {copiadoAgenda ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                        <span>¡Copiado para WhatsApp!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 text-stone-600" aria-hidden="true" />
                        <span>Copiar para WhatsApp</span>
                      </>
                    )}
                  </button>
                </div>

                {fechaSeleccionadaISO === hoyISO && contadoresUrgencia.vencidos > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/80 px-3 py-2 text-xs sm:text-sm text-red-800">
                    <span>
                      Tenés{' '}
                      <strong className="font-mono tabular-nums">
                        {contadoresUrgencia.vencidos}
                      </strong>{' '}
                      {contadoresUrgencia.vencidos === 1
                        ? 'ítem vencido de días anteriores'
                        : 'ítems vencidos de días anteriores'}
                      .
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFiltroUrgencia('vencidos');
                        setPestana('lista');
                      }}
                      className="font-semibold underline hover:text-red-950 whitespace-nowrap"
                    >
                      Ver vencidos
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 divide-y divide-[#EAE3D2] overflow-y-auto p-4 sm:p-5 space-y-5">
                {/* Bloque 1: Vencimientos de compra para esta fecha */}
                <div className="space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-stone-800">
                    <ShoppingCart className="h-4 w-4 text-[#EF4A23]" aria-hidden="true" />
                    <span>Vencimientos de compra ({vencimientosDiaSeleccionado.length})</span>
                  </h3>

                  {vencimientosDiaSeleccionado.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-stone-300 bg-white/70 px-3.5 py-3 text-sm text-stone-500">
                      No hay compras con fecha límite para este día.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {vencimientosDiaSeleccionado.map((it) => (
                        <li
                          key={`ag-${it.claveUnica}`}
                          className="rounded-lg border border-[#E6DFD0] bg-white p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-bold text-stone-800 tabular-nums">
                              Req #{it.nroRequerimiento}
                            </span>
                            <span className="font-medium text-stone-600 truncate">
                              {it.servicio}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-stone-900">
                            {it.descripcion}
                          </p>
                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="font-mono text-sm font-bold text-[#EF4A23] tabular-nums">
                              {it.cantPendiente}
                              {it.unidad ? ` ${it.unidad}` : ''} por comprar
                            </span>
                            <button
                              type="button"
                              onClick={() => abrirCompraParaItem(it)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#EF4A23] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#D93D18] whitespace-nowrap"
                            >
                              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Comprar</span>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Bloque 2: Compras o entregas registradas en esa fecha */}
                <div className="pt-4 space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-stone-800">
                    <PackageCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    <span>
                      Compras y entregas registradas ({movimientosDiaSeleccionado.length})
                    </span>
                  </h3>

                  {movimientosDiaSeleccionado.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-stone-300 bg-white/70 px-3.5 py-3 text-sm text-stone-500">
                      No se registraron compras ni entregas en esta fecha.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {movimientosDiaSeleccionado.map((mov) => (
                        <li
                          key={mov.clave}
                          className="rounded-lg border border-stone-200 bg-white p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className={`inline-flex items-center rounded border px-2 py-0.5 font-semibold ${
                                mov.tipo === 'compra'
                                  ? 'border-sky-200 bg-sky-50 text-sky-800'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {mov.tipo === 'compra' ? 'Compra' : 'Entrega'}
                            </span>
                            <span className="font-mono font-semibold text-stone-700 tabular-nums">
                              Req #{mov.nroRequerimiento}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-stone-900">
                            {mov.descripcion}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
                            <span>{mov.servicio}</span>
                            <span className="font-mono font-semibold text-stone-800 tabular-nums">
                              Cant: {mov.cantidadTexto}
                            </span>
                          </div>
                          {mov.detalleExtra && (
                            <p className="text-xs text-stone-500">{mov.detalleExtra}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Modal existente reutilizado para registrar compras sin duplicar lógica */}
        <RegistrarCompraModal
          abierto={modalCompra !== null}
          titulo={modalCompra?.titulo ?? 'Registrar compra'}
          nroRequerimiento={modalCompra?.nroRequerimiento ?? null}
          detalleIds={modalCompra?.detalleIds ?? []}
          itemsSeleccionados={modalCompra?.itemsSeleccionados ?? []}
          fechaPedido={modalCompra?.fechaPedido}
          onCerrar={() => setModalCompra(null)}
          onGuardado={cargarCuaderno}
        />
      </div>

      {/* PLANILLA LIMPIA A4 SOLO PARA IMPRESIÓN / EXPORTAR PDF */}
      <section className="hidden print-only bg-white text-zinc-900">
        <header className="border-b-2 border-zinc-800 pb-3 mb-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Bailac Argentina · Cuaderno de Compras
            </p>
            <h1 className="text-2xl font-bold text-zinc-900">Lista de Compras</h1>
          </div>
          <div className="text-right text-xs text-zinc-600">
            <p>Emitido: {formatearFechaHoraAR(new Date())}</p>
            <p className="font-semibold text-zinc-800">
              Total de renglones: {itemsObjetivoAccion.length}
            </p>
          </div>
        </header>

        <p className="mb-4 text-xs text-zinc-600">
          <strong>Filtros aplicados:</strong> {resumenFiltrosPDF}
        </p>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-400 bg-zinc-100 text-zinc-800">
              <th className="px-2.5 py-2 font-semibold">Req #</th>
              <th className="px-2.5 py-2 font-semibold">Servicio</th>
              <th className="px-2.5 py-2 font-semibold">Ítem</th>
              <th className="px-2.5 py-2 font-semibold text-right">Cantidad pendiente</th>
              <th className="px-2.5 py-2 font-semibold">Fecha límite</th>
              <th className="px-2.5 py-2 font-semibold">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {itemsObjetivoAccion.map((it) => (
              <tr key={`pdf-${it.claveUnica}`}>
                <td className="px-2.5 py-2 font-mono font-semibold tabular-nums whitespace-nowrap">
                  #{it.nroRequerimiento}
                </td>
                <td className="px-2.5 py-2">{it.servicio}</td>
                <td className="px-2.5 py-2">
                  {it.codigo ? `[${it.codigo}] ` : ''}
                  {it.descripcion}
                </td>
                <td className="px-2.5 py-2 font-mono font-semibold text-right tabular-nums whitespace-nowrap">
                  {it.cantPendiente}
                  {it.unidad ? ` ${it.unidad}` : ''}
                </td>
                <td className="px-2.5 py-2 font-mono tabular-nums whitespace-nowrap">
                  {it.fechaLimiteISO ? formatearFechaAR(it.fechaLimiteISO) : '—'}
                </td>
                <td className="px-2.5 py-2 whitespace-nowrap">{it.etiquetaPlazo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
