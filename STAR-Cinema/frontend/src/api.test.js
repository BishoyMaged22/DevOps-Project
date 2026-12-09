
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    setSession,
    hasSession,
    loginUrl,
    nextPage,
    money
} from './api.js';

// Mock browser localStorage
const storage = {};

globalThis.localStorage = {
    getItem(key) {
        return storage[key] ?? null;
    },

    setItem(key, value) {
        storage[key] = String(value);
    },

    removeItem(key) {
        delete storage[key];
    }
};

// Mock browser location
globalThis.location = {
    pathname: '/booking',
    search: '?movie=5',
    hash: '#seats',
    origin: 'http://localhost:3000'
};

test('Save authentication token', () => {
    setSession('test-token-123');

    assert.equal(localStorage.getItem('starCinemaToken'), 'test-token-123');
    assert.equal(hasSession(), true);
});

test('Clear authentication session', () => {
    setSession(null);

    assert.equal(hasSession(), false);
    assert.equal(localStorage.getItem('starCinemaToken'), null);
    assert.equal(localStorage.getItem('starCinemaUser'), null);
});

test('Generate login URL with return destination', () => {
    const url = loginUrl();

    assert.equal(
        url,
        '/login?next=%2Fbooking%3Fmovie%3D5%23seats'
    );
});

test('Allow redirect to same-origin destination', () => {
    globalThis.location.search =
        '?next=%2Fbooking%3Fmovie%3D5';

    assert.equal(
        nextPage(),
        'http://localhost:3000/booking?movie=5'
    );
});

test('Block external redirect destination', () => {
    globalThis.location.search =
        '?next=https%3A%2F%2Fevil.example';

    assert.equal(nextPage(), '/#movies');
});

test('Return default catalogue destination', () => {
    globalThis.location.search = '';

    assert.equal(nextPage(), '/#movies');
});

test('Format ticket price in EGP', () => {
    const result = money(100);

    assert.match(result, /100/);
});
