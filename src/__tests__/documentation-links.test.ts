import { execFileSync } from 'child_process';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('documentation links and index', () => {
   it('passes the link and index check', () => {
      const output = execFileSync(
         process.execPath,
         [path.join('scripts', 'check-docs.mjs')],
         { cwd: ROOT, encoding: 'utf8' }
      );

      expect(output).toContain('Documentation check passed');
   });
});
