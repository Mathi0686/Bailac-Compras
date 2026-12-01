import { ArrowLeft, FolderOpen } from 'lucide-react';
import type { ItemMenu } from '../config/navigation';

interface PlaceholderSectionViewProps {
  item: ItemMenu;
  onVolverInicio: () => void;
}

export function PlaceholderSectionView({
  item,
  onVolverInicio,
}: PlaceholderSectionViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-baseline gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            {item.etiqueta}
          </h1>
          {item.subtitulo && (
            <span className="text-sm font-normal text-zinc-500">
              — {item.subtitulo}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-zinc-600">{item.descripcionVacia}</p>
      </div>

      <div className="rounded-lg border border-zinc-200 bg-white px-6 py-12 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500">
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-zinc-900">
          Sección en preparación
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600">
          Esta pantalla se habilitará en la siguiente etapa del sistema de gestión de requerimientos de compras.
        </p>
        <div className="mt-6">
          <button
            type="button"
            onClick={onVolverInicio}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver a Inicio</span>
          </button>
        </div>
      </div>
    </div>
  );
}
