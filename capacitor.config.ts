import type { CapacitorConfig } from '@capacitor/cli'

// The app is a thin native shell around the live site, so web changes
// reach the phone as soon as Netlify deploys them (no new APK needed).
const config: CapacitorConfig = {
  appId: 'ge.kakisha.core',
  appName: 'Kakisha Core',
  webDir: 'dist',
  server: {
    // Set CAP_SERVER_URL to build a test APK against another deploy (e.g. develop).
    url: process.env.CAP_SERVER_URL ?? 'https://kakisha-core.netlify.app',
    // Local page shown (from webDir) when the site cannot be reached.
    errorPath: 'offline.html',
  },
  android: {
    // Debug builds could be inspected from chrome://inspect; keep it off.
    webContentsDebuggingEnabled: false,
  },
}

export default config
