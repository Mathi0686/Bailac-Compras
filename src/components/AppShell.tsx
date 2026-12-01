import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Building2,
  ClipboardList,
  FilePlus2,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from 'lucide-react';
import type { ItemMenu, SeccionId } from '../config/navigation';
import type { UsuarioConectado } from '../types/auth';
import { formatearNombreRol } from '../utils/formatters';
import { BailacLogo } from './BailacLogo';
import { ErrorAlert } from './ErrorAlert';

interface AppShellProps {
  usuario: UsuarioConectado;
  itemsMenu: ItemMenu[];
  seccionActiva: SeccionId;
  onSeleccionarSeccion: (id: SeccionId) => void;
  onSalir: () => Promise<void>;
  cerrandoSesion: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  children: ReactNode;
}

const STORAGE_KEY_MENU_COLAPSADO = 'bailac_menu_colapsado';

function IconoSeccion({ id, className }: { id: SeccionId; className?: string }) {
  switch (id) {
    case 'inicio':
      return <Home className={className} aria-hidden="true" />;
    case 'cuaderno_compras':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'nuevo_pedido':
      return <FilePlus2 className={className} aria-hidden="true" />;
    case 'mis_pedidos':
      return <ClipboardList className={className} aria-hidden="true" />;
    case 'pedidos_servicio':
      return <Building2 className={className} aria-hidden="true" />;
    case 'seguimiento':
      return <ListChecks className={className} aria-hidden="true" />;
    case 'dashboard':
      return <LayoutDashboard className={className} aria-hidden="true" />;
    case 'catalogo_proveedores':
      return <Package className={className} aria-hidden="true" />;
    case 'administracion':
      return <Settings className={className} aria-hidden="true" />;
  }
}

