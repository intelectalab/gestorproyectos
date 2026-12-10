import { Navigate, Route, Routes } from 'react-router'
import AppLayout from '@/layouts/AppLayout'
import { RutaModulo, RutaPrivada, RutaPublica } from '@/layouts/Rutas'
import ActasPage from '@/views/Actas/ActasPage'
import ActividadPage from '@/views/Actividad/ActividadPage'
import AyudaPage from '@/views/Ayuda/AyudaPage'
import CambiarPasswordPage from '@/views/CambiarPassword/CambiarPasswordPage'
import ConfigurarDosFactorPage from '@/views/CambiarPassword/ConfigurarDosFactorPage'
import CatalogosPage from '@/views/Catalogos/CatalogosPage'
import ConfiguracionPage from '@/views/Configuracion/ConfiguracionPage'
import CorreoPage from '@/views/Correo/CorreoPage'
import EntidadesPage from '@/views/Entidades/EntidadesPage'
import BandejaPage from '@/views/Entregables/BandejaPage'
import EntregablePage from '@/views/Entregables/EntregablePage'
import NoEncontradoPage from '@/views/Errores/NoEncontradoPage'
import NotificacionesPage from '@/views/Notificaciones/NotificacionesPage'
import EtiquetasPage from '@/views/Etiquetas/EtiquetasPage'
import LoginPage from '@/views/Login/LoginPage'
import { RecuperarPage, RestablecerPage } from '@/views/Login/RecuperarPage'
import PanelPage from '@/views/Panel/PanelPage'
import FasesRubricasPage from '@/views/Fases/FasesRubricasPage'
import PapeleraPage from '@/views/Papelera/PapeleraPage'
import PortalInicioPage from '@/views/Portal/PortalInicioPage'
import PortalLayout from '@/views/Portal/PortalLayout'
import PortalPrivacidadPage from '@/views/Portal/PortalPrivacidadPage'
import PortalProyectoPage from '@/views/Portal/PortalProyectoPage'
import PortalVerificarPage from '@/views/Portal/PortalVerificarPage'
import ProyectoDetallePage from '@/views/Proyectos/ProyectoDetallePage'
import ProyectoFormPage from '@/views/Proyectos/ProyectoFormPage'
import ProyectosPage from '@/views/Proyectos/ProyectosPage'
import MiPerfilPage from '@/views/Perfil/MiPerfilPage'
import ReportesPage from '@/views/Reportes/ReportesPage'
import RolesPage from '@/views/Roles/RolesPage'
import SeguridadPage from '@/views/Seguridad/SeguridadPage'
import UsuariosPage from '@/views/Usuarios/UsuariosPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<RutaPublica><LoginPage /></RutaPublica>} />
      <Route path="/recuperar" element={<RutaPublica><RecuperarPage /></RutaPublica>} />
      <Route path="/restablecer" element={<RestablecerPage />} />
      <Route path="/portal" element={<PortalLayout />}>
        <Route index element={<PortalInicioPage />} />
        <Route path="proyectos/:codigo" element={<PortalProyectoPage />} />
        <Route path="verificar" element={<PortalVerificarPage />} />
        <Route path="privacidad" element={<PortalPrivacidadPage />} />
      </Route>
      <Route path="/cambiar-password" element={<RutaPrivada><CambiarPasswordPage /></RutaPrivada>} />
      <Route path="/configurar-2fa" element={<RutaPrivada><ConfigurarDosFactorPage /></RutaPrivada>} />

      <Route element={<RutaPrivada><AppLayout /></RutaPrivada>}>
        <Route index element={<Navigate to="/panel" replace />} />
        <Route path="panel" element={<PanelPage />} />
        <Route path="mi-perfil" element={<MiPerfilPage />} />
        <Route path="notificaciones" element={<NotificacionesPage />} />
        <Route path="ayuda" element={<AyudaPage />} />
        <Route path="proyectos" element={<RutaModulo modulo="proyectos"><ProyectosPage /></RutaModulo>} />
        <Route path="proyectos/nuevo" element={<RutaModulo modulo="proyectos" accion="crear"><ProyectoFormPage /></RutaModulo>} />
        <Route path="proyectos/:id" element={<RutaModulo modulo="proyectos"><ProyectoDetallePage /></RutaModulo>} />
        <Route path="proyectos/:id/editar" element={<RutaModulo modulo="proyectos" accion="editar"><ProyectoFormPage /></RutaModulo>} />
        <Route path="entregables" element={<RutaModulo modulo="entregables"><BandejaPage /></RutaModulo>} />
        <Route path="entregables/:id" element={<RutaModulo modulo="entregables"><EntregablePage /></RutaModulo>} />
        <Route path="actas" element={<RutaModulo modulo="actas"><ActasPage /></RutaModulo>} />
        <Route path="reportes" element={<RutaModulo modulo="reportes"><ReportesPage /></RutaModulo>} />
        <Route path="fases-rubricas" element={<RutaModulo modulo="fases"><FasesRubricasPage /></RutaModulo>} />
        <Route path="usuarios" element={<RutaModulo modulo="usuarios"><UsuariosPage /></RutaModulo>} />
        <Route path="roles" element={<RutaModulo modulo="roles"><RolesPage /></RutaModulo>} />
        <Route path="etiquetas" element={<RutaModulo modulo="etiquetas"><EtiquetasPage /></RutaModulo>} />
        <Route path="historial-actividad" element={<RutaModulo modulo="actividad"><ActividadPage /></RutaModulo>} />
        <Route path="papelera" element={<RutaModulo modulo="papelera"><PapeleraPage /></RutaModulo>} />
        <Route path="seguridad" element={<RutaModulo modulo="seguridad"><SeguridadPage /></RutaModulo>} />
        <Route path="entidades" element={<RutaModulo modulo="entidades"><EntidadesPage /></RutaModulo>} />
        <Route path="catalogos" element={<RutaModulo modulo="catalogos"><CatalogosPage /></RutaModulo>} />
        <Route path="configuracion" element={<RutaModulo modulo="configuracion"><ConfiguracionPage /></RutaModulo>} />
        <Route path="correo-envio" element={<RutaModulo modulo="correo"><CorreoPage /></RutaModulo>} />
        <Route path="*" element={<NoEncontradoPage />} />
      </Route>
    </Routes>
  )
}
