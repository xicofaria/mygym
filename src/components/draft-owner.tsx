"use client";

import { useEffect } from "react";
import { setDraftOwner } from "@/lib/draft-owner";

/** `null` on the login page: nobody is signed in on this device. */
export function DraftOwner({ userId }: { userId: number | null }) {
  useEffect(() => {
    setDraftOwner(localStorage, userId);
  }, [userId]);
  return null;
}
