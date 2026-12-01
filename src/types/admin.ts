export interface ParametrosSistema {
  id: number;
  monto_referencia_autorizacion: number | null;
  emails_notificacion_compras: string[] | string | null;
  semaforo_amarillo_pct: number | null;
}

export interface ServicioAdmin {
  id: string | number;
  nombre: string;
  fuera_provincia: boolean;
  compra_local: boolean;
  admin_contrato_id: string | number | null;
  orden: number;
  activo: boolean;
}

export interface RubroUnidadItem {
  id: string | number;
  nombre: string;
  activo: boolean;
  campoNombre: string;
}

export interface UnidadAdmin {
  codigo: string;
  descripcion: string | null;
  activo: boolean;
}

export interface PrioridadAdmin {
  nombre: string;
  plazo_objetivo_dias: number;
  orden: number;
  activo: boolean;
}

export interface PersonalAdmin {
  id: string | number;
  auth_user_id?: string | null;
  legajo?: string | null;
  nombre_completo: string;
  cuil?: string | null;
  email?: string | null;
  cargo?: string | null;
  rol: string | null;
  centro_costo_asignado: string | null;
  permite_multicentro: boolean;
  activo: boolean;
}

export interface PersonalServicioRel {
  id?: string | number;
  personal_id: string | number;
  servicio_id: string | number;
  activo?: boolean;
}
