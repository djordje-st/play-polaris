import { bindings, defineConfig, exports } from 'cf/config'

// Must match the Worker in Cloudflare, or a deploy creates a second one.
const name = 'play-polaris'

export default defineConfig({
  worker: {
    name,
    compatibilityDate: '2025-09-02',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: 'src/server.ts',
    env: {
      ROOMS: bindings.durableObject({
        worker: name,
        exportName: 'CollaborationRoom',
      }),
    },
    // Must stay "sqlite": the class was created with SQLite storage.
    exports: {
      CollaborationRoom: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
