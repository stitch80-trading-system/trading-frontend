import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces a self-contained .next/standalone build (server + only the
  // node_modules it actually needs) for the Docker image.
  output: 'standalone',
};

export default nextConfig;
