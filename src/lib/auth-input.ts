type FieldRule = (value: string) => string | null;

// Shape only. The server's stricter check has the final word and answers in the
// form's own error; this one exists so the message is in pt-PT and on the field.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const nameRule: FieldRule = (value) =>
  value.trim() ? null : "Introduz o teu nome.";

export const emailRule: FieldRule = (value) => {
  if (!value.trim()) return "Introduz o teu email.";
  return EMAIL_SHAPE.test(value.trim())
    ? null
    : "Introduz um email válido, por exemplo tu@exemplo.com.";
};

export const currentPasswordRule: FieldRule = (value) =>
  value ? null : "Introduz a tua palavra-passe.";

export const newPasswordRule: FieldRule = (value) =>
  value.length >= 8
    ? null
    : "A palavra-passe precisa de pelo menos 8 caracteres.";

/** Messages of the invalid fields, in the order the rules are declared. */
export function fieldErrors(
  data: FormData,
  rules: Record<string, FieldRule>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [name, rule] of Object.entries(rules)) {
    const message = rule(String(data.get(name) ?? ""));
    if (message) errors[name] = message;
  }
  return errors;
}
