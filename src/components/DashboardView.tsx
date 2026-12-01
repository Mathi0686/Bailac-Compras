import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, RefreshCw, RotateCcw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { supabase } from '../config/supabase';
import type { RequerimientoResumen } from '../types/requerimientos';
import { esPrioridadUrgente, normalizarTexto } from '../utils/estados';
import { formatearPesosAR } from '../utils/formatters';
import { ErrorAlert } from './ErrorAlert';

type MetricaGrafico = 'cantidad' | 'monto';

const MESES_CORTOS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const MESES_COMPLETOS = [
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

const COLORES_ANIOS_ANTERIORES = [
  '#52525B',
  '#A1A1AA',
  '#27272A',
  '#78716C',
  '#94A3B8',
];

function extraerRubrosPedido(pedido: RequerimientoResumen): string[] {
  const raw = pedido.rubros;
  if (Array.isArray(raw)) {
    return raw.map((r) => String(r ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    return raw
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
  }
  return [];
}

function obtenerAnioPedido(pedido: RequerimientoResumen): number | null {
  if (pedido.anio !== undefined && pedido.anio !== null && !Number.isNaN(Number(pedido.anio))) {
    return Number(pedido.anio);
  }
  if (pedido.fecha_pedido) {
    const m = String(pedido.fecha_pedido).match(/^(\d{4})-/);
    if (m) return Number(m[1]);
  }
  return null;
}

function obtenerMesPedido(pedido: RequerimientoResumen): number | null {
  if (pedido.mes !== undefined && pedido.mes !== null && !Number.isNaN(Number(pedido.mes))) {
    const num = Number(pedido.mes);
    if (num >= 1 && num <= 12) return num;
  }
  if (pedido.fecha_pedido) {
    const m = String(pedido.fecha_pedido).match(/^\d{4}-(\d{2})-/);
    if (m) {
      const num = Number(m[1]);
      if (num >= 1 && num <= 12) return num;
    }
  }
  return null;
}

function formatearDecimalAR(valor: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(valor);
}

function formatearPorcentajeAR(valor: number): string {
  return `${new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(valor)}%`;
}

function formatearEjeMonto(valor: number): string {
  if (valor >= 1_000_000) {
    return `$ ${(valor / 1_000_000).toLocaleString('es-AR', {
      maximumFractionDigits: 1,
    })}M`;
  }
  if (valor >= 1_000) {
    return `$ ${(valor / 1_000).toLocaleString('es-AR', {
      maximumFractionDigits: 0,
    })}k`;
  }
  return `$ ${valor}`;
}

export function DashboardView() {
  const anioActual = new Date().getFullYear();

  const [requerimientos, setRequerimientos] = useState<RequerimientoResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);

  // Filtros
  const [anioSeleccionado, setAnioSeleccionado] = useState<number>(anioActual);
  const [filtroServicio, setFiltroServicio] = useState('');
  const [filtroRubro, setFiltroRubro] = useState('');
  const [filtroPrioridad, setFiltroPrioridad] = useState('');
  const [incluirPosteriori, setIncluirPosteriori] = useState(false);

  // Interruptor compartido de gráficos
  const [metrica, setMetrica] = useState<MetricaGrafico>('cantidad');

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const { data, error } = await supabase
        .from('v_requerimientos')
        .select('*');

      if (error) {
        setErrorServidor(error.message);
        return;
      }

      setRequerimientos((data ?? []) as RequerimientoResumen[]);
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudieron obtener los datos del dashboard.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Opciones dinámicas de filtros
  const opciones = useMemo(() => {
    const anios = new Set<number>([anioActual]);
    const servicios = new Set<string>();
    const rubros = new Set<string>();
    const prioridades = new Set<string>();

    requerimientos.forEach((r) => {
      const a = obtenerAnioPedido(r);
      if (a !== null) anios.add(a);

      const serv = String(r.servicio ?? r.servicio_nombre ?? '').trim();
      if (serv) servicios.add(serv);

      extraerRubrosPedido(r).forEach((rub) => rubros.add(rub));

      if (r.prioridad) prioridades.add(r.prioridad);
    });

    return {
      anios: Array.from(anios).sort((a, b) => b - a),
      servicios: Array.from(servicios).sort((a, b) => a.localeCompare(b, 'es-AR')),
      rubros: Array.from(rubros).sort((a, b) => a.localeCompare(b, 'es-AR')),
      prioridades: Array.from(prioridades).sort((a, b) => a.localeCompare(b, 'es-AR')),
    };
  }, [requerimientos, anioActual]);

  // Filtrado por Servicio, Rubro y Prioridad (se aplica a todas las líneas del gráfico interanual)
  const pedidosSinFiltroAnio = useMemo(() => {
    return requerimientos.filter((r) => {
      if (filtroServicio) {
        const serv = String(r.servicio ?? r.servicio_nombre ?? '').trim();
        if (serv !== filtroServicio) return false;
      }
      if (filtroRubro) {
        const listaRubros = extraerRubrosPedido(r);
        if (!listaRubros.includes(filtroRubro)) return false;
      }
      if (filtroPrioridad && r.prioridad !== filtroPrioridad) return false;

      return true;
    });
  }, [requerimientos, filtroServicio, filtroRubro, filtroPrioridad]);

  // Filtrado completo incluyendo Año (para KPIs y gráfico de barras por servicio)
  const pedidosFiltrados = useMemo(() => {
    return pedidosSinFiltroAnio.filter(
      (r) => obtenerAnioPedido(r) === anioSeleccionado
    );
  }, [pedidosSinFiltroAnio, anioSeleccionado]);

  // Cálculo de los 7 indicadores
  const indicadores = useMemo(() => {
    const total = pedidosFiltrados.length;

    let urgentes = 0;
    let rechazadosOCancelados = 0;
    let montoEjecutado = 0;
    let fueraDePlazo = 0;

    let sumaLeadTime = 0;
    let countLeadTime = 0;

    let sumaAutorizacion = 0;
    let countAutorizacion = 0;

    pedidosFiltrados.forEach((r) => {
      const estNorm = normalizarTexto(r.estado);

      if (esPrioridadUrgente(r.prioridad)) {
        urgentes += 1;
      }

      if (estNorm === 'rechazado' || estNorm === 'cancelado') {
        rechazadosOCancelados += 1;
      }

      if (
        r.monto_final !== null &&
        r.monto_final !== undefined &&
        !Number.isNaN(Number(r.monto_final))
      ) {
        montoEjecutado += Number(r.monto_final);
      }

      if (normalizarTexto(r.semaforo) === 'rojo') {
        fueraDePlazo += 1;
      }

      // Tiempos promedio (respetando casilla de compras a posteriori)
      const excluirPorPosteriori = !incluirPosteriori && r.compra_posterior === true;
      if (!excluirPorPosteriori) {
        if (
          estNorm === 'entregado' &&
          r.lead_time_dias !== null &&
          r.lead_time_dias !== undefined &&
          !Number.isNaN(Number(r.lead_time_dias))
        ) {
          sumaLeadTime += Number(r.lead_time_dias);
          countLeadTime += 1;
        }

        if (
          r.dias_autorizacion !== null &&
          r.dias_autorizacion !== undefined &&
          !Number.isNaN(Number(r.dias_autorizacion))
        ) {
          sumaAutorizacion += Number(r.dias_autorizacion);
          countAutorizacion += 1;
        }
      }
    });

    return {
      total,
      leadTimePromedio: countLeadTime > 0 ? sumaLeadTime / countLeadTime : null,
      countLeadTime,
      autorizacionPromedio:
        countAutorizacion > 0 ? sumaAutorizacion / countAutorizacion : null,
      countAutorizacion,
      pctUrgentes: total > 0 ? (urgentes / total) * 100 : 0,
      pctRechazadosCancelados:
        total > 0 ? (rechazadosOCancelados / total) * 100 : 0,
      montoEjecutado,
      fueraDePlazo,
    };
  }, [pedidosFiltrados, incluirPosteriori]);

  // Datos para el gráfico de líneas interanual (Enero a Diciembre)
  const { datosInteranuales, aniosEnGrafico } = useMemo(() => {
    const aniosDetectados = new Set<number>();
    const acumulado = new Map<string, { cantidad: number; monto: number }>();

    pedidosSinFiltroAnio.forEach((r) => {
      const a = obtenerAnioPedido(r);
      const m = obtenerMesPedido(r);
      if (a === null || m === null) return;
      if (a > anioSeleccionado) return;

      aniosDetectados.add(a);
      const key = `${a}-${m}`;
      const actual = acumulado.get(key) ?? { cantidad: 0, monto: 0 };
      actual.cantidad += 1;
      if (
        r.monto_final !== null &&
        r.monto_final !== undefined &&
        !Number.isNaN(Number(r.monto_final))
      ) {
        actual.monto += Number(r.monto_final);
      }
      acumulado.set(key, actual);
    });

    const listaAnios = Array.from(aniosDetectados).sort((a, b) => b - a);
    if (listaAnios.length === 0) {
      return { datosInteranuales: [], aniosEnGrafico: [] as number[] };
    }

    const filas = MESES_CORTOS.map((nombreMes, idx) => {
      const mesNum = idx + 1;
      const punto: Record<string, string | number> = {
        mes: nombreMes,
        mesCompleto: MESES_COMPLETOS[idx],
      };

      listaAnios.forEach((anio) => {
        const reg = acumulado.get(`${anio}-${mesNum}`);
        punto[String(anio)] =
          metrica === 'cantidad' ? (reg?.cantidad ?? 0) : (reg?.monto ?? 0);
      });

      return punto;
    });

    return { datosInteranuales: filas, aniosEnGrafico: listaAnios };
  }, [pedidosSinFiltroAnio, anioSeleccionado, metrica]);

  // Datos para el gráfico de barras horizontales por servicio
  const datosPorServicio = useMemo(() => {
    const mapa = new Map<string, { servicio: string; cantidad: number; monto: number }>();

    pedidosFiltrados.forEach((r) => {
      const serv = String(r.servicio ?? r.servicio_nombre ?? 'Sin servicio').trim() || 'Sin servicio';
      const actual = mapa.get(serv) ?? { servicio: serv, cantidad: 0, monto: 0 };
      actual.cantidad += 1;
      if (
        r.monto_final !== null &&
        r.monto_final !== undefined &&
        !Number.isNaN(Number(r.monto_final))
      ) {
        actual.monto += Number(r.monto_final);
      }
      mapa.set(serv, actual);
    });

    return Array.from(mapa.values())
      .map((item) => ({
        servicio: item.servicio,
        valor: metrica === 'cantidad' ? item.cantidad : item.monto,
        cantidad: item.cantidad,
        monto: item.monto,
      }))
      .sort((a, b) => b.valor - a.valor);
  }, [pedidosFiltrados, metrica]);

  const hayFiltrosModificados =
    anioSeleccionado !== anioActual ||
    filtroServicio !== '' ||
    filtroRubro !== '' ||
    filtroPrioridad !== '' ||
    incluirPosteriori;

  const restablecerFiltros = () => {
    setAnioSeleccionado(anioActual);
    setFiltroServicio('');
    setFiltroRubro('');
    setFiltroPrioridad('');
    setIncluirPosteriori(false);
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Visión ejecutiva del año {anioSeleccionado}, tiempos de gestión y volumen por servicio.
          </p>
        </div>

        <button
          type="button"
          onClick={cargarDatos}
          disabled={cargando}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-60 self-start sm:self-auto whitespace-nowrap"
        >
          <RefreshCw
            className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Actualizar</span>
        </button>
      </div>

      {errorServidor && (
        <ErrorAlert
          message={errorServidor}
          onDismiss={() => setErrorServidor(null)}
        />
      )}

      {/* Filtros */}
      <section
        aria-label="Filtros del dashboard"
        className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="dash-anio"
              className="block text-xs font-medium text-zinc-600 mb-1"
            >
              Año
            </label>
            <select
              id="dash-anio"
              value={anioSeleccionado}
              onChange={(e) => setAnioSeleccionado(Number(e.target.value))}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              {opciones.anios.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-servicio"
              className="block text-xs font-medium text-zinc-600 mb-1"
            >
              Servicio
            </label>
            <select
              id="dash-servicio"
              value={filtroServicio}
              onChange={(e) => setFiltroServicio(e.target.value)}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              <option value="">Todos los servicios</option>
              {opciones.servicios.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-rubro"
              className="block text-xs font-medium text-zinc-600 mb-1"
            >
              Rubro
            </label>
            <select
              id="dash-rubro"
              value={filtroRubro}
              onChange={(e) => setFiltroRubro(e.target.value)}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              <option value="">Todos los rubros</option>
              {opciones.rubros.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="dash-prioridad"
              className="block text-xs font-medium text-zinc-600 mb-1"
            >
              Prioridad
            </label>
            <select
              id="dash-prioridad"
              value={filtroPrioridad}
              onChange={(e) => setFiltroPrioridad(e.target.value)}
              className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            >
              <option value="">Todas las prioridades</option>
              {opciones.prioridades.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
          <label className="flex items-center gap-2 text-xs sm:text-sm text-zinc-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirPosteriori}
              onChange={(e) => setIncluirPosteriori(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-[#EF4A23] focus:ring-[#EF4A23]"
            />
            <span>Incluir compras a posteriori en los tiempos promedio</span>
          </label>

          {hayFiltrosModificados && (
            <button
              type="button"
              onClick={restablecerFiltros}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:underline whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restablecer filtros</span>
            </button>
          )}
        </div>
      </section>

      {/* 7 Indicadores */}
      <section
        aria-label="Indicadores clave"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Pedidos totales</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-900">
            {cargando ? '—' : indicadores.total}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Año {anioSeleccionado}</p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Lead time promedio</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-900">
            {cargando
              ? '—'
              : indicadores.leadTimePromedio !== null
                ? `${formatearDecimalAR(indicadores.leadTimePromedio)} d`
                : '—'}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Solo entregados ({indicadores.countLeadTime})
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">
            Tiempo promedio de autorización
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-900">
            {cargando
              ? '—'
              : indicadores.autorizacionPromedio !== null
                ? `${formatearDecimalAR(indicadores.autorizacionPromedio)} d`
                : '—'}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Con autorización ({indicadores.countAutorizacion})
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Pedidos urgentes</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-900">
            {cargando ? '—' : formatearPorcentajeAR(indicadores.pctUrgentes)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Sobre el total filtrado</p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">
            Rechazados y cancelados
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-900">
            {cargando
              ? '—'
              : formatearPorcentajeAR(indicadores.pctRechazadosCancelados)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Sobre el total filtrado</p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-xs font-medium text-zinc-500">Monto ejecutado</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-900 truncate">
            {cargando ? '—' : formatearPesosAR(indicadores.montoEjecutado)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">Suma de montos finales</p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4 sm:col-span-2 lg:col-span-2">
          <p className="text-xs font-medium text-zinc-500">
            Pedidos abiertos fuera de plazo
          </p>
          <p
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              !cargando && indicadores.fueraDePlazo > 0
                ? 'text-[#DC2626]'
                : 'text-zinc-900'
            }`}
          >
            {cargando ? '—' : indicadores.fueraDePlazo}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Semáforo en rojo dentro de la selección actual
          </p>
        </div>
      </section>

      {/* Interruptor de métrica compartido para los gráficos */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-semibold text-zinc-900">
          Evolución y distribución
        </h2>

        <div
          role="group"
          aria-label="Métrica de los gráficos"
          className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setMetrica('cantidad')}
            aria-pressed={metrica === 'cantidad'}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              metrica === 'cantidad'
                ? 'bg-[#EF4A23] text-white shadow-xs'
                : 'text-zinc-700 hover:text-zinc-900'
            }`}
          >
            Cantidad de pedidos
          </button>
          <button
            type="button"
            onClick={() => setMetrica('monto')}
            aria-pressed={metrica === 'monto'}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              metrica === 'monto'
                ? 'bg-[#EF4A23] text-white shadow-xs'
                : 'text-zinc-700 hover:text-zinc-900'
            }`}
          >
            Monto ejecutado
          </button>
        </div>
      </div>

      {/* Gráfico principal: Líneas interanual */}
      <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-zinc-900">
              Comparativa interanual ({metrica === 'cantidad' ? 'Cantidad de pedidos' : 'Monto ejecutado'})
            </h3>
            <p className="text-xs text-zinc-500">
              Línea sólida en naranja para {anioSeleccionado}; líneas punteadas para años anteriores con datos.
            </p>
          </div>
        </div>

        {cargando ? (
          <div className="h-80 rounded-md bg-zinc-50 animate-pulse" />
        ) : datosInteranuales.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-md border border-dashed border-zinc-200 px-6 text-center">
            <BarChart3 className="h-8 w-8 text-zinc-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-zinc-800">
              Todavía no hay datos para graficar con esta selección
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              El gráfico se completa a medida que se usa el sistema.
            </p>
          </div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={datosInteranuales}
                margin={{ top: 10, right: 16, left: 8, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fill: '#52525B', fontSize: 12 }}
                  axisLine={{ stroke: '#E4E4E7' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  width={metrica === 'monto' ? 76 : 44}
                  tick={{ fill: '#52525B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) =>
                    metrica === 'monto' ? formatearEjeMonto(val) : String(val)
                  }
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0]?.payload as Record<string, unknown> | undefined;
                    const tituloMes = String(row?.mesCompleto ?? '');
                    return (
                      <div className="rounded-md border border-zinc-200 bg-white px-3.5 py-2.5 shadow-md text-xs">
                        <p className="font-semibold text-zinc-900 mb-1.5">
                          {tituloMes}
                        </p>
                        <ul className="space-y-1">
                          {payload.map((entry) => {
                            const valNum = Number(entry.value ?? 0);
                            return (
                              <li
                                key={String(entry.dataKey)}
                                className="flex items-center justify-between gap-4"
                              >
                                <span className="flex items-center gap-1.5 text-zinc-700">
                                  <span
                                    className="h-2 w-2 rounded-full shrink-0"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  <span className="font-mono tabular-nums">
                                    {entry.name}
                                  </span>
                                </span>
                                <span className="font-mono tabular-nums font-semibold text-zinc-900">
                                  {metrica === 'monto'
                                    ? formatearPesosAR(valNum)
                                    : `${valNum} ${valNum === 1 ? 'pedido' : 'pedidos'}`}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                />

                {aniosEnGrafico.map((anio) => {
                  const esAnioElegido = anio === anioSeleccionado;
                  const idxAnterior = aniosEnGrafico
                    .filter((a) => a < anioSeleccionado)
                    .indexOf(anio);
                  const color = esAnioElegido
                    ? '#EF4A23'
                    : COLORES_ANIOS_ANTERIORES[
                        idxAnterior >= 0
                          ? idxAnterior % COLORES_ANIOS_ANTERIORES.length
                          : 0
                      ];

                  return (
                    <Line
                      key={anio}
                      type="monotone"
                      dataKey={String(anio)}
                      name={String(anio)}
                      stroke={color}
                      strokeWidth={esAnioElegido ? 3 : 1.75}
                      strokeDasharray={esAnioElegido ? undefined : '5 4'}
                      dot={
                        esAnioElegido
                          ? { r: 3.5, fill: '#EF4A23', strokeWidth: 0 }
                          : { r: 2.5, fill: color, strokeWidth: 0 }
                      }
                      activeDot={{ r: esAnioElegido ? 5.5 : 4 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Segundo gráfico: Barras horizontales por servicio */}
      <section className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-zinc-900">
            Volumen por servicio — {anioSeleccionado} (
            {metrica === 'cantidad' ? 'Cantidad de pedidos' : 'Monto ejecutado'})
          </h3>
          <p className="text-xs text-zinc-500">
            Distribución según los filtros aplicados para el año seleccionado.
          </p>
        </div>

        {cargando ? (
          <div className="h-64 rounded-md bg-zinc-50 animate-pulse" />
        ) : datosPorServicio.length === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-md border border-dashed border-zinc-200 px-6 text-center">
            <BarChart3 className="h-8 w-8 text-zinc-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-zinc-800">
              No hay pedidos registrados en {anioSeleccionado} con estos filtros
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              El gráfico se completa a medida que se usa el sistema.
            </p>
          </div>
        ) : (
          <div
            className="w-full"
            style={{ height: Math.max(240, datosPorServicio.length * 44 + 40) }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={datosPorServicio}
                layout="vertical"
                margin={{ top: 6, right: 24, left: 8, bottom: 6 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#52525B', fontSize: 12 }}
                  axisLine={{ stroke: '#E4E4E7' }}
                  tickLine={false}
                  tickFormatter={(val: number) =>
                    metrica === 'monto' ? formatearEjeMonto(val) : String(val)
                  }
                />
                <YAxis
                  type="category"
                  dataKey="servicio"
                  width={170}
                  tick={{ fill: '#18181B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F4F4F5' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0]?.payload as {
                      servicio: string;
                      cantidad: number;
                      monto: number;
                    };
                    return (
                      <div className="rounded-md border border-zinc-200 bg-white px-3.5 py-2.5 shadow-md text-xs space-y-1">
                        <p className="font-semibold text-zinc-900">{item.servicio}</p>
                        <p className="text-zinc-600">
                          Pedidos:{' '}
                          <strong className="font-mono tabular-nums text-zinc-900">
                            {item.cantidad}
                          </strong>
                        </p>
                        <p className="text-zinc-600">
                          Monto ejecutado:{' '}
                          <strong className="font-mono tabular-nums text-zinc-900">
                            {formatearPesosAR(item.monto)}
                          </strong>
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="valor"
                  fill="#EF4A23"
                  radius={[0, 4, 4, 0]}
                  barSize={22}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
