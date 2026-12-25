#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RULES_PATH = path.join(ROOT, 'ops', 'alerts', 'accesslayer.rules.yml');
const TEST_RULES_PATH = path.join(
   ROOT,
   'ops',
   'alerts',
   'accesslayer.rules.test.yml'
);

const DURATION_RE = /^\d+(ms|s|m|h|d|w|y)$/;
const ALERT_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const VALID_SEVERITIES = new Set(['warning', 'critical', 'info']);

/**
 * Minimal parser for the Prometheus rules YAML subset used in this repo.
 * Time: O(L) where L is the number of lines; Space: O(R) for parsed rules.
 */
export function parseAlertRulesYaml(content) {
   const lines = content.split(/\r?\n/);
   const rules = [];
   let current = null;
   let section = null;
   let sectionIndent = 0;
   let fieldIndent = 0;
   let inExprBlock = false;
   let exprIndent = 0;

   for (const rawLine of lines) {
      if (inExprBlock) {
         const trimmed = rawLine.trim();
         const indent = rawLine.search(/\S/);
         if (trimmed === '' || (indent > exprIndent && indent !== -1)) {
            current.expr = `${current.expr}${current.expr ? '\n' : ''}${trimmed}`;
            continue;
         }
         inExprBlock = false;
      }

      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      const indent = rawLine.search(/\S/);

      const alertMatch = rawLine.match(/^(\s*)-\s+alert:\s*(.+)$/);
      if (alertMatch) {
         if (current) rules.push(current);
         current = {
            alert: alertMatch[2].trim(),
            expr: '',
            for: '',
            labels: {},
            annotations: {},
         };
         fieldIndent = alertMatch[1].length + 2;
         section = null;
         continue;
      }

      if (!current) continue;

      const kvMatch = rawLine.match(/^\s*([a-zA-Z0-9_]+):\s*(.*)$/);
      if (!kvMatch) continue;

      const key = kvMatch[1];
      const val = kvMatch[2].trim();

      if (indent <= fieldIndent && key !== 'labels' && key !== 'annotations') {
         section = null;
      }

      if (section && indent > sectionIndent) {
         current[section][key] = val.replace(/^(["'])(.*)\1$/, '$2');
         continue;
      }

      if (key === 'expr') {
         if (val === '|' || val === '>') {
            inExprBlock = true;
            exprIndent = indent;
         } else {
            current.expr = val;
         }
         continue;
      }

      if (key === 'for') {
         current.for = val;
         continue;
      }

      if (key === 'labels' && val === '') {
         section = 'labels';
         sectionIndent = indent;
         continue;
      }

      if (key === 'annotations' && val === '') {
         section = 'annotations';
         sectionIndent = indent;
         continue;
      }
   }

   if (current) rules.push(current);
   return rules;
}

export function validateAlertRulesFile(rulesPath = RULES_PATH, root = ROOT) {
   const errors = [];
   if (!existsSync(rulesPath)) {
      return {
         ok: false,
         rules: [],
         errors: [`Missing rules file: ${rulesPath}`],
      };
   }

   const content = readFileSync(rulesPath, 'utf8');
   const rules = parseAlertRulesYaml(content);

   if (rules.length === 0) {
      errors.push('No alert rules found in rules file');
   }

   const seen = new Set();
   for (const rule of rules) {
      const id = rule.alert || '<unnamed>';
      if (!ALERT_NAME_RE.test(rule.alert)) {
         errors.push(`Invalid alert name: ${id}`);
      }
      if (seen.has(rule.alert)) {
         errors.push(`Duplicate alert name: ${id}`);
      }
      seen.add(rule.alert);

      if (!rule.expr || !rule.expr.trim()) {
         errors.push(`Alert ${id} is missing expr`);
      }
      if (!DURATION_RE.test(rule.for)) {
         errors.push(
            `Alert ${id} has missing or invalid "for" duration: "${rule.for}"`
         );
      }
      if (!VALID_SEVERITIES.has(rule.labels.severity)) {
         errors.push(
            `Alert ${id} has invalid severity: "${rule.labels.severity}"`
         );
      }
      if (!rule.annotations.summary) {
         errors.push(`Alert ${id} is missing annotations.summary`);
      }
      if (!rule.annotations.description) {
         errors.push(`Alert ${id} is missing annotations.description`);
      }
      const runbookUrl = rule.annotations.runbook_url;
      if (!runbookUrl) {
         errors.push(`Alert ${id} is missing annotations.runbook_url`);
      } else if (!/^https?:\/\//.test(runbookUrl)) {
         const resolved = path.resolve(root, runbookUrl);
         if (!existsSync(resolved)) {
            errors.push(`Alert ${id} links to missing runbook: ${runbookUrl}`);
         }
      }
   }

   return { ok: errors.length === 0, rules, errors };
}

function tryPromtool() {
   try {
      execFileSync('promtool', ['check', 'rules', RULES_PATH], {
         stdio: 'inherit',
      });
      if (existsSync(TEST_RULES_PATH)) {
         execFileSync('promtool', ['test', 'rules', TEST_RULES_PATH], {
            stdio: 'inherit',
         });
      }
      return true;
   } catch (err) {
      if (err && err.code === 'ENOENT') {
         return false;
      }
      throw err;
   }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
   const result = validateAlertRulesFile();
   if (!result.ok) {
      for (const error of result.errors) {
         console.error(`ERROR: ${error}`);
      }
      process.exit(1);
   }
   const promtoolRan = tryPromtool();
   console.log(
      `Validated ${result.rules.length} alert rules and runbook links` +
         (promtoolRan
            ? ' (promtool checks passed)'
            : ' (promtool not installed)')
   );
}
