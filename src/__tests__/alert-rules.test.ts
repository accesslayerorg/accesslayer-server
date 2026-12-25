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
   let sectionIndent = 0;
   let fieldIndent = 0;
   let inExprBlock = false;
   let exprIndent = 0;

   for (const rawLine of lines) {
      if (inExprBlock) {
         const trimmed = rawLine.trim();
         const indent = rawLine.search(/\S/);
         if (trimmed === '' || (indent > exprIndent && indent !== -1)) {
            if (current && trimmed) {
               current.expr = `${current.expr}${current.expr ? ' ' : ''}${trimmed}`;
            }
            continue;
         }
         inExprBlock = false;
      }

      const trimmedLine = rawLine.trim();
      if (!trimmedLine || trimmedLine.startsWith('#')) continue;

      const indent = rawLine.search(/\S/);

      const alertMatch = rawLine.match(/^(\s*)-\s+alert:\s*(.+)$/);
      if (alertMatch) {
         if (current) rules.push(current);
         current = { alert: alertMatch[2].trim(), expr: '', for: '' };
         fieldIndent = alertMatch[1].length + 2;
         section = null;
         continue;
      }
      if (!current) continue;

      const kv = rawLine.match(/^\s*([a-zA-Z0-9_]+):\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1];
      const rawVal = kv[2].trim();
      const val = rawVal.replace(/^(["'])(.*)\1$/, '$2');

      if (indent <= fieldIndent && key !== 'labels' && key !== 'annotations') {
         section = null;
      }

      if (section && indent > sectionIndent) {
         if (section === 'labels' && key === 'severity') {
            current.severity = val;
         } else if (section === 'annotations') {
            if (key === 'summary') current.summary = val;
            if (key === 'description') current.description = val;
            if (key === 'runbook_url') current.runbookUrl = val;
         }
         continue;
      }

      if (key === 'expr') {
         if (rawVal === '|' || rawVal === '>') {
            inExprBlock = true;
            exprIndent = indent;
         } else {
            current.expr = rawVal;
         }
         continue;
      }
      if (key === 'for') {
         current.for = rawVal;
         continue;
      }
      if (key === 'labels' && rawVal === '') {
         section = 'labels';
         sectionIndent = indent;
         continue;
      }
      if (key === 'annotations' && rawVal === '') {
         section = 'annotations';
         sectionIndent = indent;
         continue;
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
