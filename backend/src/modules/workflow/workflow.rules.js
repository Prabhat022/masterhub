const { HttpError } = require('../../utils/http-error');

const STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

/**
 * The whole approval workflow in one table: which statuses each action is allowed from,
 * and the status it leads to.
 *
 *   EDIT     DRAFT | REJECTED | APPROVED -> DRAFT   (any change to an approved record needs approval again)
 *   SUBMIT   DRAFT                       -> SUBMITTED
 *   APPROVE  SUBMITTED                   -> APPROVED
 *   REJECT   SUBMITTED                   -> REJECTED
 *
 * A SUBMITTED record is locked until a reviewer decides.
 */
const TRANSITIONS = Object.freeze({
  EDIT: { from: [STATUS.DRAFT, STATUS.REJECTED, STATUS.APPROVED], to: STATUS.DRAFT },
  SUBMIT: { from: [STATUS.DRAFT], to: STATUS.SUBMITTED },
  APPROVE: { from: [STATUS.SUBMITTED], to: STATUS.APPROVED },
  REJECT: { from: [STATUS.SUBMITTED], to: STATUS.REJECTED },
});

/** Returns the next status, or null when the action is not allowed from `current`. */
function nextStatus(action, current) {
  const transition = TRANSITIONS[action];
  if (!transition) throw new Error(`Unknown workflow action: ${action}`);
  return transition.from.includes(current) ? transition.to : null;
}

/** Returns the next status, or throws a 409 explaining why the action is not allowed. */
function assertTransition(action, current) {
  const next = nextStatus(action, current);
  if (!next) {
    throw new HttpError(409, `Cannot ${action.toLowerCase()} a record that is ${current}`);
  }
  return next;
}

module.exports = { STATUS, TRANSITIONS, nextStatus, assertTransition };
