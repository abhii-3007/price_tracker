import { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { Duplex } from 'node:stream';
import type { Express } from 'express';

export interface InjectedResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  bodyText: string;
  json: <T>() => T;
}

class InMemorySocket extends Duplex {
  public readonly remoteAddress = '127.0.0.1';
  public readonly remotePort = 54321;

  public constructor() {
    super({ autoDestroy: false });
  }

  public override _read(): void {}

  public override _write(
    _chunk: Buffer | string,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    callback();
  }
}

/**
 * Dispatches an HTTP request directly into an Express 5 app instance without binding a TCP port.
 */
export async function injectRequest(
  app: Express,
  options: {
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    url: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<InjectedResponse> {
  const socket = new InMemorySocket();
  const netSocket = socket as unknown as Socket;

  const req = new IncomingMessage(netSocket);
  req.method = options.method;
  req.url = options.url;
  req.headers = {};

  if (options.headers) {
    for (const [key, value] of Object.entries(options.headers)) {
      req.headers[key.toLowerCase()] = value;
    }
  }

  let payloadBuffer: Buffer | null = null;
  if (options.body !== undefined) {
    payloadBuffer = Buffer.from(JSON.stringify(options.body), 'utf8');
    req.headers['content-type'] ??= 'application/json';
    req.headers['content-length'] = String(payloadBuffer.byteLength);
  }

  const res = new ServerResponse(req);
  res.assignSocket(netSocket);

  const chunks: Buffer[] = [];
  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);

  res.write = ((
    chunk: unknown,
    encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
    cb?: (error: Error | null | undefined) => void,
  ): boolean => {
    if (chunk !== undefined && chunk !== null) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    if (typeof encodingOrCb === 'function') {
      return originalWrite(chunk, encodingOrCb);
    }
    if (encodingOrCb !== undefined) {
      return originalWrite(chunk, encodingOrCb, cb);
    }
    return originalWrite(chunk);
  }) as typeof res.write;

  return new Promise<InjectedResponse>((resolve, reject) => {
    let settled = false;
    const finalize = (): void => {
      if (settled) return;
      settled = true;
      const bodyText = Buffer.concat(chunks).toString('utf8');
      resolve({
        status: res.statusCode,
        headers: res.getHeaders() as Record<string, string | string[] | undefined>,
        bodyText,
        json: <T>() => JSON.parse(bodyText) as T,
      });
    };

    res.end = ((
      chunk?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void,
    ): ServerResponse => {
      if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result =
        typeof encodingOrCb === 'function'
          ? originalEnd(chunk, encodingOrCb)
          : encodingOrCb !== undefined
            ? originalEnd(chunk, encodingOrCb, cb)
            : originalEnd(chunk);
      queueMicrotask(finalize);
      return result;
    }) as typeof res.end;

    res.on('finish', finalize);
    res.on('error', reject);

    let pushed = false;
    req._read = (): void => {
      if (pushed) return;
      pushed = true;
      if (payloadBuffer) {
        req.push(payloadBuffer);
      }
      req.push(null);
    };

    app(req, res);
  });
}
