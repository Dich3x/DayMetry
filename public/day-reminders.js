self.addEventListener('notificationclick', (event) => {
  if (!['daymetry-morning', 'daymetry-evening'].includes(event.notification.tag)) return
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const scope = self.registration.scope
      const app = windows.find((client) => client.url.startsWith(scope))
      return app ? app.focus() : self.clients.openWindow(scope)
    }),
  )
})
