import fs from 'node:fs';
import path from 'node:path';
import { todayLocal } from './ids.ts';
import { redact } from './redact.ts';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug(msg: string, data?: Record<string, unknown>): void;
  info(msg: string, data?: Record<string, unknown>): void;
  warn(msg: string, data?: Record<string, unknown>): void;
  error(msg: string, data?: Record<string, unknown>): void;
}

/**
 * Logger JSONL (uma linha por evento) em `<logDir>/moneyengine-AAAA-MM-DD.log`.
 * Tudo passa por `redact`: segredos e e-mails nunca chegam ao disco.
 */
export function createLogger(component: string, opts: { logDir?: string; stderr?: boolean } = {}): Logger {
  const write = (level: LogLevel, msg: string, data?: Record<string, unknown>) => {
    const line = JSON.stringify(redact({ ts: new Date().toISOString(), level, component, msg, ...data }));
    if (opts.logDir) {
      fs.mkdirSync(opts.logDir, { recursive: true });
      fs.appendFileSync(path.join(opts.logDir, `moneyengine-${todayLocal()}.log`), `${line}\n`);
    }
    if (opts.stderr) process.stderr.write(`${line}\n`);
  };
  return {
    debug: (m, d) => write('debug', m, d),
    info: (m, d) => write('info', m, d),
    warn: (m, d) => write('warn', m, d),
    error: (m, d) => write('error', m, d),
  };
}

export const silentLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} };
