import Link from "next/link";
import { SaveQuestion } from "@/components/body-metric-fields";

/** Asked once, before the first request. The details are in the privacy page. */
export function ConsentQuestion({
  text,
  onAgree,
  onCancel,
}: {
  text: string;
  onAgree: () => void;
  onCancel: () => void;
}) {
  return (
    <SaveQuestion text={text}>
      <button type="button" className="btn-primary" onClick={onAgree}>
        Enviar
      </button>
      <button type="button" className="btn-ghost" onClick={onCancel}>
        Cancelar
      </button>
      {/* In another tab: what was written here is not saved anywhere. */}
      <Link
        href="/privacidade"
        target="_blank"
        className="min-w-full py-2 text-center text-sm underline"
      >
        Saber mais
      </Link>
    </SaveQuestion>
  );
}
