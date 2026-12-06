import { loadConfig } from '../config.js';
import { renderCodexStatusline } from './render.js';

export const STATUSLINE_URI = 'ui://antigravity-hub/codex-footer';
export const STATE_META_KEY = 'com.openai/codex-statusline-state';
export const STATUSLINE_TOOL = {
  name: 'statusline',
  title: 'Antigravity Hub · Codex HUD',
  description: 'A local Codex footer showing model, Git, context, usage limits and agent state.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  _meta: {
    'openai/ui': { entrypoints: [{ type: 'statusline', resourceUri: STATUSLINE_URI }] },
  },
};

class RpcError extends Error {
  constructor(public code: number, message: string) { super(message); }
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function respond(method: string, params: Record<string, unknown>): unknown {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: '2025-06-18',
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: 'antigravity-hub', version: '0.1.0' },
      };
    case 'ping': return {};
    case 'tools/list': return { tools: [STATUSLINE_TOOL] };
    case 'tools/call':
      if (params.name !== STATUSLINE_TOOL.name) throw new RpcError(-32602, 'Unknown tool');
      return { content: [{ type: 'text', text: `Select this provider in /statusline. Footer resource: ${STATUSLINE_URI}` }] };
    case 'resources/list':
      return { resources: [{ name: 'Codex HUD', uri: STATUSLINE_URI, mimeType: 'application/json' }] };
    case 'resources/templates/list': return { resourceTemplates: [] };
    case 'resources/read': {
      if (params.uri !== STATUSLINE_URI) throw new RpcError(-32602, 'Unknown resource URI');
      const meta = object(params._meta) ? params._meta : {};
      return { contents: [{
        uri: STATUSLINE_URI,
        mimeType: 'application/json',
        text: JSON.stringify(renderCodexStatusline(meta[STATE_META_KEY], loadConfig())),
      }] };
    }
    default: throw new RpcError(-32601, 'Method not found');
  }
}

/** Return no response for notifications. No logging or ANSI output is allowed on stdout. */
export function handleRpcLine(line: string): Record<string, unknown> | null {
  let request: unknown;
  try { request = JSON.parse(line); }
  catch { return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }; }
  if (!object(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string'
    || ('id' in request && request.id !== null && typeof request.id !== 'number' && typeof request.id !== 'string')) {
    return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
  }
  if (!('id' in request)) return null;
  try {
    if (request.params !== undefined && !object(request.params)) throw new RpcError(-32602, 'Invalid parameters');
    return { jsonrpc: '2.0', id: request.id, result: respond(request.method, request.params ?? {}) };
  } catch (error) {
    return {
      jsonrpc: '2.0', id: request.id,
      error: error instanceof RpcError ? { code: error.code, message: error.message }
        : { code: -32603, message: 'Internal error' },
    };
  }
}
