#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { handleRpcLine } from './protocol.js';

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  if (!line.trim()) continue;
  const response = handleRpcLine(line);
  if (response) process.stdout.write(JSON.stringify(response) + '\n');
}
