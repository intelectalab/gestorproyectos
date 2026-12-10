import {
  Activity, Award, Building2, Calendar, Database, Download, FileCheck, FileSpreadsheet, FileText, FolderKanban, GitFork, Globe, HelpCircle,
  History, Inbox, Layers, LayoutDashboard, LayoutGrid, ListFilter, MessagesSquare, Palette, Paperclip, Search, Shield, ShieldCheck,
  SlidersHorizontal, Star, Trash2, TrendingUp, UserCheck, Users,
} from 'lucide-react'

/**
 * Iconos que usa el manual de autoayuda. Van aparte de utils/iconos.js para no
 * agregarlos a las listas de iconos que se eligen en el menu, roles y portada.
 */
const ICONOS_AYUDA = {
  Activity, Award, Building2, Calendar, Database, Download, FileCheck, FileSpreadsheet, FileText, FolderKanban, GitFork, Globe,
  History, Inbox, Layers, LayoutDashboard, LayoutGrid, ListFilter, MessagesSquare, Palette, Paperclip, Search, Shield, ShieldCheck,
  SlidersHorizontal, Star, Trash2, TrendingUp, UserCheck, Users,
}

export function iconoAyuda(nombre) {
  return ICONOS_AYUDA[nombre] || HelpCircle
}
