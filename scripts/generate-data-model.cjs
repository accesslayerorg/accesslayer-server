const {
   existsSync,
   readFileSync,
   readdirSync,
   writeFileSync,
} = require('node:fs');
const { createHash } = require('node:crypto');
const { join } = require('node:path');

const root = join(__dirname, '..');
const schemaDir = join(root, 'prisma/schema');
const output = join(root, 'docs/architecture/data-model.md');

function parseModels(source) {
   const models = [];
   let comments = [];
   let model;
   let inBlockComment = false;
   for (const rawLine of source.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (inBlockComment || line.startsWith('/*')) {
         const comment = line.replace(/^\/\*+\s*|^\*\s*|\s*\*\/$/g, '');
         if (comment && line !== '*/') comments.push(comment);
         inBlockComment = !line.endsWith('*/');
         continue;
      }
      // Match quoted strings before comments so URLs in defaults stay intact.
      const inline = line
         .match(/"(?:\\.|[^"\\])*"|\/\/.*$/g)
         ?.find(token => token.startsWith('//'));
      const declaration = inline
         ? line.slice(0, -inline.length).trimEnd()
         : line;
      if (inline) comments.push(inline.replace(/^\/+\s*/, ''));
      if (!declaration) {
         if (!inline) comments = [];
         continue;
      }

      const header = declaration.match(/^(?:model|view)\s+(\w+)\s*\{$/);
      if (header) {
         model = { name: header[1], comments, fields: [], attributes: [] };
         models.push(model);
      } else if (declaration === '}') {
         model = undefined;
      } else if (model && declaration.startsWith('@@')) {
         model.attributes.push(declaration);
      } else if (model) {
         const field = declaration.match(/^(\w+)\s+(\w+)(\[\]|\?)?\s*(.*)$/);
         if (!field)
            throw new Error(
               `Unsupported declaration in ${model.name}: ${declaration}`
            );
         const [, name, type, modifier = '', attributes] = field;
         model.fields.push({ name, type, modifier, attributes, comments });
      }
      comments = [];
   }
   return models;
}

const schemaHash = createHash('sha256');
const domains = readdirSync(schemaDir)
   .filter(file => file.endsWith('.prisma'))
   .sort()
   .map(file => {
      const source = readFileSync(join(schemaDir, file), 'utf8').replace(
         /\r\n/g,
         '\n'
      );
      schemaHash.update(JSON.stringify([file, source]));
      return { file, models: parseModels(source) };
   })
   .filter(domain => domain.models.length);
const modelNames = new Set(
   domains.flatMap(domain => domain.models.map(model => model.name))
);

function escapeText(text) {
   return text.replace(
      /[&<>|]/g,
      character =>
         ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '|': '&#124;',
         })[character]
   );
}

const lines = [
   '# Prisma data model reference',
   '',
   'Generated from [prisma/schema](../../prisma/schema). Run `pnpm docs:data-model` to regenerate.',
   '',
   `<!-- Schema SHA-256: ${schemaHash.digest('hex')} -->`,
   '',
   '## Domains',
   '',
   ...domains.map(({ file }) => `- [${file}](#${file.replace('.', '')})`),
];

for (const { file, models } of domains) {
   lines.push(
      '',
      `## ${file}`,
      '',
      `[Schema source](../../prisma/schema/${file})`
   );
   for (const { name, comments, fields, attributes } of models) {
      lines.push('', `### ${name}`, '');
      if (comments.length) lines.push(escapeText(comments.join(' ')), '');
      lines.push(
         '| Field | Type | Attributes | Description |',
         '| --- | --- | --- | --- |'
      );
      for (const field of fields) {
         const type = `\`${field.type}${field.modifier}\``;
         const linkedType = modelNames.has(field.type)
            ? `[${type}](#${field.type.toLowerCase()})`
            : type;
         const definition = field.attributes
            ? `\`${field.attributes.replace(/\|/g, '\\|')}\``
            : '';
         lines.push(
            `| \`${field.name}\` | ${linkedType} | ${definition} | ${escapeText(field.comments.join(' '))} |`
         );
      }
      if (attributes.length) {
         lines.push(
            '',
            '**Model attributes**',
            '',
            ...attributes.map(attribute => `- \`${attribute}\``)
         );
      }
   }
}
const reference = lines.join('\n') + '\n';
if (process.argv.includes('--check')) {
   if (!existsSync(output) || readFileSync(output, 'utf8') !== reference) {
      console.error(
         'Data model reference is stale. Run pnpm docs:data-model and commit the result.'
      );
      process.exitCode = 1;
   }
} else {
   writeFileSync(output, reference);
}
