import Link from "next/link";

/**
 * «Voltar» of the page header. Inside the page it is the phone's own Back, so
 * that both take the same single step and ask the same question.
 */
export function BackAction({ href }: { href: string | null }) {
  return href ? (
    <Link href={href} className="btn-ghost">
      Voltar
    </Link>
  ) : (
    <button
      type="button"
      className="btn-ghost"
      onClick={() => window.history.back()}
    >
      Voltar
    </button>
  );
}
