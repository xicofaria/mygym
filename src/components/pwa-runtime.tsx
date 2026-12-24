"use client";

import { useEffect, useRef, useState } from "react";

type ConnectionStatus = "online" | "offline";

export function PwaRuntime() {
  const [connection, setConnection] = useState<ConnectionStatus>("online");
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [deferred, setDeferred] = useState(false);
  const [updateNotice, setUpdateNotice] = useState("");
  const waiting = useRef<ServiceWorker | null>(null);
  const reloadRequested = useRef(false);

  useEffect(() => {
    const updateConnection = () => {
      setConnection(navigator.onLine ? "online" : "offline");
    };

    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);

    if (!("serviceWorker" in navigator)) {
      return () => {
        window.removeEventListener("online", updateConnection);
        window.removeEventListener("offline", updateConnection);
      };
    }

    let hadController = Boolean(navigator.serviceWorker.controller);
    const onControllerChange = () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      waiting.current = null;
      // Another tab may activate the worker. It must not reload this tab.
      if (reloadRequested.current) {
        reloadRequested.current = false;
        window.location.reload();
      }
      else setUpdateAvailable(true);
    };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );

    let disposed = false;
    void navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        if (disposed) return;

        const offerWhenInstalled = (worker: ServiceWorker | null) => {
          worker?.addEventListener("statechange", () => {
            if (
              !disposed && worker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              waiting.current = worker;
              setUpdateAvailable(true);
            }
          });
        };

        if (registration.waiting) {
          waiting.current = registration.waiting;
          setUpdateAvailable(true);
        }
        offerWhenInstalled(registration.installing);
        registration.addEventListener("updatefound", () => {
          if (!disposed) offerWhenInstalled(registration.installing);
        });
      })
      .catch(() => {
        // Offline support is progressive enhancement; registration failures
        // must not stop the authenticated application from working normally.
      });

    return () => {
      disposed = true;
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
    };
  }, []);

  return (
    <>
    {updateAvailable && (
      // In the flow of the page, above the header: floating, it covered the
      // button that saves the workout or the navigation.
      <section aria-label="Atualização da aplicação" className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2">
        <div className="min-w-0 flex-[1_1_10rem]">
          <p role="status" className="text-sm font-semibold">Atualização disponível</p>
          {!deferred && <p className="text-xs">Guarda primeiro o que estás a registar.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={() => {
            if (document.querySelector('[aria-busy="true"]')) {
              setUpdateNotice("Aguarda que a operação em curso termine antes de atualizar.");
              return;
            }
            setUpdateNotice("");
            if (!window.confirm("Atualizar e recarregar a página? Guarda primeiro as alterações; os dados sem rascunho podem perder-se.")) return;
            if (waiting.current?.state === "installed") {
              reloadRequested.current = true;
              waiting.current.postMessage({ type: "SKIP_WAITING" });
            } else window.location.reload();
          }}>Atualizar agora</button>
          {!deferred && <button type="button" className="btn-ghost" onClick={() => setDeferred(true)}>Mais tarde</button>}
        </div>
        {updateNotice && <p role="alert" className="w-full text-xs">{updateNotice}</p>}
      </section>
    )}
    {connection === "offline" && <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 max-w-[calc(100vw-1.5rem)] rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow-sm dark:bg-amber-950 dark:text-amber-100"
      role="status"
    >
      Sem ligação ao servidor.
    </div>}
    </>
  );
}
