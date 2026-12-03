import assert from 'node:assert/strict';
export {test} from 'node:test';
export const expect=a=>({not:{toEqual:b=>assert.notDeepStrictEqual(a,b)},toBe:b=>assert.strictEqual(a,b),toEqual:b=>assert.deepStrictEqual(a,b),toBeGreaterThan:b=>assert.ok(a>b),toBeLessThan:b=>assert.ok(a<b),toBeLessThanOrEqual:b=>assert.ok(a<=b)});
