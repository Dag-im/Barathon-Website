import "server-only";
import { connection } from "next/server";

/**
 * Build-time guards for the Docker image build, where no API is reachable.
 * During `next build` a page whose data cannot be read must not be prerendered with a fallback (that would bake an empty
 * sitemap, an empty popular list or the default title into the image). `deferAtBuild` makes the route render on request
 * instead. At request time these helpers do nothing, so a failing API still produces the normal error or fallback.
 */
export async function deferAtBuild(): Promise<void> {
  if (process.env.NEXT_PHASE === "phase-production-build") await connection();
}

/** `.catch` handler: at build the route is deferred, at request time the fallback value is returned. */
export function fallbackAtBuild<T>(value: T): () => Promise<T> {
  return async () => {
    await deferAtBuild();
    return value;
  };
}

/** `.catch` handler: at build the route is deferred, at request time the error is rethrown (never an empty result). */
export async function rethrowAtBuild(error: unknown): Promise<never> {
  await deferAtBuild();
  throw error;
}
