import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image autonome pour l'installation locale (Docker / service) : node .next/standalone/server.js
  output: "standalone",
  experimental: {
    // Les fichiers d'import (Excel) passent par une action serveur : 20 Mo au maximum.
    serverActions: { bodySizeLimit: "20mb" },
  },
  // « Articles » s'appelle désormais « Pièces » : les anciens liens et favoris continuent de marcher.
  async redirects() {
    return [
      { source: "/articles", destination: "/pieces", permanent: true },
      { source: "/articles/:path*", destination: "/pieces/:path*", permanent: true },
      // Plus de magasins : un seul stock par site.
      { source: "/parametres/magasins", destination: "/pieces", permanent: false },
    ];
  },
};

export default nextConfig;
