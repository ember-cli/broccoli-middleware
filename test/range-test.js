'use strict';

const expect = require('chai').expect;
const parseRange = require('./../lib/utils/range').parseRange;

describe('parseRange', function() {
  it('returns null when there is no header', function() {
    expect(parseRange(undefined, 100)).to.equal(null);
  });

  it('parses a bounded range', function() {
    expect(parseRange('bytes=0-49', 100)).to.deep.equal({ start: 0, end: 49 });
  });

  it('parses an open-ended range', function() {
    expect(parseRange('bytes=10-', 100)).to.deep.equal({ start: 10, end: 99 });
  });

  it('parses a suffix range', function() {
    expect(parseRange('bytes=-10', 100)).to.deep.equal({ start: 90, end: 99 });
  });

  it('returns the whole file for a suffix longer than the file', function() {
    expect(parseRange('bytes=-500', 100)).to.deep.equal({ start: 0, end: 99 });
  });

  it('clamps the end of the range to the last byte', function() {
    expect(parseRange('bytes=90-500', 100)).to.deep.equal({ start: 90, end: 99 });
  });

  it('accepts a case-insensitive unit and surrounding whitespace', function() {
    expect(parseRange(' Bytes= 5 - 9 ', 100)).to.deep.equal({ start: 5, end: 9 });
  });

  it('marks a start past the end of the file as unsatisfiable', function() {
    expect(parseRange('bytes=100-', 100)).to.deep.equal({ unsatisfiable: true });
  });

  it('marks a zero-length suffix as unsatisfiable', function() {
    expect(parseRange('bytes=-0', 100)).to.deep.equal({ unsatisfiable: true });
  });

  it('marks any range on an empty file as unsatisfiable', function() {
    expect(parseRange('bytes=0-', 0)).to.deep.equal({ unsatisfiable: true });
    expect(parseRange('bytes=-5', 0)).to.deep.equal({ unsatisfiable: true });
  });

  it('ignores a range whose end is before its start', function() {
    expect(parseRange('bytes=50-10', 100)).to.equal(null);
  });

  it('ignores other units, multiple ranges and garbage', function() {
    expect(parseRange('items=0-10', 100)).to.equal(null);
    expect(parseRange('bytes=0-1,5-6', 100)).to.equal(null);
    expect(parseRange('bytes=-', 100)).to.equal(null);
    expect(parseRange('bytes=abc', 100)).to.equal(null);
  });
});
