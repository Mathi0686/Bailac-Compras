import { useState } from 'react';
import { Building2, Gauge, Layers, Sliders, Users } from 'lucide-react';
import { ParametrosTab } from './admin/ParametrosTab';
import { PersonalTab } from './admin/PersonalTab';
import { PrioridadesTab } from './admin/PrioridadesTab';
import { RubrosUnidadesTab } from './admin/RubrosUnidadesTab';
import { ServiciosTab } from './admin/ServiciosTab';

type TabAdminId =
  | 'parametros'
  | 'servicios'
  | 'rubros_unidades'
  | 'prioridades'
  | 'personal';

const TABS: Array<{ id: TabAdminId; etiqueta: string }> = [
  { id: 'parametros', etiqueta: 'Parámetros' },
  { id: 'servicios', etiqueta: 'Servicios' },
  { id: 'rubros_unidades', etiqueta: 'Rubros y Unidades' },
  { id: 'prioridades', etiqueta: 'Prioridades' },
  { id: 'personal', etiqueta: 'Personal' },
];

function IconoTab({ id, className }: { id: TabAdminId; className?: string }) {
  switch (id) {
    case 'parametros':
      return <Sliders className={className} aria-hidden="true" />;
    case 'servicios':
      return <Building2 className={className} aria-hidden="true" />;
    case 'rubros_unidades':
      return <Layers className={className} aria-hidden="true" />;
    case 'prioridades':
      return <Gauge className={className} aria-hidden="true" />;
    case 'personal':
      return <Users className={className} aria-hidden="true" />;
  }
}

export function AdministracionView() {
  const [tabActiva, setTabActiva] = useState<TabAdminId>('parametros');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
          Administración
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Configuración del sistema, maestros operativos y permisos del personal.
        </p>
      </div>

      {/* Pestañas */}
      <div className="border-b border-zinc-200">
        <nav
          aria-label="Secciones de administración"
          className="-mb-px flex gap-2 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const activa = tab.id === tabActiva;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTabActiva(tab.id)}
                aria-current={activa ? 'page' : undefined}
                className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] ${
                  activa
                    ? 'border-[#EF4A23] text-[#EF4A23]'
                    : 'border-transparent text-zinc-600 hover:border-zinc-300 hover:text-zinc-900'
                }`}
              >
                <IconoTab id={tab.id} className="h-4 w-4 shrink-0" />
                <span>{tab.etiqueta}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Contenido de pestaña */}
      <div>
        {tabActiva === 'parametros' && <ParametrosTab />}
        {tabActiva === 'servicios' && <ServiciosTab />}
        {tabActiva === 'rubros_unidades' && <RubrosUnidadesTab />}
        {tabActiva === 'prioridades' && <PrioridadesTab />}
        {tabActiva === 'personal' && <PersonalTab />}
      </div>
    </div>
  );
}
