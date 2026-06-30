import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Pin the workspace root to this project (a stray parent lockfile can
  // otherwise mis-nest the standalone output). Harmless inside Docker.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
