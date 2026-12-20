import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { supabase } from './supabase'

const KEY = 'kakisha.pushToken'
export const STATUS_KEY = 'kakisha.pushStatus'
const status = (s: string) => {
  try {
    localStorage.setItem(STATUS_KEY, s)
    window.dispatchEvent(new Event('push-status'))
  } catch {
    /* storage unavailable */
  }
}

/** Android app only: asks for permission, then hands this phone's push address to the database. */
export async function registerPush() {
  if (!supabase || !Capacitor.isNativePlatform()) return
  try {
    status('start')
    let perm = await PushNotifications.checkPermissions()
    if (perm.receive.startsWith('prompt')) perm = await PushNotifications.requestPermissions()
    status(`permission: ${perm.receive}`)
    if (perm.receive !== 'granted') return
    await PushNotifications.createChannel({ id: 'reminders', name: 'შეხსენებები', importance: 4 })
    await PushNotifications.removeAllListeners()
    await PushNotifications.addListener('registration', async ({ value }) => {
      localStorage.setItem(KEY, value)
      const { error } = await supabase!.rpc('register_push_token', { p_token: value })
      status(error ? `save failed: ${error.message}` : 'ok')
    })
    await PushNotifications.addListener('registrationError', (e) => status(`firebase error: ${JSON.stringify(e)}`))
    status('waiting for token')
    await PushNotifications.register()
  } catch (e) {
    status(`exception: ${String(e)}`)
  }
}

/** Sign-out: this phone stops receiving the signed-out user's reminders. */
export async function unregisterPush() {
  const token = localStorage.getItem(KEY)
  if (!supabase || !token) return
  localStorage.removeItem(KEY)
  await supabase.rpc('unregister_push_token', { p_token: token })
}
