"use client";

import * as React from "react";
import { AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/cn";

type FieldCtx = { id: string; describedBy?: string; invalid: boolean; required?: boolean };
const Ctx = React.createContext<FieldCtx | null>(null);
export const useField = () => React.useContext(Ctx);

export interface FieldProps {
  label: string;
  help?: string;
  error?: string;
  required?: boolean;
  className?: string;
  /** Libellé lu par les lecteurs d'écran mais non affiché (lignes d'un tableau de saisie). */
  labelHidden?: boolean;
  children: React.ReactNode;
}

/** Enveloppe : libellé + contrôle + aide + erreur, reliés pour les lecteurs d'écran. */
export function Field({ label, help, error, required, className, labelHidden, children }: FieldProps) {
  const id = React.useId();
  const helpId = help ? `${id}-help` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [helpId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <Ctx.Provider value={{ id, describedBy, invalid: !!error, required }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label htmlFor={id} className={labelHidden ? "sr-only" : "text-base font-medium text-text"}>
          {label}
          {required && (
            <>
              <span aria-hidden className="ml-0.5 text-danger">*</span>
              <span className="sr-only"> (obligatoire)</span>
            </>
          )}
        </label>
        {children}
        {help && !error && (
          <p id={helpId} className="text-sm text-muted">{help}</p>
        )}
        {error && (
          <p id={errId} className="flex items-center gap-1.5 text-sm font-medium text-danger">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </div>
    </Ctx.Provider>
  );
}

export const controlBase =
  "w-full rounded-md border border-border-input bg-bg px-3 text-base text-text placeholder:text-disabled " +
  "transition-colors hover:border-muted focus-visible:border-focus focus-visible:outline-2 focus-visible:outline-offset-0 " +
  "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-disabled disabled:hover:border-border-input " +
  "[&[readonly]]:border-transparent [&[readonly]]:bg-surface [&[readonly]]:hover:border-transparent " +
  "aria-invalid:border-danger aria-invalid:hover:border-danger";

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> {
  size?: "md" | "lg";
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  onClear?: () => void;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, size = "md", prefix, suffix, onClear, id, ...props }, ref) => {
    const f = useField();
    const input = (
      <input
        ref={ref}
        id={id ?? f?.id}
        aria-describedby={f?.describedBy}
        aria-invalid={f?.invalid || undefined}
        required={f?.required}
        className={cn(
          controlBase,
          size === "lg" ? "h-11 text-md" : "h-9 max-lg:h-11 max-lg:text-md",
          props.type === "number" && "tabular text-right",
          prefix && "pl-9",
          (suffix || onClear) && "pr-9",
          className,
        )}
        {...props}
      />
    );
    if (!prefix && !suffix && !onClear) return input;
    return (
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted [&_svg]:size-4">
            {prefix}
          </span>
        )}
        {input}
        {onClear && props.value ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Effacer"
            className="absolute inset-y-0 right-2 my-auto flex size-6 items-center justify-center rounded-sm text-muted hover:bg-surface-sunken"
          >
            <X className="size-4" />
          </button>
        ) : (
          suffix && (
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
              {suffix}
            </span>
          )
        )}
      </div>
    );
  },
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, id, rows = 3, ...props }, ref) => {
    const f = useField();
    return (
      <textarea
        ref={ref}
        id={id ?? f?.id}
        rows={rows}
        aria-describedby={f?.describedBy}
        aria-invalid={f?.invalid || undefined}
        required={f?.required}
        className={cn(controlBase, "min-h-[76px] resize-y py-2 [field-sizing:content] max-h-[260px]", className)}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

/** Liste déroulante native : soumise avec le formulaire, idéale sur tablette (sélecteur du système). */
export const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[]; placeholder?: string }
>(({ className, id, options, placeholder, ...props }, ref) => {
  const f = useField();
  return (
    <div className="relative">
      <select
        ref={ref}
        id={id ?? f?.id}
        aria-describedby={f?.describedBy}
        aria-invalid={f?.invalid || undefined}
        required={f?.required}
        className={cn(controlBase, "h-9 appearance-none pr-9 max-lg:h-11 max-lg:text-md", className)}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
  );
});
NativeSelect.displayName = "NativeSelect";
