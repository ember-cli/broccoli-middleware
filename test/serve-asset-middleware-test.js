'use strict';

const expect = require('chai').expect;
const RSVP = require('rsvp');
const serveAssetMiddleware = require('./../lib/index').serveAssetMiddleware;
const watcherMiddleware = require('./../lib/index').watcherMiddleware;
const fixture = require('./helpers/fixture-path');
const TestHTTPServer = require('./helpers/test-http-server');

describe('serve-middleware', function() {
  describe('watcher resolves correctly', function() {
    let server;

    afterEach(function() {
      server.stop();
      server = null;
    });

    it('serves the given file if found', function() {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('basic-file')
      });

      const middleware = watcherMiddleware(watcher, {
        autoIndex: false
      });

      server = new TestHTTPServer(middleware);
      server.addMiddleware(serveAssetMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('/index.html', {
            info: info
          });
        })
        .then(content => {
          expect(content).to.match(/This is broccoli middleware page/);
        });
    });

    it('serves the given file without an extension', function() {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('basic-file')
      });

      const middleware = watcherMiddleware(watcher, {
        autoIndex: false
      });

      server = new TestHTTPServer(middleware);
      server.addMiddleware(serveAssetMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('/noext', {
            info: info,
            resolveWithFullResponse: true
          });
        })
        .then(res => {
          expect(res.headers['content-type']).to.equal(
            'application/octet-stream'
          );
          expect(res.headers['content-length']).to.equal(
            'content'.length.toString()
          );
          expect(res.body).to.equal('content');
        });
    });

    it('serves the content-type according to the header', function() {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('wasm-file')
      });

      const middleware = watcherMiddleware(watcher, {
        autoIndex: false
      });

      server = new TestHTTPServer(middleware);
      server.addMiddleware(serveAssetMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('/lib/foo.wasm', {
            info: info,
            resolveWithFullResponse: true
          });
        })
        .then(response => {
          expect(response.statusCode).to.equal(200);
          expect(response.headers['content-type']).to.equal('application/wasm');
        });
    });

    describe('range requests', function() {
      // test/fixtures/basic-file/noext contains the 7 bytes "content"
      function requestNoext(headers) {
        const watcher = RSVP.Promise.resolve({
          directory: fixture('basic-file')
        });

        const middleware = watcherMiddleware(watcher, {
          autoIndex: false
        });

        server = new TestHTTPServer(middleware);
        server.addMiddleware(serveAssetMiddleware);

        return server.start().then(info => {
          return server.request('/noext', {
            info,
            headers,
            resolveWithFullResponse: true,
            simple: false
          });
        });
      }

      it('advertises byte range support on full responses', function() {
        return requestNoext({}).then(res => {
          expect(res.statusCode).to.equal(200);
          expect(res.headers['accept-ranges']).to.equal('bytes');
          expect(res.body).to.equal('content');
        });
      });

      it('responds with 206 and the requested bytes for a bounded range', function() {
        return requestNoext({ range: 'bytes=0-3' }).then(res => {
          expect(res.statusCode).to.equal(206);
          expect(res.headers['content-range']).to.equal('bytes 0-3/7');
          expect(res.headers['content-length']).to.equal('4');
          expect(res.headers['content-type']).to.equal('application/octet-stream');
          expect(res.body).to.equal('cont');
        });
      });

      it('responds with 206 for an open-ended range', function() {
        return requestNoext({ range: 'bytes=3-' }).then(res => {
          expect(res.statusCode).to.equal(206);
          expect(res.headers['content-range']).to.equal('bytes 3-6/7');
          expect(res.body).to.equal('tent');
        });
      });

      it('responds with 206 for a suffix range', function() {
        return requestNoext({ range: 'bytes=-3' }).then(res => {
          expect(res.statusCode).to.equal(206);
          expect(res.headers['content-range']).to.equal('bytes 4-6/7');
          expect(res.body).to.equal('ent');
        });
      });

      it('clamps a range end that is past the end of the file', function() {
        return requestNoext({ range: 'bytes=2-100' }).then(res => {
          expect(res.statusCode).to.equal(206);
          expect(res.headers['content-range']).to.equal('bytes 2-6/7');
          expect(res.body).to.equal('ntent');
        });
      });

      it('responds with 416 when the range starts past the end of the file', function() {
        return requestNoext({ range: 'bytes=7-' }).then(res => {
          expect(res.statusCode).to.equal(416);
          expect(res.headers['content-range']).to.equal('bytes */7');
          expect(res.body).to.equal('');
        });
      });

      it('ignores a malformed range header and serves the full file', function() {
        return requestNoext({ range: 'items=0-3' }).then(res => {
          expect(res.statusCode).to.equal(200);
          expect(res.body).to.equal('content');
        });
      });

      it('serves the full file for multi-range requests', function() {
        return requestNoext({ range: 'bytes=0-1,3-4' }).then(res => {
          expect(res.statusCode).to.equal(200);
          expect(res.headers['content-length']).to.equal('7');
          expect(res.body).to.equal('content');
        });
      });

      it('serves the full file when If-Range does not match Last-Modified', function() {
        return requestNoext({
          range: 'bytes=0-3',
          'if-range': 'Thu, 01 Jan 1970 00:00:00 GMT'
        }).then(res => {
          expect(res.statusCode).to.equal(200);
          expect(res.body).to.equal('content');
        });
      });
    });

    it('no response headers are set & it calls the next middleware when file is not found', function(done) {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('basic-file')
      });

      const middleware = watcherMiddleware(watcher, {
        autoIndex: false
      });

      const wrapperMiddleware = (req, resp /*, next*/) => {
        serveAssetMiddleware(req, resp, () => {
          // assert response headers
          expect(resp.getHeader('Cache-Control')).to.be.equal(
            'private, max-age=0, must-revalidate'
          );
          expect(resp.getHeader('Last-Modified')).to.not.be.ok;
          expect(resp.getHeader('Content-Type')).to.not.be.ok;
          done();
        });
      };

      server = new TestHTTPServer(middleware);
      server.addMiddleware(wrapperMiddleware);

      server.start().then(info => {
        return server.request('/non-existent-file', {
          info: info
        });
      });
    });

    it('bypasses middleware if request is a directory and autoIndex is set to false', function(done) {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('no-index')
      });

      const middleware = watcherMiddleware(watcher, {
        autoIndex: false
      });

      const wrapperMiddleware = (req, resp /*next*/) => {
        serveAssetMiddleware(req, resp, () => {
          const broccoliHeader = req.headers['x-broccoli'];
          expect(broccoliHeader.filename).to.equal('');
          done();
        });
      };

      server = new TestHTTPServer(middleware);
      server.addMiddleware(wrapperMiddleware);

      server.start().then(info => {
        return server.request('', {
          info
        });
      });
    });

    it('responds with directory structure template if request is a directory and autoIndex is set to true', function() {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('no-index')
      });

      const middleware = watcherMiddleware(watcher, {
        autoIndex: true
      });

      server = new TestHTTPServer(middleware);
      server.addMiddleware(serveAssetMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('', {
            info
          });
        })
        .then(content => {
          expect(content).to.match(/Generated by Broccoli/);
        });
    });

    it('responds with index.html if request is a directory and autoIndex is set to true', function() {
      const watcher = RSVP.Promise.resolve({
        directory: fixture('basic-file')
      });
      const middleware = watcherMiddleware(watcher, {
        autoIndex: true
      });

      server = new TestHTTPServer(middleware);
      server.addMiddleware(serveAssetMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('/index.html', {
            info
          });
        })
        .then(content => {
          expect(content).to.match(/This is broccoli middleware page/);
        });
    });

    it('bypasses serving assets if x-broccoli request header is not present', function() {
      const fakeMiddleware = (req, resp) => {
        resp.write('Hello World!');
        resp.end();
      };

      server = new TestHTTPServer(serveAssetMiddleware);
      server.addMiddleware(fakeMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('/index.html', {
            info
          });
        })
        .then(content => {
          expect(content).to.be.equal('Hello World!');
        });
    });

    it('bypasses serving assets if filename is invalid', function() {
      const fakeMiddleware = (req, resp, next) => {
        req.headers['x-broccoli'] = {
          foo: 'bar'
        };

        resp.setHeader('apple', 'orange');
        next();
      };

      const wrapperMiddleware = (req, resp /*, next*/) => {
        serveAssetMiddleware(req, resp, () => {
          resp.write('Hello World!');
          resp.end();
        });
      };

      server = new TestHTTPServer(fakeMiddleware);
      server.addMiddleware(wrapperMiddleware);

      return server
        .start()
        .then(info => {
          return server.request('/index.html', {
            info
          });
        })
        .then(content => {
          expect(content).to.be.equal('Hello World!');
        });
    });
  });
});
