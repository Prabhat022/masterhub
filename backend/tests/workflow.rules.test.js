const { nextStatus, assertTransition } = require('../src/modules/workflow/workflow.rules');

describe('workflow rules', () => {
  it.each([
    ['EDIT', 'DRAFT', 'DRAFT'],
    ['EDIT', 'REJECTED', 'DRAFT'],
    ['EDIT', 'APPROVED', 'DRAFT'],
    ['SUBMIT', 'DRAFT', 'SUBMITTED'],
    ['APPROVE', 'SUBMITTED', 'APPROVED'],
    ['REJECT', 'SUBMITTED', 'REJECTED'],
  ])('%s from %s goes to %s', (action, from, to) => {
    expect(nextStatus(action, from)).toBe(to);
  });

  it.each([
    ['EDIT', 'SUBMITTED'], // locked while waiting for a reviewer
    ['SUBMIT', 'SUBMITTED'], // no double submit
    ['SUBMIT', 'REJECTED'], // must be edited (back to DRAFT) first
    ['SUBMIT', 'APPROVED'],
    ['APPROVE', 'DRAFT'],
    ['APPROVE', 'APPROVED'],
    ['REJECT', 'DRAFT'],
    ['REJECT', 'REJECTED'],
  ])('%s from %s is not allowed', (action, from) => {
    expect(nextStatus(action, from)).toBeNull();
    expect(() => assertTransition(action, from)).toThrow(/Cannot/);
  });

  it('refuses with a 409', () => {
    try {
      assertTransition('APPROVE', 'DRAFT');
    } catch (err) {
      expect(err.status).toBe(409);
      expect(err.message).toBe('Cannot approve a record that is DRAFT');
    }
    expect.assertions(2);
  });

  it('throws on an unknown action (a programming error, not a 409)', () => {
    expect(() => nextStatus('DELETE', 'DRAFT')).toThrow('Unknown workflow action');
  });
});
