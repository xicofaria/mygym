/** `data` is the whole form, for the rules that depend on other fields. */
export type FieldRule = (value: string, data: FormData) => string | null;

// Shape only. The server's stricter check has the final word and answers in the
// form's own error; this one exists so the message is in pt-PT and on the field.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const nameRule = (value: string): string | null =>
  value.trim() ? null : "Introduz o teu nome.";

export const emailRule = (value: string): string | null => {
  if (!value.trim()) return "Introduz o teu email.";
  return EMAIL_SHAPE.test(value.trim())
    ? null
    : "Introduz um email válido, por exemplo tu@exemplo.com.";
};

export const currentPasswordRule = (value: string): string | null =>
  value ? null : "Introduz a tua palavra-passe.";

export const newPasswordRule = (value: string): string | null =>
  value.length >= 8
    ? null
    : "A palavra-passe precisa de pelo menos 8 caracteres.";

/** The word the account deletion asks for; the server checks the same one. */
export const DELETE_WORD = "ELIMINAR";

export const deleteWordRule = (value: string): string | null =>
  value.trim() === DELETE_WORD ? null : `Escreve ${DELETE_WORD} para confirmar.`;

/** Messages of the invalid fields, in the order the rules are declared. */
export function fieldErrors(
  data: FormData,
  rules: Record<string, FieldRule>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [name, rule] of Object.entries(rules)) {
    const message = rule(String(data.get(name) ?? ""), data);
    if (message) errors[name] = message;
  }
  return errors;
}
