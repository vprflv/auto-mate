import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

const localDevOrigins = Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .filter((address) => address.family === "IPv4" && !address.internal)
    .map((address) => address.address);

const nextConfig: NextConfig = {
    allowedDevOrigins: [...new Set(localDevOrigins)],
  outputFileTracingExcludes: {
    '/*': ['./data/catalog/pilot/**/*', './data/catalog/published/**/*', './scripts/__pycache__/**/*', './.local-mail/**/*', './.env*'],
  },
  outputFileTracingIncludes: {
    "/api/catalog/parts/preview": ["./scripts/preview_parts_import.py"],
    "/api/vin/decode": [
      "./scripts/decode_vin.py",
      "./scripts/vin_version_lookup.py",
      "./scripts/vin_decoding_policy.py",
      "./features/catalog/lib/vinDecodingPolicy.json",
      "./features/garage/add/lib/bmwTypeCodes.json",
    ],
  },
};

export default nextConfig;
