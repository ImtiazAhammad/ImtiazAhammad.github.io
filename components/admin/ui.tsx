"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Tone = "primary" | "secondary" | "danger" | "ghost";

const TONES: Record<Tone, string> = {
  primary: "bg-[#0281e0] text-white hover:bg-[#0270c4] disabled:bg-[#0281e0]/50",
  secondary: "bg-white text-gray-800 border border-gray-200 hover:bg-gray-50 disabled:text-gray-400",
  danger: "bg-white text-red-600 border border-red-200 hover:bg-red-50 disabled:text-red-300",
  ghost: "text-gray-600 hover:bg-gray-100 hover:text-gray-900 disabled:text-gray-300",
};

export function Button({
  tone = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: "sm" | "md" }) {
  const sizing = size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm";
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition-[background-color,color,scale] duration-150 ease-out-strong active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 ${sizing} ${TONES[tone]} ${className}`}
    />
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl border border-gray-200/80 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ${className}`}>{children}</div>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">{title}</h1>
        {description && <p className="text-sm text-gray-500 mt-1 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export type NoticeTone = "info" | "success" | "error" | "warning";

const NOTICE: Record<NoticeTone, string> = {
  info: "bg-blue-50 text-blue-800 border-blue-100",
  success: "bg-emerald-50 text-emerald-800 border-emerald-100",
  error: "bg-red-50 text-red-700 border-red-100",
  warning: "bg-amber-50 text-amber-800 border-amber-100",
};

export function Notice({ tone = "info", children }: { tone?: NoticeTone; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${NOTICE[tone]}`}>
      {children}
    </div>
  );
}

export function Badge({ tone, children }: { tone: "green" | "blue" | "amber" | "red" | "gray"; children: ReactNode }) {
  const colors = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
    blue: "bg-blue-50 text-blue-700 ring-blue-600/15",
    amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
    red: "bg-red-50 text-red-700 ring-red-600/15",
    gray: "bg-gray-100 text-gray-600 ring-gray-500/15",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${colors}`}>{children}</span>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 text-sm text-gray-500 py-8 justify-center">
      <span className="w-4 h-4 rounded-full border-2 border-gray-300 border-t-[#0281e0] animate-spin" aria-hidden="true" />
      {label}…
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={checked ? "Visible on the site" : "Hidden from the site"}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ${checked ? "bg-[#0281e0]" : "bg-gray-300"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ease-out-strong ${checked ? "translate-x-5" : "translate-x-0"}`}
      />
    </button>
  );
}
