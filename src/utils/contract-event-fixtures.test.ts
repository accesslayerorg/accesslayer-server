import fs from 'fs';
import path from 'path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const {
   scanEventStructs,
   scanPublishCalls,
   tupleItems,
} = require('../../scripts/contract-event-scan.cjs');

interface FixtureEvent {
   contract: string;
   name: string;
   topicCount: number;
   dataFields: string[];
}

const root = path.resolve(__dirname, '..', '..');
const fixture: { revision: string; events: FixtureEvent[] } = JSON.parse(
   fs.readFileSync(
      path.join(root, 'src/__fixtures__/contract-events.json'),
      'utf8'
   )
);
const ignored: { name: string; reason: string }[] = JSON.parse(
   fs.readFileSync(
      path.join(root, 'scripts/ignored-contract-events.json'),
      'utf8'
   )
);

function serverSources(dir: string): string {
   let out = '';
   for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
         if (entry.name !== '__fixtures__') out += serverSources(full);
      } else if (
         entry.name.endsWith('.ts') &&
         !/\.(test|spec)\.ts$/.test(entry.name)
      ) {
         out += fs.readFileSync(full, 'utf8');
      }
   }
   return out;
}

describe('contract event fixtures', () => {
   it('are pinned to the revision in contracts-revision.txt', () => {
      const pin = fs
         .readFileSync(path.join(root, 'contracts-revision.txt'), 'utf8')
         .trim();
      expect(pin).toMatch(/^[0-9a-f]{40}$/);
      expect(fixture.revision).toBe(pin);
   });

   it('list every event with its topics and fields', () => {
      expect(fixture.events.length).toBeGreaterThan(0);
      for (const event of fixture.events) {
         expect(event.name).not.toBe('');
         expect(event.topicCount).toBeGreaterThanOrEqual(1);
         expect(Array.isArray(event.dataFields)).toBe(true);
      }
   });

   it('are each decoded by the server or explicitly ignored', () => {
      const sources = serverSources(path.join(root, 'src'));
      const ignoredNames = new Set(ignored.map(entry => entry.name));
      const missing = [...new Set(fixture.events.map(e => e.name))].filter(
         name => !ignoredNames.has(name) && !sources.includes(name)
      );
      expect(missing).toEqual([]);
   });

   it('only ignore events that exist, with a reason', () => {
      const names = new Set(fixture.events.map(e => e.name));
      for (const entry of ignored) {
         expect(entry.reason.length).toBeGreaterThan(0);
         expect(names.has(entry.name)).toBe(true);
      }
   });
});

describe('contract event scanner', () => {
   it('reads topics and data of a publish call, resolving a topics variable', () => {
      const source = `
         pub fn paid(env: &Env, who: &Address, amount: i128) {
            let topics = (symbol_short!("paid"), who.clone());
            env.events().publish(topics, (amount, env.ledger().timestamp()));
         }`;
      expect(scanPublishCalls('demo', source)).toEqual([
         {
            contract: 'demo',
            name: 'paid',
            topicCount: 2,
            dataFields: ['amount', 'env.ledger().timestamp()'],
         },
      ]);
   });

   it('reads contractevent structs with topic fields', () => {
      const source = `
         #[contractevent]
         pub struct KeyBought {
            #[topic]
            pub buyer: Address,
            pub amount: i128,
         }`;
      expect(scanEventStructs('demo', source)).toEqual([
         {
            contract: 'demo',
            name: 'key_bought',
            topicCount: 2,
            dataFields: ['amount: i128'],
         },
      ]);
   });

   it('splits tuples only at the top level', () => {
      expect(tupleItems('(a, f(b, c), (d, e))')).toEqual([
         'a',
         'f(b, c)',
         '(d, e)',
      ]);
   });
});
