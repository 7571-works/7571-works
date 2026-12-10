import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = (
  error,
  _request,
  context,
) => {
  // Never log request bodies, wallet addresses, credentials, or URL query strings.
  console.error(
    JSON.stringify({
      event: "request_error",
      route: context.routePath,
      type: context.routeType,
      name: error instanceof Error ? error.name : "UnknownError",
      at: new Date().toISOString(),
    }),
  );
};
