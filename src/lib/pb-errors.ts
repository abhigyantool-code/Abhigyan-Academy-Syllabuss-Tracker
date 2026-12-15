/**
 * Friendly, user-facing errors for PocketBase write failures.
 *
 * PocketBase rejects a duplicate value with a 400 whose body carries
 * `data.<field>.code === "validation_not_unique"`. The PocketBase JS SDK
 * surfaces that as a `ClientResponseError`, but the raw message ("Failed to
 * create record.") is useless in the UI and, when it escapes a server action
 * unhandled, Next.js turns it into an HTTP 500 that the admin sees as a
 * silent failure with no message at all.
 *
 * Every admin write path must funnel through `friendlyWriteError` so a
 * routine collision (two faculty with the same name, a roll number already
 * in use) reads as a clear sentence instead of a crash.
 */

export interface PocketBaseFieldError {
  code?: string;
  message?: string;
}

interface PocketBaseErrorShape {
  status?: number;
  message?: string;
  data?: Record<string, PocketBaseFieldError | string>;
  response?: {
    status?: number;
    message?: string;
    data?: Record<string, PocketBaseFieldError | string>;
  };
}

/** Human labels for the fields the admin forms actually write. */
const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  roll_no: 'Roll number',
  code: 'Course code',
  seq_no: 'Sequence number',
  subject: 'Subject',
  course: 'Course',
  teacher: 'Teacher',
  student: 'Student',
  topic: 'Topic',
  phone: 'Phone number',
  batch: 'Batch',
  date: 'Date',
  specific_date: 'Date',
  day_of_week: 'Day',
  start_time: 'Start time',
  end_time: 'End time',
  status: 'Status',
  active: 'Status',
};

function labelFor(field: string): string {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  const spaced = field.replace(/[_-]+/g, ' ').trim();
  if (!spaced) return 'Value';
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Reads the field->error map out of a PocketBase error, whichever shape it used.
 *
 * The PocketBase SDK sets `err.data` to the WHOLE response body
 * (`{ data: {field: {...}}, message, status }`), while `err.response.data` is
 * the field map itself. Both are checked, and the whole-body shape is unwrapped
 * so a field lookup never lands on the `data`/`message`/`status` keys.
 */
function extractFieldErrors(err: unknown): Record<string, PocketBaseFieldError | string> {
  const e = (err || {}) as PocketBaseErrorShape;

  const candidates = [e.response?.data, e.data];

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const map = candidate as Record<string, PocketBaseFieldError | string>;
    // The whole-body shape: unwrap its nested `data` map.
    const nested = map.data;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return nested as Record<string, PocketBaseFieldError | string>;
    }
    // The field-map shape: only accept it when at least one value looks like a
    // field error (so we never mistake the whole body for the field map).
    const values = Object.values(map);
    const looksLikeFieldMap = values.some((v) => {
      if (typeof v === 'string') return false;
      return typeof v === 'object' && v !== null && ('code' in v || 'message' in v);
    });
    if (looksLikeFieldMap) return map;
  }

  return {};
}

/**
 * Returns a user-facing sentence for a failed PocketBase write.
 *
 * - Unique-constraint collisions become "A {label} with this {label} already exists."
 * - Required-field violations name the field.
 * - Anything else keeps the backend message but never leaks a stack trace.
 */
export function friendlyWriteError(err: unknown, fallback: string): string {
  const e = (err || {}) as PocketBaseErrorShape;
  const fields = extractFieldErrors(err);

  // Unique collision: one or more fields carry code "validation_not_unique".
  const uniqueFields = Object.entries(fields).filter(([, detail]) => {
    const code = typeof detail === 'string' ? '' : detail?.code || '';
    const message = typeof detail === 'string' ? detail : detail?.message || '';
    return code === 'validation_not_unique' || /must be unique|already exists/i.test(message);
  });

  if (uniqueFields.length > 0) {
    const labels = uniqueFields.map(([field]) => labelFor(field));
    const subject = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
    return `A ${subject.toLowerCase()} with this value already exists. Use a different one.`;
  }

  // Missing / invalid required field.
  const requiredFields = Object.entries(fields).filter(([, detail]) => {
    const code = typeof detail === 'string' ? '' : detail?.code || '';
    const message = typeof detail === 'string' ? detail : detail?.message || '';
    return (
      code === 'validation_required' ||
      code === 'validation_empty' ||
      /required|non-empty|cannot be blank/i.test(message)
    );
  });
  if (requiredFields.length > 0) {
    const labels = requiredFields.map(([field]) => labelFor(field));
    return `${labels.join(', ')} is required.`;
  }

  // Generic backend validation failure: PocketBase's message is already a
  // sentence ("Failed to create record.") — keep it, but make it actionable.
  const backendMessage = e.response?.message || e.message || '';
  if (/failed to (create|update|save) record/i.test(backendMessage)) {
    return fallback;
  }
  if (backendMessage && backendMessage.length < 200) {
    return backendMessage;
  }

  return fallback;
}
