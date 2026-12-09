
const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const { requireAuth } = require('../src/middleware/auth');
const jwtSecret = require('../src/jwt-secret');

function createResponse() {
    return {
        statusCode: 200,
        body: null,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        }
    };
}

test('Reject request without Authorization header', () => {
    const req = { headers: {} };
    const res = createResponse();
    let nextCalled = false;

    requireAuth(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
    assert.match(res.body.error, /Authentication required/);
});

test('Reject invalid JWT token', () => {
    const req = {
        headers: {
            authorization: 'Bearer invalid-token'
        }
    };

    const res = createResponse();
    let nextCalled = false;

    requireAuth(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test('Accept valid JWT token and attach user data', () => {
    const token = jwt.sign(
        {
            email: 'test@example.com',
            name: 'Test User'
        },
        jwtSecret,
        {
            subject: '123',
            expiresIn: '1h'
        }
    );

    const req = {
        headers: {
            authorization: `Bearer ${token}`
        }
    };

    const res = createResponse();
    let nextCalled = false;

    requireAuth(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.deepEqual(req.user, {
        id: 123,
        email: 'test@example.com',
        name: 'Test User'
    });
});
