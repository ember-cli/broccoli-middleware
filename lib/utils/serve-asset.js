'use strict';

const fs = require('fs');
const parseRange = require('./range').parseRange;

/**
 * Returns the byte range requested by the client, or `null` when the full
 * file should be served.
 */
function getRequestedRange(request, response, size) {
  const rangeHeader = request.headers.range;
  if (!rangeHeader) {
    return null;
  }

  // If-Range: only honour the range when the client's copy is still current
  const ifRange = request.headers['if-range'];
  if (ifRange && ifRange !== response.getHeader('Last-Modified')) {
    return null;
  }

  return parseRange(rangeHeader, size);
}

/**
 * Function that serves the current request asset from disk.
 *
 * Supports single byte-range requests (`Range: bytes=start-end`) so that media
 * elements can seek, responding with 206 Partial Content or 416 Range Not
 * Satisfiable as appropriate.
 *
 * @param request {HTTP.Request} the incoming request object
 * @param response {HTTP.Response} the outgoing response object
 * @param options {Object} an object containing per request info
 *
 */
module.exports = (request, response, options) => {
  // read file sync so we don't hold open the file creating a race with
  // the builder (Windows does not allow us to delete while the file is open).
  const filename = options.filename;
  const buffer = fs.readFileSync(filename);
  const size = buffer.length;

  response.setHeader('Accept-Ranges', 'bytes');

  const range = getRequestedRange(request, response, size);

  if (range === null) {
    response.writeHead(200);
    response.end(buffer);
    return;
  }

  if (range.unsatisfiable) {
    response.setHeader('Content-Range', `bytes */${size}`);
    response.setHeader('Content-Length', 0);
    response.writeHead(416);
    response.end();
    return;
  }

  response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  response.setHeader('Content-Length', range.end - range.start + 1);
  response.writeHead(206);
  response.end(buffer.subarray(range.start, range.end + 1));
}
