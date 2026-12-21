"use client";

/** Liste déroulante d'un formulaire de filtre GET : le choix applique le filtre aussitôt. */
export function AutoSubmitSelect({
  id,
  name,
  value,
  options,
  placeholder,
}: {
  id: string;
  name: string;
  value?: string;
  options: string[];
  placeholder: string;
}) {
  return (
    <select
      id={id}
      name={name}
      defaultValue={value ?? ""}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="h-9 rounded-md border border-border-input bg-bg px-2 text-base max-lg:h-11"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o} value={o}>{o}</option>
      ))}
    </select>
  );
}
