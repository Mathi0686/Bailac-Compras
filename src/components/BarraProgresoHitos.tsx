import { Minus, X } from 'lucide-react';
import type {
  RequerimientoItemDetalle,
  RequerimientoResumen,
} from '../types/requerimientos';
import {
  esEstadoCerradoNegativo,
  normalizarTexto,
  obtenerResumenProgresoItems,
} from '../utils/estados';

interface BarraProgresoHitosProps {
  pedido: RequerimientoResumen;
  items?: RequerimientoItemDetalle[];
}

export function BarraProgresoHitos({ pedido, items }: BarraProgresoHitosProps) {
  const estadoNorm = normalizarTexto(pedido.estado);

  if (esEstadoCerradoNegativo(pedido.estado)) {
    const label =
      estadoNorm === 'rechazado' ? 'Pedido rechazado' : 'Pedido cancelado';
    return (
      <div
        className="inline-flex items-center gap-1.5"
        title={label}
        aria-label={label}
      >
        <div className="flex items-center gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-2 w-4 rounded-xs bg-[#DC2626]"
            />
          ))}
        </div>
        <X className="h-3.5 w-3.5 text-[#DC2626] shrink-0" aria-hidden="true" />
      </div>
    );
  }

  // Hito 1: Pedido (siempre completo)
  const pedidoCompleto = true;

  // Hito 2: Autorizado
  const tieneFechaAut = Boolean(
    pedido.fecha_autorizacion && String(pedido.fecha_autorizacion).trim() !== ''
  );
  const esCompraDelegada = pedido.compra_delegada === true;
  const autorizadoCompleto = tieneFechaAut || esCompraDelegada;

  const yaPasoAutorizacionSinRequerir =
    !autorizadoCompleto &&
    (pedido.requiere_autorizacion === false ||
      Boolean(pedido.fecha_compra && String(pedido.fecha_compra).trim() !== '') ||
      estadoNorm === 'aprobado para compra' ||
      estadoNorm === 'compra parcial' ||
      estadoNorm === 'comprado' ||
      estadoNorm === 'entrega parcial' ||
      estadoNorm === 'entregado');

  const resumen = obtenerResumenProgresoItems(items);
  const compradoParcialPorItems =
    resumen.totalActivos > 0 &&
    (resumen.compraParcial > 0 ||
      (resumen.compradosCompletos > 0 &&
        resumen.compradosCompletos < resumen.totalActivos));

  // Hito 3: Comprado
  const tieneFechaCompra = Boolean(
    pedido.fecha_compra && String(pedido.fecha_compra).trim() !== ''
  );
  const compradoParcial =
    estadoNorm === 'compra parcial' ||
    (estadoNorm !== 'comprado' &&
      estadoNorm !== 'entrega parcial' &&
      estadoNorm !== 'entregado' &&
      compradoParcialPorItems);
  const compradoCompleto =
    !compradoParcial &&
    (tieneFechaCompra ||
      estadoNorm === 'comprado' ||
      estadoNorm === 'entrega parcial' ||
      estadoNorm === 'entregado');

  // Hito 4: Entregado
  const entregadoCompleto =
    estadoNorm === 'entregado' ||
    (resumen.totalActivos > 0 &&
      resumen.entregadosCompletos === resumen.totalActivos &&
      resumen.porcentajeCompra === 100);
  const entregadoParcial =
    !entregadoCompleto &&
    (estadoNorm === 'entrega parcial' ||
      (resumen.totalActivos > 0 &&
        (resumen.entregaParcial > 0 ||
          resumen.entregadosCompletos > 0 ||
          resumen.porcentajeEntrega > 0)));

  const textoAutorizado = autorizadoCompleto
    ? 'Completo'
    : yaPasoAutorizacionSinRequerir
      ? 'No requerido'
      : 'Pendiente';

  const textoComprado = compradoCompleto
    ? 'Completo'
    : compradoParcial
      ? 'Parcial'
      : 'Pendiente';

  const textoEntregado = entregadoCompleto
    ? 'Completo'
    : entregadoParcial
      ? 'Parcial'
      : 'Pendiente';

  const mostrarAvanceItems = resumen.totalActivos > 0;
  const esParcialCompra =
    compradoParcial ||
    (resumen.porcentajeCompra > 0 && resumen.porcentajeCompra < 100);
  const textoItemsDetalle =
    resumen.unidadUnicaTexto !== null
      ? `${resumen.unidadUnicaTexto} · ${resumen.porcentajeCompra}%`
      : resumen.porcentajeCompra > 0
        ? `${resumen.compradosCompletos}/${resumen.totalActivos} ít. · ${resumen.porcentajeCompra}%`
        : `0/${resumen.totalActivos} ít.`;

  const tooltip = `Pedido: Completo · Autorizado: ${textoAutorizado} · Comprado: ${textoComprado} · Entregado: ${textoEntregado}${
    mostrarAvanceItems ? ` · Avance compra: ${textoItemsDetalle}` : ''
  }${entregadoParcial && resumen.porcentajeEntrega > 0 ? ` · Entregado: ${resumen.porcentajeEntrega}%` : ''}`;

  return (
    <div
      className="inline-flex items-center gap-2"
      title={tooltip}
      aria-label={tooltip}
    >
      <div className="inline-flex items-center gap-1">
        {/* 1. Pedido */}
        <span
          className={`h-2 w-4 rounded-xs ${
            pedidoCompleto ? 'bg-[#16A34A]' : 'bg-zinc-200'
          }`}
        />

        {/* 2. Autorizado */}
        {yaPasoAutorizacionSinRequerir ? (
          <span
            className="inline-flex h-2 w-4 items-center justify-center rounded-xs bg-zinc-200 text-zinc-500"
            title="Autorización: no requerido"
          >
            <Minus className="h-2.5 w-2.5 stroke-[2.5]" aria-hidden="true" />
          </span>
        ) : (
          <span
            className={`h-2 w-4 rounded-xs ${
              autorizadoCompleto ? 'bg-[#16A34A]' : 'bg-zinc-200'
            }`}
          />
        )}

        {/* 3. Comprado */}
        <span
          className={`h-2 w-4 rounded-xs ${
            esParcialCompra
              ? 'bg-[#EAB308]'
              : compradoCompleto
                ? 'bg-[#16A34A]'
                : 'bg-zinc-200'
          }`}
        />

        {/* 4. Entregado */}
        <span
          className={`h-2 w-4 rounded-xs ${
            entregadoParcial
              ? 'bg-[#EAB308]'
              : entregadoCompleto
                ? 'bg-[#16A34A]'
                : 'bg-zinc-200'
          }`}
        />
      </div>

      {esParcialCompra && (
        <span className="inline-flex items-center rounded border border-yellow-300 bg-yellow-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none text-[#854D0E]">
          {resumen.porcentajeCompra > 0 ? `${resumen.porcentajeCompra}%` : 'Parcial'}
        </span>
      )}

      {!esParcialCompra && entregadoParcial && (
        <span className="inline-flex items-center rounded border border-yellow-300 bg-yellow-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums leading-none text-[#854D0E]">
          {resumen.porcentajeEntrega > 0 ? `${resumen.porcentajeEntrega}%` : 'Parcial'}
        </span>
      )}

      {!esParcialCompra &&
        !entregadoParcial &&
        compradoCompleto &&
        !entregadoCompleto &&
        resumen.porcentajeCompra === 100 && (
          <span className="font-mono text-[11px] font-medium tabular-nums leading-none text-[#16A34A]">
            100%
          </span>
        )}
    </div>
  );
}
