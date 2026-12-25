// Preloaded into the E2E server (see playwright.config.ts). The screens only offer
// AI when a key is set, so the suite sets a made-up one; this keeps every request
// away from the real providers and lets the routes and the quota run for real.
const HOSTS = new Set(["api.openai.com", "openrouter.ai"]);
const realFetch = globalThis.fetch;

// Valid for machines and for food: nothing recognised, and an explanation longer
// than the one asked for.
const answer = {
  candidates: [],
  suggestion: null,
  barcode: null,
  product: null,
  explanation:
    "Resposta simulada. A fotografia não mostra nada que se reconheça com segurança. " +
    "Esta frase existe apenas para ultrapassar o comprimento pedido ao modelo e por isso " +
    "continua, sem dizer nada de novo, até passar largamente o limite de caracteres do ecrã.",
};

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!HOSTS.has(url.hostname)) return realFetch(input, init);
  return Response.json({
    status: "completed",
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(answer) }],
      },
    ],
  });
};
