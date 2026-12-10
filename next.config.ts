import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
