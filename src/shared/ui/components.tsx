import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Search } from "lucide-react";
import { cn } from "@/shared/ui/cn";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
};

export function Button({ className, variant = "primary", size = "md", loading, children, disabled, ...props }: ButtonProps) {
  return (
    <button className={cn("ui-button", `ui-button-${variant}`, `ui-button-${size}`, className)} disabled={disabled || loading} {...props}>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ className, children, ...props }: ButtonProps) {
  return (
    <Button className={cn("ui-icon-button", className)} variant="ghost" size="sm" {...props}>
      {children}
    </Button>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("ui-input", className)} {...props} />;
}

export function SearchInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn("ui-search", className)}>
      <Search size={16} aria-hidden="true" />
      <input {...props} />
    </label>
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn("ui-input", className)} {...props}>{children}</select>;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("ui-input", className)} {...props} />;
}

export function Checkbox({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("ui-checkbox", className)} type="checkbox" {...props} />;
}

export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("ui-badge", className)}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("ui-status", `ui-status-${status.toLowerCase()}`)}>{status}</span>;
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("ui-card", className)}>{children}</section>;
}

export function StatCard({ label, value, hint, icon }: { label: string; value: string | number; hint?: string; icon?: ReactNode }) {
  return (
    <Card className="ui-stat-card">
      <div className="ui-stat-icon">{icon}</div>
      <div>
        <p className="ui-stat-label">{label}</p>
        <strong className="ui-stat-value">{value}</strong>
        {hint ? <p className="ui-stat-hint">{hint}</p> : null}
      </div>
    </Card>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function PageHeader({ title, eyebrow, description, action }: { title: string; eyebrow?: string; description?: string; action?: ReactNode }) {
  return (
    <div className="ui-page-header">
      <div>
        {eyebrow ? <p className="ui-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="ui-page-action">{action}</div> : null}
    </div>
  );
}

export function Tabs({ items, active }: { items: Array<{ label: string; value: string }>; active: string }) {
  return (
    <div className="ui-tabs" role="tablist">
      {items.map((item) => <button aria-selected={item.value === active} key={item.value} role="tab" type="button">{item.label}</button>)}
    </div>
  );
}

export function DropdownMenu({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <details className="ui-dropdown">
      <summary>{label}</summary>
      <div className="ui-dropdown-panel">{children}</div>
    </details>
  );
}

export function Dialog({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ui-dialog" role="dialog" aria-modal="true" aria-label={title}>
      <Card>
        <h2>{title}</h2>
        {children}
      </Card>
    </div>
  );
}

export function Drawer({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="ui-drawer" aria-label={title}>
      <h2>{title}</h2>
      {children}
    </aside>
  );
}

export function Toast({ children }: { children: ReactNode }) {
  return <div className="ui-toast" role="status">{children}</div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("ui-skeleton", className)} aria-hidden="true" />;
}

export function DataTable({ children }: { children: ReactNode }) {
  return <div className="ui-table-wrap"><table className="ui-table">{children}</table></div>;
}

export function AlertCard({ title, children, tone = "neutral" }: { title: string; children: ReactNode; tone?: "neutral" | "warning" | "danger" }) {
  return (
    <Card className={cn("ui-alert", `ui-alert-${tone}`)}>
      <strong>{title}</strong>
      <div>{children}</div>
    </Card>
  );
}
