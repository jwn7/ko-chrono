import { describe, it, expect } from 'vitest';
import { cases, REF, type Case } from './cases/messenger.js';
import { stress } from './cases/stress.js';
import { check, local } from './cases/check.js';

const ref = local(REF);

const run = (list: Case[]) => {
  for (const c of list) {
    it(c.text, () => {
      const { got, want } = check(c, ref);
      expect(got).toEqual(want);
    });
  }
};

describe('메신저 문장', () => run(cases));
describe('스트레스 예문', () => run(stress));
