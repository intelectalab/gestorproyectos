import {
  Award, BadgeCheck, Briefcase, Building2, ClipboardCheck, Crown, Eye, FileBarChart, FileCheck2, FolderKanban, FolderOpen, GraduationCap, Handshake, History, KeyRound,
  Layers, LayoutDashboard, LayoutGrid, ListChecks, Mail, NotebookPen, Settings, ShieldAlert, ShieldCheck, SlidersHorizontal, Tags, Trash2,
  UserCog, Users, Circle,
} from 'lucide-react'

/**
 * Iconos que se pueden guardar por nombre en la base (menu, roles, tarjetas del login).
 * Solo se importan estos para no cargar toda la libreria.
 */
export const ICONOS = {
  Award, BadgeCheck, Briefcase, Building2, ClipboardCheck, Crown, Eye, FileBarChart, FileCheck2, FolderKanban, FolderOpen, GraduationCap, Handshake, History, KeyRound,
  Layers, LayoutDashboard, LayoutGrid, ListChecks, Mail, NotebookPen, Settings, ShieldAlert, ShieldCheck, SlidersHorizontal, Tags, Trash2,
  UserCog, Users,
}

export function iconoPorNombre(nombre) {
  return ICONOS[nombre] || Circle
}
