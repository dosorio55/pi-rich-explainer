# Future idea: explain flow styles to the model

The model already gets the supported flow flags in [`visual-guidance.txt`](../visual-guidance.txt). Keep that guidance as-is unless real answers show that the model misses or misuses a style.

If needed, add a short legend: `key` highlights a node, `hot` highlights a path, `async` dashes an asynchronous arrow, `gone` marks a retired route with a red dashed arrow and ×, and `new` gives a new node a green dashed border. Two edges in opposite directions are drawn side by side automatically. No new tags or renderer changes are needed. Keep the gallery out of the system prompt.
