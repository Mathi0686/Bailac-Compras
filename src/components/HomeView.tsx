import { ArrowRight, Check, CheckCircle2, Minus } from 'lucide-react';
import type { ItemMenu, SeccionId } from '../config/navigation';
import type { UsuarioConectado } from '../types/auth';
import { formatearFechaAR, formatearNombreRol } from '../utils/formatters';

interface HomeViewProps {
  usuario: UsuarioConectado;
  itemsMenu: ItemMenu[];
  onNavegar: (seccion: SeccionId) => void;
}

export function HomeView({ usuario, itemsMenu, onNavegar }: HomeViewProps) {
  const { personal, email, ultimoIngreso } = usuario;
  const fechaHoy = formatearFechaAR(new Date());
  const modulosDisponibles = itemsMenu.filter((item) => item.id !== 'inicio');

  const camposPerfil: Array<{
    etiqueta: string;
    valor: string;
    mono?: boolean;
    esBooleano?: boolean;
    booleanoValor?: boolean | null;
  }> = [
    {
      etiqueta: 'ID de personal',
      valor: String(personal.id),
      mono: true,
    },
    {
      etiqueta: 'Nombre completo',
      valor: personal.nombre_completo || '—',
    },
    {
      etiqueta: 'Correo electrónico',
      valor: email || '—',
    },
    {
      etiqueta: 'Rol asignado',
      valor: `${formatearNombreRol(personal.rol)} (${personal.rol})`,
    },
    {
      etiqueta: 'Cargo',
      valor: personal.cargo ? personal.cargo : 'No informado',
    },
    {
      etiqueta: 'Centro de costo asignado',
      valor:
        personal.centro_costo_asignado !== null &&
        personal.centro_costo_asignado !== undefined &&
        String(personal.centro_costo_asignado).trim() !== ''
          ? String(personal.centro_costo_asignado)
          : 'Sin centro asignado',
      mono:
        personal.centro_costo_asignado !== null &&
        personal.centro_costo_asignado !== undefined,
    },
    {
      etiqueta: 'Permite multicentro',
      valor: personal.permite_multicentro ? 'Sí' : 'No',
      esBooleano: true,
      booleanoValor: personal.permite_multicentro,
    },
    {
      etiqueta: 'Último acceso registrado',
      valor: formatearFechaAR(ultimoIngreso),
      mono: true,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Encabezado de bienvenida y estado de conexión */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Inicio
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Datos de tu usuario conectado y verificación de enlace con la base de datos.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-800 self-start sm:self-auto">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          <span>Conexión verificada</span>
          <span aria-hidden="true" className="text-green-400">·</span>
          <span className="font-mono tabular-nums">{fechaHoy}</span>
        </div>
      </div>

      {/* Ficha de datos de la persona conectada */}
      <section
        aria-labelledby="titulo-ficha-usuario"
        className="rounded-lg border border-zinc-200 bg-white"
      >
        <div className="border-b border-zinc-200 px-5 py-4 sm:px-6">
          <h2 id="titulo-ficha-usuario" className="text-base font-semibold text-zinc-900">
            Datos de la persona conectada
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Información leída desde la tabla <span className="font-mono text-zinc-700">personal</span> en Supabase.
          </p>
        </div>

        <dl className="grid grid-cols-1 divide-y divide-zinc-100 sm:grid-cols-2 sm:divide-y-0">
          {camposPerfil.map((campo, index) => (
            <div
              key={campo.etiqueta}
              className={`px-5 py-4 sm:px-6 ${
                index < camposPerfil.length - 2 ? 'sm:border-b sm:border-zinc-100' : ''
              } ${index % 2 === 0 ? 'sm:border-r sm:border-zinc-100' : ''}`}
            >
              <dt className="text-xs font-medium text-zinc-500">{campo.etiqueta}</dt>
              <dd
                className={`mt-1 text-sm font-medium text-zinc-900 ${
                  campo.mono ? 'font-mono tabular-nums' : ''
                }`}
              >
                {campo.esBooleano ? (
                  <span className="inline-flex items-center gap-1.5">
                    {campo.booleanoValor ? (
                      <>
                        <Check className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                        <span>Sí</span>
                      </>
                    ) : (
                      <>
                        <Minus className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                        <span>No</span>
                      </>
                    )}
                  </span>
                ) : (
                  campo.valor
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Opciones habilitadas según rol */}
      <section
        aria-labelledby="titulo-accesos-rol"
        className="rounded-lg border border-zinc-200 bg-white"
      >
        <div className="border-b border-zinc-200 px-5 py-4 sm:px-6">
          <h2 id="titulo-accesos-rol" className="text-base font-semibold text-zinc-900">
            Secciones habilitadas para tu rol
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Menú configurado según tu perfil ({formatearNombreRol(personal.rol)}).
          </p>
        </div>

        {modulosDisponibles.length === 0 ? (
          <div className="px-5 py-6 text-sm text-zinc-600 sm:px-6">
            No hay módulos adicionales asignados para el rol{' '}
            <span className="font-mono text-zinc-900">{personal.rol}</span>.
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {modulosDisponibles.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavegar(item.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EF4A23] sm:px-6"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-zinc-900">
                      <span>{item.etiqueta}</span>
                      {item.subtitulo && (
                        <>
                          <span aria-hidden="true" className="text-zinc-300">·</span>
                          <span className="text-xs font-normal text-zinc-500">
                            {item.subtitulo}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {item.descripcionVacia}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
