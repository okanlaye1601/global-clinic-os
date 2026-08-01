"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Bell,
  CalendarDays,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  Settings,
  Stethoscope,
  Users,
  Banknote,
  BarChart3,
  ArrowRight,
  LogOut,
  UserRound,
  Bot,
  MessageSquare
} from "lucide-react";
import { logoutAction } from "@/modules/identity/api/actions";
import { switchTenantAction } from "@/modules/tenancy/api/actions";
import { CopilotLauncher, type CopilotShellData } from "@/modules/ai/presentation/copilot-ui";
import type { AuthenticatedSession } from "@/shared/auth/session";
import { Button, DropdownMenu, IconButton, SearchInput } from "@/shared/ui/components";
import { cn } from "@/shared/ui/cn";

type TenantItem = {
  id: string;
  clinicId: string;
  clinic: { name: string };
  organization: { name: string };
  role: { code: string };
};

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/schedule", label: "Agenda", icon: CalendarDays },
  { href: "/patients", label: "Pacientes", icon: Users },
  { href: "/cash", label: "Caja", icon: Banknote },
  { href: "/audit", label: "Reportes", icon: BarChart3 },
  { href: "/clinics", label: "Configuracion", icon: Settings }
];

const superAdminLinks = [
  ...links.slice(0, 4),
  { href: "/ai-settings", label: "IA", icon: Bot },
  ...links.slice(4)
];

export function AppShell({
  children,
  copilot,
  session,
  tenants,
  activeTenant
}: {
  children: React.ReactNode;
  copilot?: CopilotShellData;
  session: AuthenticatedSession;
  tenants: TenantItem[];
  activeTenant?: TenantItem;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");
  const navigationLinks = session.roleCode === "SUPER_ADMIN" ? superAdminLinks : links;

  function showFeedbackMessage() {
    setFeedbackVisible(true);
    window.setTimeout(() => setFeedbackVisible(false), 3200);
  }

  function runGlobalSearch() {
    const query = globalQuery.trim();
    router.push(query ? `/patients?q=${encodeURIComponent(query)}` : "/patients");
  }

  return (
    <div className={cn("app-shell", collapsed && "app-shell-collapsed")}>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark">GC</span>
          {!collapsed ? (
            <div className="brand-copy">
              <strong>Global Clinic OS <span className="beta-badge">Beta</span></strong>
              <span className="muted">Clinica conectada</span>
            </div>
          ) : null}
        </div>

        <nav className="sidebar-nav" aria-label="Navegacion principal">
          {navigationLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link className="sidebar-link" href={link.href} key={link.href} title={collapsed ? link.label : undefined}>
                <Icon size={18} aria-hidden="true" />
                {!collapsed ? <span>{link.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          {!collapsed ? (
            <div>
              <p className="muted" style={{ marginBottom: 4 }}>Clinica activa</p>
              <strong>{activeTenant?.clinic.name}</strong>
              <p className="muted" style={{ marginBottom: 0 }}>{activeTenant?.organization.name}</p>
            </div>
          ) : null}
          <button className="feedback-button" onClick={showFeedbackMessage} title="Enviar comentarios" type="button">
            <MessageSquare size={16} aria-hidden="true" />
            {!collapsed ? <span>Enviar comentarios</span> : null}
          </button>
          <div className="sidebar-user">
            <span className="avatar">{session.name.slice(0, 1).toUpperCase()}</span>
            {!collapsed ? (
              <div>
                <strong>{session.name}</strong>
                <span className="muted">{session.roleCode}</span>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <IconButton aria-label="Alternar sidebar" onClick={() => setCollapsed((value) => !value)} type="button">
              {collapsed ? <Menu size={18} /> : <PanelLeftClose size={18} />}
            </IconButton>
            <form action="/patients" className="topbar-search-form" onSubmit={(event) => {
              event.preventDefault();
              runGlobalSearch();
            }}>
              <SearchInput aria-label="Busqueda universal" name="q" onChange={(event) => setGlobalQuery(event.target.value)} placeholder="Buscar paciente, cita o documento" value={globalQuery} />
            </form>
          </div>

          <div className="topbar-right">
            <Button onClick={runGlobalSearch} variant="secondary" type="button">
              Continuar <ArrowRight size={16} aria-hidden="true" />
            </Button>
            <IconButton aria-label="Notificaciones" type="button">
              <Bell size={18} />
            </IconButton>
            {tenants.length > 1 ? (
              <form action={switchTenantAction} style={{ alignItems: "center", display: "flex", gap: 8 }}>
                <select aria-label="Clinica activa" name="clinicId" defaultValue={activeTenant?.clinicId}>
                  {tenants.map((item) => <option key={item.id} value={item.clinicId}>{item.clinic.name}</option>)}
                </select>
                <Button variant="secondary" type="submit">Cambiar</Button>
              </form>
            ) : null}
            <DropdownMenu label={<span className="avatar" aria-label="Menu de usuario"><UserRound size={17} /></span>}>
              <div className="grid" style={{ gap: 8 }}>
                <Link className="sidebar-link" href="/profile"><UserRound size={16} /> Perfil</Link>
                <Link className="sidebar-link" href="/roles"><Stethoscope size={16} /> Roles</Link>
                <Link className="sidebar-link" href="/users"><Users size={16} /> Usuarios</Link>
                <form action={logoutAction}>
                  <button className="sidebar-link" type="submit"><LogOut size={16} /> Salir</button>
                </form>
              </div>
            </DropdownMenu>
          </div>
        </header>
        <section className="content">{children}</section>
      </main>
      {copilot ? <CopilotLauncher data={copilot} userRole={session.roleCode} /> : null}
      {feedbackVisible ? (
        <div className="beta-feedback-toast" role="status">
          Gracias por probar Global Clinic OS.
        </div>
      ) : null}
    </div>
  );
}
