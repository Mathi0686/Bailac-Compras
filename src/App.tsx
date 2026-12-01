import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { supabase } from './config/supabase';
import { obtenerMenuPorRol, type SeccionId } from './config/navigation';
import type { PersonalPerfil, UsuarioConectado } from './types/auth';
import type { DatosDuplicarPedido } from './types/requerimientos';
import { BailacLogo } from './components/BailacLogo';
import { LoginView } from './components/LoginView';
import { AppShell } from './components/AppShell';
import { HomeView } from './components/HomeView';
import { CuadernoComprasView } from './components/CuadernoComprasView';
import { NuevoPedidoView } from './components/NuevoPedidoView';
import { PedidosListView } from './components/PedidosListView';
import { SeguimientoView } from './components/SeguimientoView';
import { DashboardView } from './components/DashboardView';
import { CatalogoProveedoresView } from './components/CatalogoProveedoresView';
import { AdministracionView } from './components/AdministracionView';
import { PlaceholderSectionView } from './components/PlaceholderSectionView';

const MENSAJE_USUARIO_NO_HABILITADO =
  'Tu usuario no está habilitado para este sistema. Contactá al administrador';

export default function App() {
  const [cargandoInicial, setCargandoInicial] = useState(true);
  const [iniciandoSesion, setIniciandoSesion] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<UsuarioConectado | null>(null);
  const [seccionActiva, setSeccionActiva] = useState<SeccionId>('inicio');
  const [datosDuplicar, setDatosDuplicar] = useState<DatosDuplicarPedido | null>(null);

  const secuenciaValidacionRef = useRef(0);
  const iniciandoSesionRef = useRef(false);
  const authUserIdActualRef = useRef<string | null>(null);

  const validarYCargarPersonal = useCallback(async (session: Session | null) => {
    const seq = ++secuenciaValidacionRef.current;

    if (!session?.user) {
      authUserIdActualRef.current = null;
      setUsuario(null);
      setCargandoInicial(false);
      return;
    }

    const { data, error } = await supabase
      .from('personal')
      .select(
        'id, nombre_completo, rol, centro_costo_asignado, permite_multicentro, cargo'
      )
      .eq('auth_user_id', session.user.id)
      .maybeSingle();

    // Si llegó una validación más reciente, descartar este resultado
    if (seq !== secuenciaValidacionRef.current) return;

    if (error) {
      authUserIdActualRef.current = null;
      setErrorMensaje(error.message);
      setUsuario(null);
      setCargandoInicial(false);
      await supabase.auth.signOut();
      return;
    }

    const perfil = data as PersonalPerfil | null;

    if (!perfil || !perfil.rol || String(perfil.rol).trim() === '') {
      authUserIdActualRef.current = null;
      setErrorMensaje(MENSAJE_USUARIO_NO_HABILITADO);
      setUsuario(null);
      setCargandoInicial(false);
      await supabase.auth.signOut();
      return;
    }

    const perfilGuardado: PersonalPerfil = {
      id: perfil.id,
      nombre_completo: perfil.nombre_completo,
      rol: perfil.rol,
      centro_costo_asignado: perfil.centro_costo_asignado,
      permite_multicentro: perfil.permite_multicentro,
      cargo: perfil.cargo,
    };

    const esNuevoUsuario = authUserIdActualRef.current !== session.user.id;
    authUserIdActualRef.current = session.user.id;

    setUsuario({
      authUserId: session.user.id,
      email: session.user.email ?? '',
      ultimoIngreso: session.user.last_sign_in_at ?? null,
      personal: perfilGuardado,
    });
    if (esNuevoUsuario) {
      setSeccionActiva('inicio');
    }
    setCargandoInicial(false);
  }, []);

  useEffect(() => {
    let montado = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!montado) return;
        if (error) {
          setErrorMensaje(error.message);
          setCargandoInicial(false);
          return;
        }
        validarYCargarPersonal(data.session);
      })
      .catch((err: unknown) => {
        if (!montado) return;
        const mensaje =
          err instanceof Error
            ? err.message
            : 'No se pudo verificar la sesión con el servidor.';
        setErrorMensaje(mensaje);
        setCargandoInicial(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((evento, session) => {
      if (!montado) return;
      if (evento === 'SIGNED_OUT') {
        secuenciaValidacionRef.current += 1;
        authUserIdActualRef.current = null;
        setUsuario(null);
        setDatosDuplicar(null);
        setSeccionActiva('inicio');
        setCargandoInicial(false);
        return;
      }
      if (evento === 'SIGNED_IN') {
        if (iniciandoSesionRef.current) return;
        validarYCargarPersonal(session);
      } else if (evento === 'TOKEN_REFRESHED') {
        validarYCargarPersonal(session);
      }
    });

    return () => {
      montado = false;
      subscription.unsubscribe();
    };
  }, [validarYCargarPersonal]);

  const handleLogin = async (email: string, password: string) => {
    setErrorMensaje(null);

    if (!email || !password) {
      setErrorMensaje('Ingresá tu correo electrónico y contraseña.');
      return;
    }

    iniciandoSesionRef.current = true;
    setIniciandoSesion(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setErrorMensaje(error.message);
        return;
      }

      if (data.session) {
        await validarYCargarPersonal(data.session);
      }
    } catch (err: unknown) {
      const mensaje =
        err instanceof Error
          ? err.message
          : 'Ocurrió un error inesperado al intentar ingresar.';
      setErrorMensaje(mensaje);
    } finally {
      iniciandoSesionRef.current = false;
      setIniciandoSesion(false);
    }
  };

  const handleSalir = async () => {
    setErrorMensaje(null);
    setCerrandoSesion(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setErrorMensaje(error.message);
        return;
      }
      setUsuario(null);
      setDatosDuplicar(null);
      setSeccionActiva('inicio');
    } catch (err: unknown) {
      const mensaje =
        err instanceof Error
          ? err.message
          : 'No se pudo cerrar la sesión correctamente.';
      setErrorMensaje(mensaje);
    } finally {
      setCerrandoSesion(false);
    }
  };

  if (cargandoInicial) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F7F8] px-4">
        <div className="flex flex-col items-center gap-4">
          <BailacLogo className="h-9" />
          <div className="flex items-center gap-2 text-sm text-zinc-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
            <span>Verificando sesión...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!usuario) {
    return (
      <LoginView
        onLogin={handleLogin}
        errorMessage={errorMensaje}
        onClearError={() => setErrorMensaje(null)}
        isSubmitting={iniciandoSesion}
      />
    );
  }

  const itemsMenu = obtenerMenuPorRol(usuario.personal.rol);
  const itemSeleccionado =
    itemsMenu.find((item) => item.id === seccionActiva) ?? itemsMenu[0];

  return (
    <AppShell
      usuario={usuario}
      itemsMenu={itemsMenu}
      seccionActiva={itemSeleccionado.id}
      onSeleccionarSeccion={setSeccionActiva}
      onSalir={handleSalir}
      cerrandoSesion={cerrandoSesion}
      errorMessage={errorMensaje}
      onClearError={() => setErrorMensaje(null)}
    >
      {itemSeleccionado.id === 'inicio' ? (
        <HomeView
          usuario={usuario}
          itemsMenu={itemsMenu}
          onNavegar={setSeccionActiva}
        />
      ) : itemSeleccionado.id === 'cuaderno_compras' ? (
        <CuadernoComprasView />
      ) : itemSeleccionado.id === 'nuevo_pedido' ? (
        <NuevoPedidoView
          usuario={usuario}
          datosDuplicar={datosDuplicar}
          onLimpiarDuplicar={() => setDatosDuplicar(null)}
        />
      ) : itemSeleccionado.id === 'mis_pedidos' ? (
        <PedidosListView
          modo="mis_pedidos"
          usuario={usuario}
          onDuplicarPedido={(datos) => {
            setDatosDuplicar(datos);
            setSeccionActiva('nuevo_pedido');
          }}
          onIrANuevoPedido={() => {
            setDatosDuplicar(null);
            setSeccionActiva('nuevo_pedido');
          }}
        />
      ) : itemSeleccionado.id === 'seguimiento' ||
        itemSeleccionado.id === 'pedidos_servicio' ? (
        <SeguimientoView
          modo={itemSeleccionado.id}
          usuario={usuario}
          onDuplicarPedido={(datos) => {
            setDatosDuplicar(datos);
            setSeccionActiva('nuevo_pedido');
          }}
          onIrANuevoPedido={() => {
            setDatosDuplicar(null);
            setSeccionActiva('nuevo_pedido');
          }}
        />
      ) : itemSeleccionado.id === 'dashboard' ? (
        <DashboardView />
      ) : itemSeleccionado.id === 'catalogo_proveedores' ? (
        <CatalogoProveedoresView />
      ) : itemSeleccionado.id === 'administracion' ? (
        <AdministracionView />
      ) : (
        <PlaceholderSectionView
          item={itemSeleccionado}
          onVolverInicio={() => setSeccionActiva('inicio')}
        />
      )}
    </AppShell>
  );
}
