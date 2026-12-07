/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // Self-contained server bundle, only for the Docker image (the Dockerfile sets
  // BUILD_STANDALONE). Vercel and `next start` use the normal output.
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" } : {}),
};

export default nextConfig;
