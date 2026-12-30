/**
 * @typedef {{
 *   IsLocal(): boolean,
 *   OnEvent(prefix: string, options?: { server: "*" }): { Connect(handler: (event: any) => void): unknown },
 * }} SessionEventServer
 */

/**
 * Remote Rune windows may only subscribe to their own server; local windows
 * track sessions from every connected server.
 * @param {SessionEventServer} server
 * @param {(event: any) => void} handler
 * @returns {unknown}
 */
function subscribeSessionEvents(server, handler) {
  const stream = server.IsLocal()
    ? server.OnEvent("session.", { server: "*" })
    : server.OnEvent("session.")
  return stream.Connect(handler)
}

module.exports = { subscribeSessionEvents }
