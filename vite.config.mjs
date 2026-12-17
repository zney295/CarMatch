import { defineConfig } from 'vite'
import { levelFiles } from './dev/levels.mjs'

export default defineConfig({
  server: {
    // A save must not trigger Vite's page reload in the middle of the request.
    watch: { ignored: ['**/public/data/levels.json', '**/data/draft.json', '**/data/.levels-*.tmp'] },
  },
  plugins: [
    {
      name: 'local-level-editor',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use(levelFiles(server.config.publicDir))
      },
    },
  ],
})
