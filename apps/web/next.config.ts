import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@tintelix/api", "@tintelix/content", "@tintelix/dsa", "@tintelix/schema", "@tintelix/shell", "@tintelix/sql", "@tintelix/stage", "@tintelix/store", "@tintelix/theme"],
  reactStrictMode: true,
  poweredByHeader: false,
};

export default config;
