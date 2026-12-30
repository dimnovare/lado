import type { NextConfig } from "next";

// Every page shows one company's own data, so nothing is prerendered or cached between requests.
const SAFE = [{ key: "x-frame-options", value: "SAMEORIGIN" }, { key: "x-content-type-options", value: "nosniff" }, { key: "referrer-policy", value: "strict-origin-when-cross-origin" }, { key: "permissions-policy", value: "camera=(self), microphone=(), geolocation=()" }];
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  // Online only what a page names is packed with it; the practice files and the folder helper are read at run time.
  outputFileTracingIncludes: { "/**": ["./samples/**", "./helper/lado-folder.ps1"] },
  outputFileTracingExcludes: { "/**": ["./.data*/**", "./design/**", "./shots/**", "./docs/**", "./test/**"] },
  // Nobody else's page may show LADO inside itself, and the address of a page (a driver's link, for one) is not told to other sites.
  headers: async () => [{ source: "/((?!paper/).*)", headers: [{ key: "content-security-policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://accounts.google.com; object-src 'none'" }, ...SAFE] }, { source: "/paper/:path*", headers: SAFE }],
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
