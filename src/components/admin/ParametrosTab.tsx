import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Plus, Save, X } from 'lucide-react';
import { supabase } from '../../config/supabase';
import { ErrorAlert } from '../ErrorAlert';

export function ParametrosTab() {
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [montoReferencia, setMontoReferencia] = useState('');
  const [semaforoAmarilloPct, setSemaforoAmarilloPct] = useState('');
  const [emailsLista, setEmailsLista] = useState<string[]>([]);
  const [nuevoEmail, setNuevoEmail] = useState('');
  const [formatoEsArray, setFormatoEsArray] = useState(true);
  const [filaExiste, setFilaExiste] = useState(true);

  const cargarParametros = useCallback(async () => {
    setCargando(true);
    setErrorServidor(null);
    try {
      const { data, error } = await supabase
        .from('parametros_sistema')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        setErrorServidor(error.message);
        return;
      }

      if (!data) {
        setFilaExiste(false);
        setMontoReferencia('');
        setSemaforoAmarilloPct('');
        setEmailsLista([]);
        return;
      }

      setFilaExiste(true);
      setMontoReferencia(
        data.monto_referencia_autorizacion !== null &&
          data.monto_referencia_autorizacion !== undefined
          ? String(data.monto_referencia_autorizacion)
          : ''
      );
      setSemaforoAmarilloPct(
        data.semaforo_amarillo_pct !== null &&
          data.semaforo_amarillo_pct !== undefined
          ? String(data.semaforo_amarillo_pct)
          : ''
      );

      const rawEmails = data.emails_notificacion_compras;
      if (Array.isArray(rawEmails)) {
        setFormatoEsArray(true);
        setEmailsLista(
          rawEmails.map((e) => String(e ?? '').trim()).filter(Boolean)
        );
      } else if (typeof rawEmails === 'string') {
        setFormatoEsArray(false);
        setEmailsLista(
          rawEmails
            .split(',')
            .map((e) => e.trim())
            .filter(Boolean)
        );
      } else {
        setFormatoEsArray(true);
        setEmailsLista([]);
      }
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los parámetros del sistema.'
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarParametros();
  }, [cargarParametros]);

  const handleAgregarEmail = () => {
    setErrorServidor(null);
    const emailLimpio = nuevoEmail.trim().toLowerCase();
    if (!emailLimpio) return;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpio)) {
      setErrorServidor('Ingresá una dirección de correo electrónico válida.');
      return;
    }

    if (emailsLista.some((e) => e.toLowerCase() === emailLimpio)) {
      setErrorServidor('Ese correo ya está en la lista.');
      return;
    }

    setEmailsLista((prev) => [...prev, emailLimpio]);
    setNuevoEmail('');
  };

  const handleQuitarEmail = (email: string) => {
    setEmailsLista((prev) => prev.filter((e) => e !== email));
  };

  const handleGuardar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardando) return;

    setErrorServidor(null);
    setMensajeExito(null);

    const montoNum =
      montoReferencia.trim() === ''
        ? null
        : Number(montoReferencia.replace(',', '.'));
    if (montoNum !== null && (!Number.isFinite(montoNum) || montoNum < 0)) {
      setErrorServidor('El monto de referencia debe ser un número válido mayor o igual a 0.');
      return;
    }

    const pctNum =
      semaforoAmarilloPct.trim() === ''
        ? null
        : Number(semaforoAmarilloPct.replace(',', '.'));
    if (pctNum !== null && (!Number.isFinite(pctNum) || pctNum <= 0 || pctNum > 100)) {
      setErrorServidor('El porcentaje de semáforo amarillo debe estar entre 1 y 100.');
      return;
    }

    setGuardando(true);
    try {
      const valorEmails = formatoEsArray ? emailsLista : emailsLista.join(', ');
      const payload = {
        monto_referencia_autorizacion: montoNum,
        emails_notificacion_compras: valorEmails,
        semaforo_amarillo_pct: pctNum,
      };

      const { error } = filaExiste
        ? await supabase.from('parametros_sistema').update(payload).eq('id', 1)
        : await supabase
            .from('parametros_sistema')
            .upsert({ id: 1, ...payload });

      if (error) {
        setErrorServidor(error.message);
        return;
      }

      setMensajeExito('Parámetros del sistema guardados correctamente.');
      await cargarParametros();
    } catch (err: unknown) {
      setErrorServidor(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los parámetros del sistema.'
      );
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <div className="rounded-lg border border-zinc-200 bg-white p-8 flex items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="h-4 w-4 animate-spin text-[#EF4A23]" aria-hidden="true" />
        <span>Cargando parámetros del sistema...</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleGuardar} className="space-y-5" noValidate>
      {errorServidor && (
        <ErrorAlert
          message={errorServidor}
          onDismiss={() => setErrorServidor(null)}
        />
      )}

      {mensajeExito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <span>{mensajeExito}</span>
          </div>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="text-xs font-medium text-green-800 hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="rounded-lg border border-zinc-200 bg-white p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <label
              htmlFor="param-monto-ref"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Monto de referencia para autorización ($)
            </label>
            <input
              id="param-monto-ref"
              type="number"
              step="any"
              min="0"
              value={montoReferencia}
              onChange={(e) => setMontoReferencia(e.target.value)}
              disabled={guardando}
              placeholder="Ej: 500000"
              className="block w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Se muestra como recordatorio a Compradores al derivar a autorización.
            </p>
          </div>

          <div>
            <label
              htmlFor="param-semaforo-pct"
              className="block text-sm font-medium text-zinc-800 mb-1.5"
            >
              Umbral semáforo amarillo (%)
            </label>
            <input
              id="param-semaforo-pct"
              type="number"
              step="any"
              min="1"
              max="100"
              value={semaforoAmarilloPct}
              onChange={(e) => setSemaforoAmarilloPct(e.target.value)}
              disabled={guardando}
              placeholder="Ej: 70"
              className="block w-full rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-zinc-900 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Porcentaje del plazo objetivo a partir del cual el semáforo pasa a amarillo.
            </p>
          </div>
        </div>

        {/* Lista editable de emails */}
        <div className="border-t border-zinc-200 pt-5 space-y-3">
          <div>
            <label
              htmlFor="param-nuevo-email"
              className="block text-sm font-medium text-zinc-800"
            >
              Emails de notificación a Compras
            </label>
            <p className="mt-0.5 text-xs text-zinc-500">
              Direcciones que reciben avisos sobre nuevos requerimientos o novedades.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="param-nuevo-email"
              type="email"
              value={nuevoEmail}
              onChange={(e) => setNuevoEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAgregarEmail();
                }
              }}
              placeholder="compras@bailac.com.ar"
              disabled={guardando}
              className="block flex-1 rounded-md border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EF4A23] focus:outline-none focus:ring-2 focus:ring-[#EF4A23]/20"
            />
            <button
              type="button"
              onClick={handleAgregarEmail}
              disabled={guardando || !nuevoEmail.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 text-[#EF4A23]" aria-hidden="true" />
              <span>Agregar email</span>
            </button>
          </div>

          {emailsLista.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              No hay correos cargados en la lista de notificación.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-md border border-zinc-200">
              {emailsLista.map((email) => (
                <li
                  key={email}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm"
                >
                  <span className="font-mono text-xs text-zinc-800 truncate">
                    {email}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQuitarEmail(email)}
                    disabled={guardando}
                    aria-label={`Quitar ${email}`}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-red-50 hover:text-[#DC2626]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Quitar</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-zinc-200 pt-4">
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center gap-2 rounded-md bg-[#EF4A23] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#D93D18] disabled:opacity-60 whitespace-nowrap"
          >
            {guardando ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{guardando ? 'Guardando...' : 'Guardar parámetros'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
