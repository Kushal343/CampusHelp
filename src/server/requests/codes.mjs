import { randomInt } from 'node:crypto';
import { fail } from '../validation.mjs';

const maxAttempts = 5;
export function handoffCodes({ get, run }, market = false) {
  const [table, key] = market ? ['market_codes', 'offer'] : ['handoffs', 'request'];
  const lookup = (id) => get(`SELECT * FROM ${table} WHERE ${key}=?`, id);
  function issueCode(id, now) {
    const previous = lookup(id);
    let code;
    do {
      code = String(randomInt(1000, 10000));
    } while (code === previous?.code);
    run(
      `INSERT OR REPLACE INTO ${table}(${key},code,expires) VALUES(?,?,?)`,
      id,
      code,
      now + 15 * 60000,
    );
  }
  function activeCode(id, now) {
    const current = lookup(id);
    return current && current.expires > now && current.failures < maxAttempts ? current : null;
  }
  // Call before the completion transaction so that failed attempts persist.
  function checkCode(id, code, now) {
    const current = activeCode(id, now);
    if (!current) fail('Ask the code holder to generate a new handoff code.', 409);
    if (typeof code !== 'string' || !/^\d{4}$/.test(code)) fail('Enter the four-digit code.');
    if (code !== current.code) {
      run(`UPDATE ${table} SET failures=failures+1 WHERE ${key}=?`, id);
      const left = maxAttempts - current.failures - 1;
      fail(left ? 'Incorrect code. Attempts left: ' + left : 'Code locked. Ask for a new code.');
    }
  }
  return { issueCode, activeCode, checkCode };
}
