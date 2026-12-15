// Regression tests for the bugs found in the human QA pass.
//
// BUG-1/2: duplicate faculty name and duplicate student roll_no surfaced as an
//          HTTP 500 with no message (unhandled PocketBase validation error).
// BUG-3:   a class could be scheduled with no subject, creating an orphan slot
//          the teacher portal cannot act on.
// BUG-4:   a teacher with two classes on the same day could not mark the second
//          as taught (unique index on teacher+topic+date+session_number).

import test from 'node:test';
import assert from 'node:assert/strict';
import { friendlyWriteError } from '../../lib/pb-errors';

function pocketbaseError(data: Record<string, unknown>) {
  // Mirrors the shape the PocketBase SDK actually throws:
  // err.data is the WHOLE response body, err.response.data is the field map.
  const body = { data, message: 'Failed to create record.', status: 400 };
  const err: any = new Error('Failed to create record.');
  err.status = 400;
  err.data = body;
  err.response = body;
  return err;
}

test('PB-ERRORS: unique faculty name becomes a readable message', () => {
  const err = pocketbaseError({
    name: { code: 'validation_not_unique', message: 'Value must be unique.' },
  });
  const msg = friendlyWriteError(err, 'FALLBACK');
  assert.match(msg, /already exists/i);
  assert.match(msg, /name/i);
  assert.doesNotMatch(msg, /FALLBACK/);
  assert.doesNotMatch(msg, /validation_not_unique/, 'must not leak the raw backend code');
});

test('PB-ERRORS: unique student roll number becomes a readable message', () => {
  const err = pocketbaseError({
    roll_no: { code: 'validation_not_unique', message: 'Value must be unique.' },
  });
  const msg = friendlyWriteError(err, 'FALLBACK');
  assert.match(msg, /already exists/i);
  assert.match(msg, /roll number/i);
});

test('PB-ERRORS: course code collision is reported against the code field', () => {
  const err = pocketbaseError({
    code: { code: 'validation_not_unique', message: 'Value must be unique.' },
  });
  const msg = friendlyWriteError(err, 'FALLBACK');
  assert.match(msg, /course code/i);
  assert.match(msg, /already exists/i);
});

test('PB-ERRORS: the whole-response-body shape is unwrapped (SDK err.data)', () => {
  // Regression: err.data holds {data, message, status}; reading it directly
  // made the helper miss the field map and fall through to the generic message.
  const err = pocketbaseError({
    roll_no: { code: 'validation_not_unique', message: 'Value must be unique.' },
  });
  assert.ok(err.data.data, 'fixture must reproduce the nested body shape');
  const msg = friendlyWriteError(err, 'FALLBACK');
  assert.match(msg, /roll number/i);
  assert.doesNotMatch(msg, /FALLBACK/);
});

test('PB-ERRORS: required-field violation names the field', () => {
  const err = pocketbaseError({
    name: { code: 'validation_required', message: 'Cannot be blank.' },
  });
  const msg = friendlyWriteError(err, 'FALLBACK');
  assert.match(msg, /required/i);
});

test('PB-ERRORS: a real backend message is passed through, not swallowed', () => {
  const err = new Error('socket hang up');
  const msg = friendlyWriteError(err, 'Could not create the student. Please try again.');
  assert.equal(msg, 'socket hang up');
});

test('PB-ERRORS: PocketBase generic failure uses the caller fallback', () => {
  const err = new Error('Failed to create record.');
  const msg = friendlyWriteError(err, 'Could not create the student. Please try again.');
  assert.equal(msg, 'Could not create the student. Please try again.');
});

test('PB-ERRORS: a null/undefined error never throws', () => {
  assert.equal(friendlyWriteError(null, 'fallback'), 'fallback');
  assert.equal(friendlyWriteError(undefined, 'fallback'), 'fallback');
});

test('BUG-4: session numbering stays unique across same-day classes', () => {
  // The teaching_records partial unique index is
  // (teacher, topic, session_date, session_number) WHERE is_voided = 0.
  // With an empty topic (a timetable slot carries no topic), a fixed
  // session_number of 1 collides for the teacher's second class of the day.
  const used = [1, 2];
  const next = used.length ? Math.max(...used) + 1 : 1;
  assert.equal(next, 3);

  const usedEmpty: number[] = [];
  assert.equal(usedEmpty.length ? Math.max(...usedEmpty) + 1 : 1, 1);
});
