import Fastify from "fastify";

/** Builds the HTTP boundary. Workflow interpretation intentionally does not live here yet. */
export function buildServer() {
  const app = Fastify({ logger: true });

  app.get("/health", async () => ({ status: "ok" }));

  return app;
}