export function AppShell({
  usuario,
  itemsMenu,
  seccionActiva,
  onSeleccionarSeccion,
  onSalir,
  cerrandoSesion,
  errorMessage,
  onClearError,
  children,
}: AppShellProps) {
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [menuColapsado, setMenuColapsado] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY_MENU_COLAPSADO) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (document.fullscreenElement) {
        setMenuColapsado(true);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleMenuColapsado = () => {
    setMenuColapsado((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY_MENU_COLAPSADO, next ? '1' : '0');
      } catch {
        // Ignorar si localStorage no está disponible
      }
      return next;
    });
  };

  const itemActual =
    itemsMenu.find((item) => item.id === seccionActiva) ?? itemsMenu[0];

  const handleNavegar = (id: SeccionId) => {
    onSeleccionarSeccion(id);
    setMenuMovilAbierto(false);
  };

  const renderContenidoMenu = (colapsado: boolean) => (
    <nav
      aria-label="Menú principal"
      className={`flex-1 overflow-y-auto py-4 ${
        colapsado ? 'px-2 space-y-1.5' : 'px-3 space-y-1'
      }`}
    >
      {itemsMenu.map((item) => {
        const activo = item.id === seccionActiva;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavegar(item.id)}
            aria-current={activo ? 'page' : undefined}
            aria-label={colapsado ? item.etiqueta : undefined}
            title={colapsado ? item.etiqueta : undefined}
            className={`flex w-full rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] ${
              colapsado
                ? 'items-center justify-center p-2.5'
                : 'items-start gap-3 px-3 py-2.5 text-left text-sm'
            } ${
              activo
                ? 'bg-[#EF4A23] font-semibold text-white'
                : 'font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <IconoSeccion
              id={item.id}
              className={`shrink-0 ${
                colapsado ? 'h-5 w-5' : 'mt-0.5 h-4 w-4'
              } ${activo ? 'text-white' : 'text-zinc-500'}`}
            />
            {!colapsado && (
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.etiqueta}</span>
                {item.subtitulo && (
                  <span
                    className={`mt-0.5 block truncate text-[11px] font-normal ${
                      activo ? 'text-white/90' : 'text-zinc-500'
                    }`}
                  >
                    {item.subtitulo}
                  </span>
                )}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F7F7F8] text-zinc-900">
      {/* Barra lateral fija para notebook / PC (colapsable a modo solo iconos) */}
      <aside
        className={`hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col border-r border-zinc-200 bg-white transition-[width] duration-200 print:hidden ${
          menuColapsado ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-zinc-200 ${
            menuColapsado ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!menuColapsado && (
            <button
              type="button"
              onClick={() => handleNavegar('inicio')}
              className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] rounded"
              aria-label="Ir a Inicio"
            >
              <BailacLogo className="h-7" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleMenuColapsado}
            aria-label={menuColapsado ? 'Expandir menú' : 'Contraer menú'}
            title={menuColapsado ? 'Expandir menú' : 'Contraer menú (solo iconos)'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23]"
          >
            {menuColapsado ? (
              <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {renderContenidoMenu(menuColapsado)}

        <div
          className={`border-t border-zinc-200 py-3 ${
            menuColapsado ? 'px-2 text-center' : 'px-4'
          }`}
        >
          {menuColapsado ? (
            <span
              title="Bailac Argentina · Requerimientos de compras"
              className="text-[11px] font-bold tracking-wider text-zinc-400"
            >
              BA
            </span>
          ) : (
            <>
              <p className="text-xs text-zinc-500 truncate">
                Bailac Argentina
              </p>
              <p className="text-[11px] text-zinc-400 truncate">
                Requerimientos de compras
              </p>
            </>
          )}
        </div>
      </aside>

      {/* Menú lateral desplegable para pantallas chicas */}
      {menuMovilAbierto && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          <div
            className="fixed inset-0 bg-zinc-900/40"
            onClick={() => setMenuMovilAbierto(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white border-r border-zinc-200 shadow-lg">
            <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-4">
              <button
                type="button"
                onClick={() => handleNavegar('inicio')}
                className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] rounded"
              >
                <BailacLogo className="h-7" />
              </button>
              <button
                type="button"
                onClick={() => setMenuMovilAbierto(false)}
                aria-label="Cerrar menú"
                className="flex h-9 w-9 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {renderContenidoMenu(false)}

            <div className="border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
              {usuario.personal.nombre_completo} · {formatearNombreRol(usuario.personal.rol)}
            </div>
          </div>
        </div>
      )}

      {/* Columna principal (Encabezado + Área de contenido) */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 print:pl-0 ${
          menuColapsado ? 'lg:pl-[72px]' : 'lg:pl-64'
        }`}
      >
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 sm:px-6 lg:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuMovilAbierto(true)}
              aria-label="Abrir menú"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="lg:hidden shrink-0">
              <BailacLogo className="h-6" />
            </div>

            <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
              {menuColapsado && (
                <div className="mr-2 shrink-0">
                  <BailacLogo className="h-6" />
                </div>
              )}
              <span className="text-zinc-500 whitespace-nowrap">Requerimientos</span>
              <span aria-hidden="true" className="text-zinc-300">/</span>
              <span className="font-semibold text-zinc-900 truncate">
                {itemActual?.etiqueta ?? 'Inicio'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-sm">
              <span className="font-medium text-zinc-900 truncate max-w-[200px]">
                {usuario.personal.nombre_completo}
              </span>
              <span aria-hidden="true" className="text-zinc-300">·</span>
              <span className="text-zinc-600 whitespace-nowrap">
                {formatearNombreRol(usuario.personal.rol)}
              </span>
            </div>

            <button
              type="button"
              onClick={onSalir}
              disabled={cerrandoSesion}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4 text-zinc-500" aria-hidden="true" />
              <span>{cerrandoSesion ? 'Saliendo...' : 'Salir'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 print:p-0">
          <div
            className={`mx-auto space-y-6 print:max-w-none print:space-y-0 ${
              menuColapsado ? 'max-w-[1600px]' : 'max-w-7xl'
            }`}
          >
            {errorMessage && (
              <div className="print:hidden">
                <ErrorAlert message={errorMessage} onDismiss={onClearError} />
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
