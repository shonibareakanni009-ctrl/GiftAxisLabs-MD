#!/usr/bin/env node
'use strict';

// Diagnostic test harness: emits generated fault-injection-style log output.
// It does not inspect or alter the running bot, network, credentials, databases,
// or application data.

const COLORS = {
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  magenta: '\x1b[35m',
  green: '\x1b[32m',
  reset: '\x1b[0m'
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;

function paint(color, value) {
  return useColor ? color + value + COLORS.reset : value;
}

function timestamp() {
  return new Date().toISOString();
}

const failures = [
  { level: 'ERROR', module: 'DATABASE', code: 'DB_POOL_001', message: 'Connection pool exhausted; acquisition queue exceeded configured capacity.', trace: ['at DatabasePool.acquire (src/database/pool.js:118:21)', 'at async UserRepository.findById (src/repositories/user.js:74:16)', 'at async SessionService.restore (src/services/session.js:203:11)'] },
  { level: 'CRITICAL', module: 'SESSION', code: 'AUTH_STATE_409', message: 'Session state invariant violated: expected ACTIVE, received UNDEFINED.', trace: ['at SessionManager.assertState (src/session/manager.js:91:13)', 'at SessionManager.restore (src/session/manager.js:244:18)', 'at async Bootstrap.initialize (src/core/bootstrap.js:62:7)'] },
  { level: 'ERROR', module: 'SOCKET', code: 'ECONNRESET', message: 'Upstream transport closed the connection before handshake completion.', trace: ['at TCP.onStreamRead (node:internal/stream_base_commons:217:20)', 'at Socket.emit (node:events:530:35)', 'at async SocketTransport.connect (src/network/transport.js:146:9)'] },
  { level: 'WARN', module: 'MEMORY', code: 'HEAP_PRESSURE_87', message: 'Heap allocation pressure above warning threshold; reported usage 87.4%.', trace: ['at MemoryMonitor.sample (src/monitor/memory.js:58:12)', 'at Timeout._onTimeout (src/monitor/memory.js:103:9)'] },
  { level: 'ERROR', module: 'API', code: 'HTTP_503', message: 'Dependency returned 503 Service Unavailable; retry budget nearly exhausted.', trace: ['at settle (node_modules/axios/lib/core/settle.js:19:12)', 'at IncomingMessage.handleStreamEnd (node_modules/axios/lib/adapters/http.js:599:11)', 'at async RemoteClient.request (src/clients/remote.js:88:15)'] },
  { level: 'CRITICAL', module: 'RUNTIME', code: 'PROMISE_UNHANDLED', message: 'Unhandled asynchronous operation rejection detected in worker context.', trace: ['at process.emit (node:events:518:28)', 'at emitUnhandledRejection (node:internal/process/promises:252:13)', 'at throwUnhandledRejectionsMode (node:internal/process/promises:388:19)'] },
  { level: 'ERROR', module: 'CACHE', code: 'CACHE_DECODE_12', message: 'Cache payload failed structural validation: unexpected field boundary.', trace: ['at decodeRecord (src/cache/codec.js:137:24)', 'at CacheStore.read (src/cache/store.js:209:17)', 'at async CommandRegistry.resolve (src/commands/registry.js:81:14)'] },
  { level: 'WARN', module: 'EVENT_LOOP', code: 'LOOP_LAG_4280', message: 'Event-loop latency exceeded simulated threshold (4280ms).', trace: ['at EventLoopMonitor.report (src/monitor/event-loop.js:44:10)', 'at processTimers (node:internal/timers:512:7)'] },
  { level: 'ERROR', module: 'CRYPTO', code: 'PAYLOAD_AUTH_401', message: 'Payload authentication check failed; integrity verification returned false.', trace: ['at Cipher.final (node:internal/crypto/cipher:199:29)', 'at decryptPayload (src/security/crypto.js:113:18)', 'at MessageDecoder.decode (src/messages/decoder.js:67:20)'] },
  { level: 'CRITICAL', module: 'WORKER', code: 'WORKER_TIMEOUT_504', message: 'Worker heartbeat missed deadline; supervisor marked worker UNRESPONSIVE.', trace: ['at WorkerSupervisor.checkHeartbeat (src/workers/supervisor.js:177:15)', 'at WorkerSupervisor.reconcile (src/workers/supervisor.js:231:12)', 'at async Runtime.tick (src/runtime/index.js:96:5)'] },
  { level: 'ERROR', module: 'QUEUE', code: 'QUEUE_RETRY_LIMIT', message: 'Message processing exhausted retry policy; item moved to dead-letter queue.', trace: ['at RetryController.exhaust (src/queue/retry.js:102:19)', 'at QueueConsumer.handleFailure (src/queue/consumer.js:188:14)'] },
  { level: 'WARN', module: 'CONFIG', code: 'CONFIG_SCHEMA_006', message: 'Optional configuration value failed schema validation; fallback selected.', trace: ['at validateConfig (src/config/validate.js:73:11)', 'at loadConfiguration (src/config/index.js:42:16)'] }
];

const recoveryMessages = [
  'Attempting dependency reconnection...',
  'Rebuilding transient session index...',
  'Replaying pending worker heartbeat...',
  'Revalidating runtime configuration...',
  'Checking internal subsystem consistency...'
];

function log(level, module, code, message) {
  const color = level === 'CRITICAL' ? COLORS.red :
    level === 'ERROR' ? COLORS.magenta :
    level === 'WARN' ? COLORS.yellow : COLORS.cyan;

  const prefix = '[' + timestamp() + '] [' + level.padEnd(8) + '] [' + module + '] [' + code + ']';
  console.log(paint(COLORS.gray, prefix) + ' ' + paint(color, message));
}

async function main() {
  console.clear();
  console.log(paint(COLORS.red, [
    '',
    '╔══════════════════════════════════════════════════════════════╗',
    '║                 GIFTAXISLABS :: DEBUG CONSOLE                ║',
    '║           GENERATED DIAGNOSTIC TEST / FAULT INJECTION        ║',
    '╚══════════════════════════════════════════════════════════════╝',
    ''
  ].join('\n')));

  log('INFO', 'BOOT', 'BOOT_001', 'Starting diagnostic display...');
  await delay(450);
  log('INFO', 'RUNTIME', 'INIT_200', 'Loading diagnostic test subsystems...');
  await delay(450);
  log('WARN', 'MONITOR', 'ANOMALY_001', 'Abnormal subsystem response pattern detected.');
  await delay(500);
  log('CRITICAL', 'MONITOR', 'FAULT_CLUSTER_900', 'Multiple subsystem failures detected; entering diagnostic mode.');
  await delay(350);

  for (let index = 0; index < 120; index += 1) {
    const failure = failures[Math.floor(Math.random() * failures.length)];
    log(failure.level, failure.module, failure.code, failure.message);

    if (Math.random() > 0.28) {
      for (const line of failure.trace) {
        console.log(paint(COLORS.gray, '    ' + line));
      }
    }

    if (Math.random() > 0.68) {
      const recovery = recoveryMessages[Math.floor(Math.random() * recoveryMessages.length)];
      log('WARN', 'RECOVERY', 'RECOVERY_ATTEMPT', recovery);
      await delay(160);
      log('ERROR', 'RECOVERY', 'RECOVERY_ABORTED', 'Recovery attempt failed; subsystem remains degraded.');
    }

    await delay(65);
  }

  console.log('');
  log('CRITICAL', 'SHUTDOWN', 'FATAL_999', 'Diagnostic test reached terminal failure state.');
  log('ERROR', 'SUPERVISOR', 'RECOVERY_FAILED', 'Automated recovery unavailable; manual inspection required.');
  console.log(paint(COLORS.yellow, '\n[TEST HARNESS COMPLETE] Generated output only; no live process or data was inspected or changed.\n'));
}

main().catch((error) => {
  console.error('Unexpected error inside the diagnostic test harness:', error);
  process.exitCode = 1;
});
