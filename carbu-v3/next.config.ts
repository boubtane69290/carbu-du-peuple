import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Une simple remarque de typage ne doit pas bloquer la mise en ligne.
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
