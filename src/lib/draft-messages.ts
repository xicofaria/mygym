import { failureMessage } from "./action-failure";

/**
 * Wording shared by the forms that keep a local draft (workout, body metric).
 * The failure message has to say whether the draft survived, which is only
 * known after the failure, so those forms do not use `useAction`.
 */
export function draftFailureMessage(cause: unknown, saved: boolean): string {
  return failureMessage(
    cause,
    saved
      ? "O rascunho ficou guardado neste dispositivo."
      : "O rascunho não ficou guardado neste dispositivo. Mantém este formulário aberto e tenta novamente.",
  );
}

export const DRAFT_NOT_KEPT_ON_LEAVE =
  "Não foi possível guardar o rascunho. Mantém o formulário aberto ou escolhe descartar alterações.";

export const DRAFT_RESTORED = "Recuperámos o rascunho guardado neste dispositivo.";
