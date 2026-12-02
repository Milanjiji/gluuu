export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateWebEnv } = await import("@/lib/auth/constants");
    if (process.env.NEXT_PHASE !== "phase-production-build") {
      validateWebEnv();
    }
  }
}
