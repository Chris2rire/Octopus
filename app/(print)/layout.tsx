/** Pages à imprimer : sans menu ni en-tête de l'application. */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-surface-sunken print:bg-transparent">{children}</div>;
}
