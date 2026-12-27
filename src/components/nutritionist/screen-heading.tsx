import type { ReactNode, Ref } from "react";

/** Takes the focus when what it names replaces what was on screen. */
export function ScreenHeading({
  id,
  className = "font-semibold",
  ref,
  children,
}: {
  id: string;
  className?: string;
  ref?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      ref={ref}
      tabIndex={-1}
      className={`${className} scroll-mt-24 outline-none`}
    >
      {children}
    </h2>
  );
}
