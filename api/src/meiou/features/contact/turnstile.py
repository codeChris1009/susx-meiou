"""Cloudflare Turnstile: whether a contact form's token came from a person on the site.

The widget on the page issues a token; the API redeems it once with Siteverify, using the secret key, before storing
anything (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). The visitor's IP address is
optional to Siteverify and never sent.
"""

from collections.abc import Mapping

from meiou.kernel.outbound import Outbound

SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
"""Redeems a token; each token is good once, for 300 seconds"""
ACTION = "contact"
"""The action the page's widget names (`data-action`), so a token issued for another form is refused"""


async def verify(outbound: Outbound, secret: str, token: str, hostname: str) -> bool:
    """Whether Siteverify accepts `token` as issued on `hostname` for the contact form.

    A test secret key (local development, staging) answers for `example.com` with no action, and says so in
    `metadata.result_with_testing_key`; such a reply is taken as it is. A real secret key never gives one, so production
    always checks the hostname and the action. Raises `OSError` when Siteverify cannot be reached.
    """
    reply = await outbound.post_json(SITEVERIFY, {"secret": secret, "response": token})
    if not isinstance(reply, Mapping) or reply.get("success") is not True:
        return False
    metadata = reply.get("metadata")
    if isinstance(metadata, Mapping) and metadata.get("result_with_testing_key") is True:
        return True
    return reply.get("hostname") == hostname and reply.get("action") == ACTION
