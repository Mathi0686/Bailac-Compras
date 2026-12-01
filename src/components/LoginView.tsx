import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { BailacLogo } from './BailacLogo';
import { ErrorAlert } from './ErrorAlert';

interface LoginViewProps {
  onLogin: (email: string, password: string) => Promise<void>;
  errorMessage: string | null;
  onClearError: () => void;
  isSubmitting: boolean;
}

export function LoginView({
  onLogin,
  errorMessage,
  onClearError,
  isSubmitting,
}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    await onLogin(email.trim(), password);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F8] text-zinc-900">
      <header className="w-full border-b border-zinc-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BailacLogo className="h-8" />
          <span className="text-xs font-medium text-zinc-500 whitespace-nowrap">
            Gestión de Requerimientos de Compras
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
              Ingreso al sistema
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600">
              Ingresá con tu correo corporativo y contraseña asignada.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-5">
              <ErrorAlert message={errorMessage} onDismiss={onClearError} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Correo electrónico
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nombre.apellido@bailac.com.ar"
                disabled={isSubmitting}
                className="block w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50 disabled:text-zinc-500"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-zinc-800 mb-1.5"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={mostrarPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresá tu contraseña"
                  disabled={isSubmitting}
                  className="block w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20 disabled:bg-zinc-50 disabled:text-zinc-500"
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassword((prev) => !prev)}
                  aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-500 hover:text-zinc-800 focus-visible:outline-none focus-visible:text-[#EF4A23]"
                >
                  {mostrarPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#EF4A23] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D93D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4A23] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-65 whitespace-nowrap"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Ingresando...</span>
                  </>
                ) : (
                  <span>Ingresar</span>
                )}
              </button>
            </div>
          </form>

          <div className="mt-6 border-t border-zinc-200 pt-4 text-center">
            <p className="text-xs text-zinc-500">
              ¿Problemas para ingresar? Contactá al administrador
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
