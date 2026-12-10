// Folder: frontend/ contains code executed by the browser, not by Node.js.
// fetch() is where the browser applies CORS rules to these cross-origin API requests.
const output = document.querySelector("#output");
const originLabel = document.querySelector("#origin");
const apiInput = document.querySelector("#api-base");
originLabel.textContent = window.location.origin;

// Each named example becomes one request. These options are intentionally easy to edit.
const examples = {
  same: () => ({ url: "/local-data" }),
  missing: (api) => ({ url: `${api}/api/no-cors` }),
  public: (api) => ({ url: `${api}/api/public` }),
  manual: (api) => ({ url: `${api}/api/manual` }),
  library: (api) => ({ url: `${api}/api/library` }),
  json: (api) => ({
    url: `${api}/api/manual`,
    options: {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ learner: "Prathamesh", topic: "CORS" }),
    },
  }),
  badHeader: (api) => ({
    url: `${api}/api/manual`,
    options: { headers: { "X-Not-Allowed": "demo" } },
  }),
  simplePost: (api) => ({
    url: `${api}/api/no-cors`,
    options: {
      method: "POST",
      body: new URLSearchParams({ topic: "CORS" }),
    },
  }),
  opaque: (api) => ({
    url: `${api}/api/no-cors`,
    options: { mode: "no-cors" },
  }),
  login: (api) => ({
    url: `${api}/api/credentials/login`,
    options: { method: "POST", credentials: "include" },
  }),
  me: (api) => ({
    url: `${api}/api/credentials/me`,
    options: { credentials: "include" },
  }),
  omit: (api) => ({
    url: `${api}/api/credentials/me`,
    options: { credentials: "omit" },
  }),
  badCredentials: (api) => ({
    url: `${api}/api/bad-credentials`,
    options: { credentials: "include" },
  }),
  hidden: (api) => ({ url: `${api}/api/hidden-header` }),
};

document.querySelectorAll("[data-example]").forEach((button) => {
  button.addEventListener("click", async () => {
    // Remove a trailing slash so the URL does not accidentally contain two slashes.
    const api = apiInput.value.trim().replace(/\/$/, "");
    const { url, options } = examples[button.dataset.example](api);
    button.disabled = true;
    output.textContent = "Request running...";
    try {
      const response = await fetch(url, options);
      if (response.type === "opaque") {
        // no-cors is not a way to read a protected response: body/headers/status are hidden.
        output.textContent = JSON.stringify(
          { type: "opaque", status: response.status, readableBody: false },
          null,
          2,
        );
        return;
      }
      // HTTP errors such as 401 do not reject fetch(); check response.ok/status too.
      const body = await response.json();
      output.textContent = JSON.stringify(
        {
          status: response.status,
          ok: response.ok,
          type: response.type,
          requestIdVisibleToJavaScript:
            response.headers.get("X-Lab-Request-Id"),
          body,
        },
        null,
        2,
      );
    } catch (error) {
      // JS normally receives a generic network-style error for CORS failures.
      // The browser console and Network tab contain the more specific CORS reason.
      output.textContent = `Browser could not read the response: ${error.message}\n\nCheck DevTools Console and Network. Also check the backend terminal to see whether the request arrived.`;
    } finally {
      // Re-enable the button even after an error or the opaque-response return above.
      button.disabled = false;
    }
  });
});
