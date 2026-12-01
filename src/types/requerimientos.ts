export interface ServicioOption {
  id: string | number;
  nombre: string;
}

export interface PrioridadItem {
  id: string | number;
  nombre: string;
  orden: number;
  plazo_objetivo_dias: number;
  activo?: boolean;
}

export interface CatalogoItem {
  id: string | number;
  codigo: string | null;
  descripcion: string;
  rubro: string | null;
  unidad: string | null;
  validado: boolean;
  activo?: boolean;
}

export interface ItemPedidoDraft {
  rowKey: string;
  item: CatalogoItem;
  cantidad: number;
  observaciones_item: string;
}

export interface RequerimientoResumen {
  id?: string | number;
  nro_requerimiento: number | string;
  fecha_pedido: string;
  servicio?: string | null;
  servicio_nombre?: string | null;
  servicio_id?: string | number | null;
  prioridad: string;
  prioridad_orden?: number | null;
  estado: string;
  abierto?: boolean | null;
  dias_abierto: number | null;
  plazo_objetivo_dias?: number | null;
  semaforo?: string | null;
  fecha_autorizacion?: string | null;
  fecha_compra?: string | null;
  compra_delegada?: boolean | null;
  compra_local?: boolean | null;
  compra_posterior?: boolean | null;
  requiere_autorizacion?: boolean | null;
  conformidad_pendiente?: boolean | null;
  conformidad?: string | null;
  estado_conformidad?: string | null;
  conforme?: boolean | null;
  proveedor?: string | null;
  proveedor_nombre?: string | null;
  proveedor_razon_social?: string | null;
  proveedor_cuit?: string | null;
  cuit?: string | null;
  orden_compra?: string | null;
  monto_final?: number | null;
  monto_estimado?: number | null;
  motivo_autorizacion?: string | null;
  observaciones?: string | null;
  motivo_cierre?: string | null;
  solicitante_id?: string | number | null;
  personal_id?: string | number | null;
  solicitante_auth_user_id?: string | null;
  auth_user_id?: string | null;
  solicitante?: string | null;
  solicitante_nombre?: string | null;
  anio?: number | null;
  mes?: number | null;
  rubros?: string[] | string | null;
  lead_time_dias?: number | null;
  dias_autorizacion?: number | null;
  [key: string]: unknown;
}

export interface RequerimientoItemDetalle {
  id?: string | number;
  detalle_id?: string | number;
  requerimiento_id?: string | number;
  nro_requerimiento?: number | string;
  item_id?: string | number;
  codigo?: string | null;
  descripcion?: string | null;
  item_descripcion?: string | null;
  rubro?: string | null;
  unidad?: string | null;
  cantidad: number;
  cant_comprada?: number | null;
  cant_pendiente?: number | null;
  cant_entregada?: number | null;
  cant_pendiente_entrega?: number | null;
  observaciones_item?: string | null;
  observaciones?: string | null;
  validado?: boolean | null;
  estado?: string | null;
  proveedor?: string | null;
  proveedor_nombre?: string | null;
  proveedor_razon_social?: string | null;
  orden_compra?: string | null;
  monto_final?: number | null;
  fecha_compra?: string | null;
  [key: string]: unknown;
}

export interface EntregaDetalle {
  id?: string | number;
  requerimiento_id?: string | number;
  nro_requerimiento?: number | string;
  detalle_id?: string | number | null;
  requerimiento_detalle_id?: string | number | null;
  item_id?: string | number | null;
  item_codigo?: string | null;
  codigo?: string | null;
  item_descripcion?: string | null;
  descripcion?: string | null;
  item_nombre?: string | null;
  unidad?: string | null;
  cantidad?: number | null;
  cantidad_entregada?: number | null;
  cant_entregada?: number | null;
  cantidad_pedida?: number | null;
  cant_pedida?: number | null;
  cant_pendiente_entrega?: number | null;
  estado?: string | null;
  estado_item?: string | null;
  tipo_entrega?: string | null;
  fecha?: string | null;
  fecha_entrega?: string | null;
  created_at?: string | null;
  completa?: boolean | null;
  comentario?: string | null;
  observacion?: string | null;
  observaciones?: string | null;
  registrado_por?: string | null;
  usuario?: string | null;
  usuario_nombre?: string | null;
  creado_por?: string | null;
  personal_nombre?: string | null;
  [key: string]: unknown;
}

export interface AuditoriaEvento {
  id?: string | number;
  requerimiento_id?: string | number;
  nro_requerimiento?: number | string;
  detalle_id?: string | number | null;
  requerimiento_detalle_id?: string | number | null;
  item_id?: string | number | null;
  item_codigo?: string | null;
  codigo?: string | null;
  item_descripcion?: string | null;
  descripcion?: string | null;
  item_nombre?: string | null;
  unidad?: string | null;
  cantidad?: number | null;
  cantidad_afectada?: number | null;
  cant_comprada?: number | null;
  cant_entregada?: number | null;
  accion?: string | null;
  fecha_hora?: string | null;
  created_at?: string | null;
  fecha?: string | null;
  usuario?: string | null;
  usuario_nombre?: string | null;
  personal_nombre?: string | null;
  estado_anterior?: string | null;
  estado_nuevo?: string | null;
  estado?: string | null;
  estado_item?: string | null;
  proveedor?: string | null;
  proveedor_nombre?: string | null;
  orden_compra?: string | null;
  monto?: number | null;
  monto_final?: number | null;
  monto_estimado?: number | null;
  comentario?: string | null;
  observacion?: string | null;
  observaciones?: string | null;
  motivo?: string | null;
  detalle?: string | null;
  [key: string]: unknown;
}

export interface ProveedorItem {
  id: string | number;
  razon_social: string;
  cuit?: string | null;
  nro_iibb?: string | null;
  iibb?: string | null;
  domicilio?: string | null;
  activo?: boolean;
  validado?: boolean;
  [key: string]: unknown;
}

export interface DatosDuplicarPedido {
  nroOrigen: number | string;
  items: ItemPedidoDraft[];
}
