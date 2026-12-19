'use strict';

const { fork } = require('node:child_process');

function recognize(buffer, timeout = 10000, signal) {
  return new Promise((resolve, reject) => {
    const child = fork(require.resolve('./image.worker'), [], {
      serialization: 'advanced', silent: true, windowsHide: true, execArgv: ['--max-old-space-size=192'],
      env: { SystemRoot: process.env.SystemRoot, PATH: process.env.PATH, VIPS_CONCURRENCY: '1' },
    });
    child.stdout.resume();
    child.stderr.resume();
    let output, failure;
    const cancel = () => {
      failure = 'ABORTED';
      child.kill('SIGKILL');
    };
    signal?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => {
      failure = 'TIMEOUT';
      child.kill('SIGKILL');
    }, timeout);
    child.once('message', message => { output = message; });
    child.once('error', () => { failure = 'UNAVAILABLE'; });
    child.once('close', () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (!failure && output) return resolve(output);
      reject(Object.assign(new Error('Recognition failed'), { code: failure || 'UNAVAILABLE' }));
    });
    if (signal?.aborted) return cancel();
    child.send(buffer, err => {
      if (err) child.kill('SIGKILL');
    });
  });
}

module.exports = { recognize };
