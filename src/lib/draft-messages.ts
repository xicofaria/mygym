/**
 * Wording shared by the forms that keep a local draft (workout, body metric).
 * The offline message has to say whether the draft survived, which is why
 * those forms do not use `useAction`'s single fallback.
 */
export function offlineDraftMessage(saved: boolean): string {
  return saved
    ? "Sem ligação ao servidor. O rascunho ficou guardado neste dispositivo."
    : "Sem ligação ao servidor. Não foi possível guardar o rascunho neste dispositivo. Mantém este formulário aberto e tenta novamente.";
}

export const DRAFT_NOT_KEPT_ON_LEAVE =
  "Não foi possível guardar o rascunho. Mantém o formulário aberto ou escolhe descartar alterações.";

export const DRAFT_RESTORED = "Recuperámos o rascunho guardado neste dispositivo.";
