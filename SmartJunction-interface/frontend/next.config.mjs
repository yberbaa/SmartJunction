import { fileURLToPath } from "node:url";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function config(phase) {
  const shared = {
    poweredByHeader: false,
    turbopack: { root: fileURLToPath(new URL("../", import.meta.url)) },
  };

  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      ...shared,
      async rewrites() {
        return [
          { source: "/api/demo", destination: "http://127.0.0.1:8765/api/demo" },
          { source: "/data/:path*", destination: "http://127.0.0.1:8765/data/:path*" },
        ];
      },
    };
  }

  return { ...shared, output: "export" };
}
