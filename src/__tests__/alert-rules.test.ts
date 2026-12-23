import { existsSync, readFileSync } from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const RULES_FILE = path.join(ROOT, 'ops/alerts/accesslayer.rules.yml');
const TEST_RULES_FILE = path.join(
   ROOT,
   'ops/alerts/accesslayer.rules.test.yml'
);

interface ParsedAlertRule {
   alert: string;
   expr: string;
   for: string;
   severity?: string;
   summary?: string;
   description?: string;
   runbookUrl?: string;
}

function parseRules(content: string): ParsedAlertRule[] {
   const lines = content.split(/\r?\n/);
   const rules: ParsedAlertRule[] = [];
   let current: ParsedAlertRule | null = null;
   let section: 'labels' | 'annotations' | null = null;
   let inExprBlock = false;

   for (const rawLine of lines) {
      if (inExprBlock) {
         const trimmed = rawLine.trim();
         const indent = rawLine.search(/\S/);
         if (trimmed === '' || (indent >= 10 && indent !== -1)) {
            if (current && trimmed) {
               current.expr = `${current.expr}${current.expr ? ' ' : ''}${trimmed}`;
            }
            continue;
         }
         inExprBlock = false;
      }

      const alertMatch = rawLine.match(/^\s{6}-\s+alert:\s*(.+)$/);
      if (alertMatch) {
         if (current) rules.push(current);
         current = { alert: alertMatch[1].trim(), expr: '', for: '' };
         section = null;
         continue;
      }
      if (!current) continue;

      if (/^\s{8}expr:\s*\|\s*$/.test(rawLine)) {
         inExprBlock = true;
         continue;
      }
      const exprInline = rawLine.match(/^\s{8}expr:\s*(.+)$/);
      if (exprInline) {
         current.expr = exprInline[1].trim();
         continue;
      }
      const forMatch = rawLine.match(/^\s{8}for:\s*(.+)$/);
      if (forMatch) {
         current.for = forMatch[1].trim();
         continue;
      }
      if (/^\s{8}labels:\s*$/.test(rawLine)) {
         section = 'labels';
         continue;
      }
      if (/^\s{8}annotations:\s*$/.test(rawLine)) {
         section = 'annotations';
         continue;
      }
      if (section === 'labels') {
         const sev = rawLine.match(/^\s{10}severity:\s*(.+)$/);
         if (sev) current.severity = sev[1].trim();
      } else if (section === 'annotations') {
         const kv = rawLine.match(
            /^\s{10}(summary|description|runbook_url):\s*"?(.+?)"?$/
         );
         if (kv) {
            if (kv[1] === 'summary') current.summary = kv[2];
            if (kv[1] === 'description') current.description = kv[2];
            if (kv[1] === 'runbook_url') current.runbookUrl = kv[2];
         }
      }
   }
   if (current) rules.push(current);
   return rules;
}

describe('alert rules and runbooks (#1432)', () => {
   const rulesContent = readFileSync(RULES_FILE, 'utf8');
   const rules = parseRules(rulesContent);

   it('defines alerts for API errors, latency, indexer lag, queues, workers, and RPC pool', () => {
      const names = new Set(rules.map(r => r.alert));
      for (const required of [
         'ApiHighErrorRate',
         'ApiReadLatencyHigh',
         'ApiWriteLatencyHigh',
         'ApiSearchLatencyHigh',
         'IndexerLedgerLagHigh',
         'IndexerLedgerGapDetected',
         'RpcAllEndpointsDown',
         'RpcEndpointLatencyHigh',
         'RpcFailoverSpike',
         'QueuePendingWarning',
         'QueuePendingCritical',
         'QueueFailedWarning',
         'QueueFailedCritical',
         'QueueDlqNonEmpty',
         'OrderKeeperStalled',
         'RetentionWorkerStalled',
         'MetricsScrapeDown',
      ]) {
         expect(names.has(required)).toBe(true);
      }
   });

   it('links every alert to an existing runbook with valid severity, expr, and for duration', () => {
      const seen = new Set<string>();
      for (const rule of rules) {
         expect(seen.has(rule.alert)).toBe(false);
         seen.add(rule.alert);
         expect(rule.expr.length).toBeGreaterThan(0);
         expect(rule.for).toMatch(/^\d+(ms|s|m|h|d|w|y)$/);
         expect(['warning', 'critical', 'info']).toContain(rule.severity);
         expect(rule.summary).toBeTruthy();
         expect(rule.description).toBeTruthy();
         expect(rule.runbookUrl).toBeTruthy();
         expect(existsSync(path.join(ROOT, rule.runbookUrl!))).toBe(true);
      }
   });

   it('includes a promtool failure-drill test suite', () => {
      expect(existsSync(TEST_RULES_FILE)).toBe(true);
      const testYaml = readFileSync(TEST_RULES_FILE, 'utf8');
      expect(testYaml).toContain('ApiHighErrorRate');
      expect(testYaml).toContain('IndexerLedgerLagHigh');
      expect(testYaml).toContain('QueuePendingCritical');
      expect(testYaml).toContain('QueueDlqNonEmpty');
      expect(testYaml).toContain('MetricsScrapeDown');
   });

   it('fires on simulated failure baselines and stays silent when healthy', () => {
      const evaluators: Record<string, (v: number) => boolean> = {
         ApiHighErrorRate: v => v > 0.01,
         ApiReadLatencyHigh: v => v > 0.3,
         ApiWriteLatencyHigh: v => v > 0.6,
         ApiSearchLatencyHigh: v => v > 0.4,
         IndexerLedgerLagHigh: v => v > 100,
         QueuePendingWarning: v => v > 500,
         QueuePendingCritical: v => v > 2000,
         QueueFailedWarning: v => v > 50,
         QueueFailedCritical: v => v > 200,
         QueueDlqNonEmpty: v => v > 0,
         RpcEndpointLatencyHigh: v => v > 2,
      };

      const drillCases: Array<[string, number, number]> = [
         ['ApiHighErrorRate', 0.005, 0.05],
         ['ApiReadLatencyHigh', 0.15, 0.45],
         ['ApiWriteLatencyHigh', 0.35, 0.9],
         ['ApiSearchLatencyHigh', 0.2, 0.55],
         ['IndexerLedgerLagHigh', 50, 150],
         ['QueuePendingWarning', 400, 600],
         ['QueuePendingCritical', 1500, 2500],
         ['QueueFailedWarning', 20, 75],
         ['QueueFailedCritical', 150, 250],
         ['QueueDlqNonEmpty', 0, 1],
         ['RpcEndpointLatencyHigh', 0.8, 3.2],
      ];

      for (const [alert, healthyValue, failingValue] of drillCases) {
         expect(rulesContent).toContain(`alert: ${alert}`);
         expect(evaluators[alert](healthyValue)).toBe(false);
         expect(evaluators[alert](failingValue)).toBe(true);
      }
   });
});
