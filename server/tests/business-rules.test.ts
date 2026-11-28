import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indianMobile, isClock, isGstin, isPin, isPlatformLink } from '../src/utils/business.js';

test('GSTIN: format and check character', () => {
  assert.equal(isGstin('27AAPFU0939F1ZV'), true, 'a published example GSTIN');
  assert.equal(isGstin('27aapfu0939f1zv'), true, 'any case');
  assert.equal(isGstin('27AAPFU0939F1ZW'), false, 'wrong check character');
  assert.equal(isGstin('27AAPFU0939F1Z'), false);
  assert.equal(isGstin('ABCDEFGHIJKLMNO'), false);
});

test('PIN, mobile, clock, platform links', () => {
  assert.equal(isPin('121004'), true);
  assert.equal(isPin('021004'), false);
  assert.equal(isPin('12100'), false);
  assert.equal(indianMobile('+91 98765-43210'), '9876543210');
  assert.equal(indianMobile('09876543210'), '9876543210');
  assert.equal(indianMobile('9876543210'), '9876543210');
  assert.equal(indianMobile('5876543210'), null);
  assert.equal(indianMobile('98765'), null);
  assert.equal(isClock('09:30'), true);
  assert.equal(isClock('24:00'), false);
  assert.equal(isClock('9:30'), false);
  assert.equal(isPlatformLink('https://www.zomato.com/ncr/sharma-dhaba', 'zomato'), true);
  assert.equal(isPlatformLink('https://www.swiggy.com/restaurants/x-123', 'swiggy'), true);
  assert.equal(isPlatformLink('https://zomato.com.evil.example/x', 'zomato'), false);
  assert.equal(isPlatformLink('http://www.zomato.com/x', 'zomato'), false);
  assert.equal(isPlatformLink('https://www.zomato.com/x', 'swiggy'), false);
});
