import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { hasBackLayer } from './backLayer'

/**
 * Android back button / back swipe inside the app. Once a listener exists the system's default
 * (leave the app) is off, so we decide: close the open dialog, else go to the previous page,
 * else minimise the app from the first page.
 */
export function setupNativeBack() {
  if (!Capacitor.isNativePlatform()) return
  void App.addListener('backButton', ({ canGoBack }) => {
    // going back in history also closes the top dialog (see backLayer)
    if (hasBackLayer() || canGoBack) {
      window.history.back()
      return
    }
    void App.minimizeApp()
  }).catch(() => {
    // an older APK without the plugin: keep the system behaviour
  })
}
