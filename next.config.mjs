/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // Self-contained server bundle for the Docker image (Vercel ignores this).
  output: "standalone",
};

export default nextConfig;
