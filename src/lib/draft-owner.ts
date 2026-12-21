const DRAFT_OWNER_KEY = "gym-tracker:draft-owner";

/**
 * Whose drafts the public offline page may mention. That page has no session
 * to ask, so it trusts the last answer this browser got from the server: the
 * protected layout stores its account id and the login page, which only renders
 * without a session, clears it.
 */
export function setDraftOwner(
  storage: Pick<Storage, "setItem" | "removeItem">,
  userId: number | null,
) {
  try {
    if (userId === null) storage.removeItem(DRAFT_OWNER_KEY);
    else storage.setItem(DRAFT_OWNER_KEY, String(userId));
  } catch {
    // Storage unavailable: the offline page then lists nothing.
  }
}

export function readDraftOwner(
  storage: Pick<Storage, "getItem">,
): number | null {
  try {
    const raw = storage.getItem(DRAFT_OWNER_KEY) ?? "";
    return /^[1-9]\d*$/.test(raw) ? Number(raw) : null;
  } catch {
    return null;
  }
}
