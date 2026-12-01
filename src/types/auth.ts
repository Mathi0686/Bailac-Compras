export type RolUsuario =
  | 'Solicitante'
  | 'Admin_Contrato'
  | 'Comprador'
  | 'Aprobador'
  | 'Admin_Sistema';

export interface PersonalPerfil {
  id: string | number;
  nombre_completo: string;
  rol: RolUsuario | string;
  centro_costo_asignado: string | number | null;
  permite_multicentro: boolean | null;
  cargo: string | null;
}

export interface UsuarioConectado {
  authUserId: string;
  email: string;
  ultimoIngreso: string | null;
  personal: PersonalPerfil;
}
