#!/usr/bin/env bash
set -euo pipefail

here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
session="$work/inline-demo.jsonl"

node --input-type=module - "$session" "$here/demo-flow.html" <<'JS'
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const timestamp = Date.now();
const date = new Date(timestamp).toISOString();
const text = [
  'PRIMER PÁRRAFO: Redis recibe el evento una sola vez.',
  '',
  '```visual',
  readFileSync(process.argv[3], 'utf8').trim(),
  '```',
  '',
  'SEGUNDO PÁRRAFO: Sofia API y ADX procesan el evento por separado.',
  '',
  '| Consumidor | Rol |',
  '| --- | --- |',
  '| Sofia API | Estado operativo |',
  '| ADX | Análisis |',
].join('\n');

const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const entries = [
  { type: 'session', version: 3, id: randomUUID(), timestamp: date, cwd: process.cwd() },
  {
    type: 'message', id: '00000001', parentId: null, timestamp: date,
    message: { role: 'user', content: 'Prueba local del visual inline.', timestamp },
  },
  {
    type: 'message', id: '00000002', parentId: '00000001', timestamp: date,
    message: {
      role: 'assistant', content: [{ type: 'text', text }], timestamp, stopReason: 'stop',
      api: 'openai-responses', provider: 'openai', model: 'inline-demo',
      usage: { ...usage, totalTokens: 0, cost: { ...usage, total: 0 } },
    },
  },
];

writeFileSync(process.argv[2], entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
JS

pi --no-extensions --no-skills --no-prompt-templates --extension "$here/index.ts" --session "$session"
