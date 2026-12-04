import "reflect-metadata";
import type { Express } from "express";
import { createExpressHandler } from "./app-factory";

let handlerPromise: Promise<Express> | undefined;

export async function handleVercelRequest(
  req: Parameters<Express>[0],
  res: Parameters<Express>[1],
) {
  req.url = req.url.replace(
    /^\/api\/employer\/vacancies(?=\?|$)/,
    "/api/employer-vacancies",
  );
  handlerPromise ??= createExpressHandler();
  const app = await handlerPromise;
  app(req, res);
}
