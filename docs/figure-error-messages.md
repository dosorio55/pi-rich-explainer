# Figure error messages

Keep the rest of the answer readable when a figure fails. Distinguish invalid diagram input from a diagram that passed validation but could not render. For invalid input, show a short, actionable reason when available, such as “arrow points to an unknown node” or “sequence has more than eight messages.” Use a generic fallback when the cause is unknown, and don’t echo raw input or internal browser errors into the chat.

[`visual-source.mjs`](../visual-source.mjs) provides fixed messages for common validation failures. [`index.ts`](../index.ts) displays those messages without exposing internal errors. There are no automatic retries or extra model calls.
