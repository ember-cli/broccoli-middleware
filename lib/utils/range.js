'use strict';

const SINGLE_BYTE_RANGE = /^bytes=\s*(\d*)\s*-\s*(\d*)\s*$/i;

/**
 * Parses a `Range` request header for a resource of the given size.
 *
 * Only a single byte range is supported. Per RFC 9110 a server may ignore the
 * `Range` header, so malformed headers, other units and multi-range requests
 * return `null` and the caller should serve the full resource.
 *
 * @param header {String} value of the `Range` request header
 * @param size {Number} size of the resource in bytes
 *
 * @return {null|Object} `null` to ignore the header,
 *         `{ unsatisfiable: true }` when the range cannot be served (416), or
 *         `{ start, end }` with inclusive byte offsets (206)
 */
function parseRange(header, size) {
  if (typeof header !== 'string') {
    return null;
  }

  const match = SINGLE_BYTE_RANGE.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '')) {
    return null;
  }

  let start;
  let end;

  if (match[1] === '') {
    // suffix range: "bytes=-500" means the last 500 bytes
    const suffixLength = parseInt(match[2], 10);
    if (suffixLength === 0 || size === 0) {
      return { unsatisfiable: true };
    }
    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else {
    start = parseInt(match[1], 10);

    if (match[2] !== '' && parseInt(match[2], 10) < start) {
      // invalid range-spec (last-pos before first-pos), ignore the header
      return null;
    }
    if (start >= size) {
      return { unsatisfiable: true };
    }
    end = match[2] === '' ? size - 1 : Math.min(parseInt(match[2], 10), size - 1);
  }

  return { start, end };
}

module.exports = {
  parseRange
};
