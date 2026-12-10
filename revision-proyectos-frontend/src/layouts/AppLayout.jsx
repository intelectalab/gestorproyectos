import { useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { LogOut, UserCog } from 'lucide-react'
import { AsistenteProvider } from '@/components/asistente/AsistenteContext'
import PanelAsistente from '@/components/asistente/PanelAsistente'
import Boton from '@/components/common/Boton'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import ModalPolitica from '@/components/seguridad/ModalPolitica'
import { useAuth } from '@/context/AuthContext'
import { formatearFechaHora } from '@/utils/fechas'
import Sidebar from '@/layouts/Sidebar'
import Topbar from '@/layouts/Topbar'

/** Franja visible mientras un administrador usa la cuenta de otra persona. */
function AvisoSoporte() {
  const { sesion, usuario, rolActivo, salirSoporte } = useAuth()
  const [saliendo, setSaliendo] = useState(false)
  if (!sesion?.soporte) return null

  return (
    <div role="status" className="flex flex-col gap-2 border-b border-amber-300 bg-amber-100 px-4 py-2 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
      <p className="flex min-w-0 items-start gap-2">
        <UserCog className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0">
          <strong>Sesión de soporte:</strong> está usando la cuenta de {usuario?.nombre_completo} con el perfil &quot;{rolActivo?.nombre}&quot;.
          <span className="block text-amber-800/80 dark:text-amber-200/80">
            Iniciada por {sesion.soporte.por} · vence {formatearFechaHora(sesion.soporte.expira_at)} · motivo: {sesion.soporte.motivo}
          </span>
        </span>
      </p>
      <Boton variante="secundario" tamano="sm" icono={LogOut} cargando={saliendo} className="shrink-0"
        onClick={async () => { setSaliendo(true); await salirSoporte(); setSaliendo(false) }}>
        Volver a mi cuenta
      </Boton>
    </div>
  )
}

/** Estructura de las pantallas internas: menu lateral, barra superior y contenido. */
export default function AppLayout() {
  const [menuAbierto, setMenuAbierto] = useState(false)
  const { pathname } = useLocation()

  return (
    <AsistenteProvider>
      <div className="flex h-dvh overflow-hidden">
        <Sidebar abierto={menuAbierto} onCerrar={() => setMenuAbierto(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <AvisoSoporte />
          <Topbar onAbrirMenu={() => setMenuAbierto(true)} />
          <main className="flex-1 overflow-y-auto">
            {/* pb-20: deja libre el boton flotante del asistente */}
            <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-5 sm:px-6">
              {/* key: si una pantalla falla, al cambiar de ruta se vuelve a intentar */}
              <ErrorBoundary key={pathname}>
                <Outlet />
              </ErrorBoundary>
            </div>
          </main>
        </div>
        <ModalPolitica />
        <PanelAsistente />
      </div>
    </AsistenteProvider>
  )
}
