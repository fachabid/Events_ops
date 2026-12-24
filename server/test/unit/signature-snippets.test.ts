import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SIGNATURE_SNIPPETS } from '../../../dashboard/utils/signatureSnippets.js';
import { signWebhookPayload } from '../../src/services/signer.js';

const SECRET = 'whsec_exemple_1234567890';
const BODY = JSON.stringify({ commande: 1042, client: 'Zoé' });
const now = Math.floor(Date.now() / 1000);
const valid = signWebhookPayload(SECRET, BODY, now).headerValue;
const expired = signWebhookPayload(SECRET, BODY, now - 3600).headerValue;
const forged = signWebhookPayload('un_autre_secret_123456', BODY, now).headerValue;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventops-snippets-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const available = (cmd: string, arg: string) => spawnSync(cmd, [arg]).status === 0;

/** Exécute l'exemple avec le corps, l'en-tête et le secret en arguments ; il doit écrire OK ou KO. */
function run(file: string, source: string, command: string, args: string[] = []): (header: string) => string {
  fs.writeFileSync(path.join(dir, file), source);
  return (header) => {
    const res = spawnSync(command, [...args, path.join(dir, file), BODY, header, SECRET], { encoding: 'utf8', env: { ...process.env, GO111MODULE: 'off' } });
    expect(res.stderr).toBe('');
    return res.stdout.trim();
  };
}

function check(verify: (header: string) => string) {
  expect(verify(valid)).toBe('OK');
  expect(verify(expired)).toBe('KO');
  expect(verify(forged)).toBe('KO');
  expect(verify('')).toBe('KO');
}

describe('Exemples de vérification affichés dans la console', () => {
  it('Node.js', () => {
    check(run('v.cjs', `${SIGNATURE_SNIPPETS.node}\nconst [b, h, s] = process.argv.slice(2);\nconsole.log(verifyEventOpsSignature(Buffer.from(b), h, s) ? 'OK' : 'KO');`, process.execPath));
  });

  it.skipIf(!available('python3', '--version'))('Python', () => {
    check(run('v.py', `${SIGNATURE_SNIPPETS.python}\n\nimport sys\nprint("OK" if verify_eventops_signature(sys.argv[1].encode(), sys.argv[2], sys.argv[3]) else "KO")\n`, 'python3'));
  });

  it.skipIf(!available('php', '--version'))('PHP', () => {
    check(run('v.php', `${SIGNATURE_SNIPPETS.php}\necho verifyEventOpsSignature($argv[1], $argv[2], $argv[3]) ? 'OK' : 'KO';`, 'php'));
  });

  it.skipIf(!available('go', 'version'))('Go', { timeout: 60000 }, () => {
    const source = SIGNATURE_SNIPPETS.go.replace('import (', 'import (\n\t"fmt"\n\t"os"') +
      '\n\nfunc main() {\n\tif VerifyEventOpsSignature([]byte(os.Args[1]), os.Args[2], os.Args[3]) {\n\t\tfmt.Println("OK")\n\t} else {\n\t\tfmt.Println("KO")\n\t}\n}\n';
    check(run('v.go', source, 'go', ['run']));
  });
});
