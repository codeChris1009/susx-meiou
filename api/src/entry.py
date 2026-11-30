"""The Worker's entrypoint, and the only module that imports the Workers runtime.

Cloudflare runs this module's top level once at deploy and snapshots the memory; every cold isolate starts from that
snapshot. So the app is built here and primed (meiou.kernel.prime): each route is requested once before the snapshot,
and a cold isolate's first real request finds FastAPI already warm.

`workers.asgi.entrypoint` would also run a full ASGI lifespan startup and shutdown around every request. The app has
no lifespan (everything is built above, before the snapshot), so this entrypoint hands each request straight to the
SDK's `process_request` and keeps the rest of the adapter's behaviour: a response body still streaming when the
handler returns is finished under `wait_until`.

Last, the garbage collector is told to leave the startup heap alone (`gc.freeze`), as Instagram does for its
pre-forked Django workers.
"""

import gc

from workers import WorkerEntrypoint, asgi, wait_until

from meiou.app import PRIMED, create_app
from meiou.kernel.prime import prime

app = create_app()
primed = prime(app, PRIMED)
"""Status of each primed route at deploy; a route that raises while priming fails the deploy, before any visitor"""

# Everything built so far (FastAPI, Pydantic, the routes, what priming warmed) lives as long as the isolate. Freezing
# moves it into the permanent generation, so the garbage collector stops rescanning tens of thousands of objects that
# can never be freed, the pauses that otherwise show as spikes in warm CPU time. No `gc.collect()` first: on this heap
# it added about 0.8 s to building the deploy snapshot, for the little garbage import and priming leave behind.
gc.freeze()


class Default(WorkerEntrypoint):
    async def fetch(self, request: object) -> object:
        response, streaming = await asgi.process_request(app, request, self.env, self.ctx)
        if not streaming.done():
            wait_until(asgi.run_in_background(streaming))
        return response
