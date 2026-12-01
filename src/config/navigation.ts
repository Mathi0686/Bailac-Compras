import type { RolUsuario } from '../types/auth';

export type SeccionId =
  | 'inicio'
  | 'cuaderno_compras'
  | 'nuevo_pedido'
  | 'mis_pedidos'
  | 'pedidos_servicio'
  | 'seguimiento'
  | 'dashboard'
  | 'catalogo_proveedores'
  | 'administracion';

export interface ItemMenu {
  id: SeccionId;
  etiqueta: string;
  subtitulo?: string;
  descripcionVacia: string;
}

const ITEMS_BASE: Record<SeccionId, ItemMenu> = {
  inicio: {
    id: 'inicio',
    etiqueta: 'Inicio',
    descripcionVacia: 'Resumen de cuenta y verificación de conexión.',
  },
  cuaderno_compras: {
    id: 'cuaderno_compras',
    etiqueta: 'Cuaderno de Compras',
    descripcionVacia:
      'Tu anotador diario con los ítems listos para comprar, vencimientos y agenda.',
  },
  nuevo_pedido: {
    id: 'nuevo_pedido',
    etiqueta: 'Nuevo pedido',
    descripcionVacia:
      'En esta sección podrás cargar nuevos requerimientos de compra, adjuntar especificaciones e imputar centros de costo.',
  },
  mis_pedidos: {
    id: 'mis_pedidos',
    etiqueta: 'Mis pedidos',
    descripcionVacia:
      'Aquí visualizarás el historial y estado actual de los requerimientos que generaste.',
  },
  pedidos_servicio: {
    id: 'pedidos_servicio',
    etiqueta: 'Pedidos de mi servicio',
    descripcionVacia:
      'Aquí consultarás y gestionarás los requerimientos correspondientes a tu centro de costo o servicio asignado.',
  },
  seguimiento: {
    id: 'seguimiento',
    etiqueta: 'Seguimiento',
    descripcionVacia:
      'Panel operativo para dar seguimiento al ciclo completo de compras y autorizaciones.',
  },
  dashboard: {
    id: 'dashboard',
    etiqueta: 'Dashboard',
    descripcionVacia:
      'Indicadores de gestión, plazos de aprobación y montos acumulados por centro de costo.',
  },
  catalogo_proveedores: {
    id: 'catalogo_proveedores',
    etiqueta: 'Catálogo y proveedores',
    descripcionVacia:
      'Consulta y administración de insumos frecuentes, acuerdos vigentes y padrón de proveedores.',
  },
  administracion: {
    id: 'administracion',
    etiqueta: 'Administración',
    descripcionVacia:
      'Configuración general del sistema, permisos de personal, centros de costo y reglas de aprobación.',
  },
};

export function obtenerMenuPorRol(rol: string | null | undefined): ItemMenu[] {
  const rolNormalizado = (rol ?? '').trim() as RolUsuario;

  switch (rolNormalizado) {
    case 'Solicitante':
      return [ITEMS_BASE.inicio, ITEMS_BASE.nuevo_pedido, ITEMS_BASE.mis_pedidos];

    case 'Admin_Contrato':
      return [ITEMS_BASE.inicio, ITEMS_BASE.nuevo_pedido, ITEMS_BASE.pedidos_servicio];

    case 'Comprador':
      return [
        ITEMS_BASE.inicio,
        ITEMS_BASE.cuaderno_compras,
        ITEMS_BASE.seguimiento,
        ITEMS_BASE.nuevo_pedido,
        ITEMS_BASE.dashboard,
        ITEMS_BASE.catalogo_proveedores,
      ];

    case 'Aprobador':
      return [
        ITEMS_BASE.inicio,
        {
          ...ITEMS_BASE.seguimiento,
          etiqueta: 'Seguimiento',
          subtitulo: 'Pendientes de autorización',
          descripcionVacia:
            'Aquí aparecerán los requerimientos pendientes de tu autorización según los montos y centros de costo habilitados.',
        },
        ITEMS_BASE.dashboard,
      ];

    case 'Admin_Sistema':
      return [
        ITEMS_BASE.inicio,
        ITEMS_BASE.cuaderno_compras,
        ITEMS_BASE.seguimiento,
        ITEMS_BASE.nuevo_pedido,
        ITEMS_BASE.mis_pedidos,
        ITEMS_BASE.pedidos_servicio,
        ITEMS_BASE.dashboard,
        ITEMS_BASE.catalogo_proveedores,
        ITEMS_BASE.administracion,
      ];

    default:
      return [ITEMS_BASE.inicio];
  }
}
