import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, 'src', '')
  let proxyTarget = 'http://localhost:8000'
  let proxyPath = '/avance/api/v1'
  try {
    const apiUrl = new URL(env.VITE_API_URL)
    proxyTarget = apiUrl.origin
    proxyPath = apiUrl.pathname.replace(/\/$/, '') || proxyPath
  } catch {
    // Keep the local fallback when VITE_API_URL is absent or invalid.
  }
  const upstreamPath = env.API_PROXY_UPSTREAM_PATH?.replace(/\/$/, '')

  return {
    envDir: 'src',
    plugins: [react()],
    server: {
      proxy: {
        [proxyPath]: {
          target: proxyTarget,
          changeOrigin: true,
          ...(upstreamPath ? { rewrite: (path) => upstreamPath + path.slice(proxyPath.length) } : {}),
        },
      },
    },
  }
})
