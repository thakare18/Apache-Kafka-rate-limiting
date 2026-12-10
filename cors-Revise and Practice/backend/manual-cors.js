// Folder: backend/ contains the API and the response policies it uses.
// This file demonstrates CORS headers directly, before using the cors npm package.
export function manualCors(allowedOrigins) {
  // Return an Express middleware: it runs before a route sends its response.
  return (req, res, next) => {
    // A browser normally supplies Origin for a cross-origin fetch.
    const origin = req.get("Origin");

    // Responses can differ by origin. Tell shared HTTP caches about that difference.
    res.vary("Origin");

    // Exact comparison includes protocol, hostname and port. Do not blindly reflect input.
    if (origin && allowedOrigins.includes(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      // These are permissions for the browser's preflight check.
      res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
      // This makes our custom response header readable through fetch().headers.get().
      res.set("Access-Control-Expose-Headers", "X-Lab-Request-Id");
      // Keep preflight results uncached while learning, so OPTIONS is easy to observe.
      res.set("Access-Control-Max-Age", "0");
    }

    // A preflight only asks permission. It must not run the actual route's operation.
    // With no matching allow-origin header, the browser rejects a disallowed preflight.
    if (req.method === "OPTIONS") return res.sendStatus(204);

    // CORS alone does not reject non-browser callers or prevent a simple request.
    // A separate authentication/authorization policy would enforce application access.
    next();
  };
}
