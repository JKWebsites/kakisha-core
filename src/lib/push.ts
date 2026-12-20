import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { supabase } from './supabase'

const KEY = 'kakisha.pushToken'

/** Android app only: asks for permission, then hands this phone's push address to the database. */
export async function registerPush() {
  if (!supabase || !Capacitor.isNativePlatform()) return
  try {
    let perm = await PushNotifications.checkPermissions()
    if (perm.receive.startsWith('prompt')) perm = await PushNotifications.requestPermissions()
    if (perm.receive !== 'granted') return
    await PushNotifications.createChannel({ id: 'reminders', name: 'შეხსენებები', importance: 4 })
    await PushNotifications.removeAllListeners()
    await PushNotifications.addListener('registration', ({ value }) => {
      localStorage.setItem(KEY, value)
      void supabase?.rpc('register_push_token', { p_token: value })
    })
    await PushNotifications.register()
  } catch (e) {
    console.warn('push registration failed', e)
  }
}

/** Sign-out: this phone stops receiving the signed-out user's reminders. */
export async function unregisterPush() {
  const token = localStorage.getItem(KEY)
  if (!supabase || !token) return
  localStorage.removeItem(KEY)
  await supabase.rpc('unregister_push_token', { p_token: token })
}
