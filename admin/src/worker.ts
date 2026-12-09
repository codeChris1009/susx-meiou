/**
 * The Worker's entry module, wired to Access's published keys and to Discord; the routes are in app.ts. workerd
 * takes every export of this module for an entrypoint and refuses to start on one that is not a handler, so nothing
 * else is exported from here
 */
import { remoteKeys } from "./access"
import { createWorker } from "./app"

export default createWorker({
  keys: remoteKeys,
  // A wrapper, not `fetch` itself: called as a method of another object, the Workers runtime's `fetch` throws
  // "Illegal invocation"
  post: (url, init) => fetch(url, init),
})
