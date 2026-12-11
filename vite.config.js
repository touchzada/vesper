import { defineConfig } from 'vite'
export default defineConfig({
  server:{proxy:{'/ws':{target:'ws://127.0.0.1:4186', ws:true}}},
  build:{chunkSizeWarningLimit:780,rollupOptions:{output:{manualChunks:{three:['three','three/addons/environments/RoomEnvironment.js'],chess:['chess.js']}}}}
})
