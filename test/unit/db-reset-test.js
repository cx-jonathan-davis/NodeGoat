"use strict";

// Verifies artifacts/db-reset.js no longer ships hard-coded seed credentials.
// The script runs on require, so mongodb and config are replaced in the module
// cache with in-memory fakes and process.exit is stubbed.

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const scriptPath = path.resolve(__dirname, "../../artifacts/db-reset.js");
const mongoPath = require.resolve("mongodb");
const configPath = require.resolve("../../config/config");
const ENV_NAMES = ["SEED_ADMIN_PASSWORD", "SEED_USER1_PASSWORD", "SEED_USER2_PASSWORD"];

// Runs the seed script against a fake Mongo and returns the users it inserted.
const runSeed = (env) => {
    const saved = {};
    ENV_NAMES.forEach((n) => {
        saved[n] = process.env[n];
        delete process.env[n];
    });
    Object.assign(process.env, env);

    const origExit = process.exit;
    const origLog = console.log;
    const logs = [];
    let inserted = null;

    const col = {
        insert: (doc, cb) => cb(null, { ops: [doc] }),
        insertMany: (docs, cb) => {
            if (!inserted) {
                inserted = docs;
            }
            cb(null, { ops: docs });
        }
    };
    const fakeDb = {
        dropCollection: (name, cb) => cb(null, true),
        collection: () => col
    };

    const origMongo = require.cache[mongoPath];
    const origConfig = require.cache[configPath];
    require.cache[mongoPath] = { id: mongoPath, filename: mongoPath, loaded: true,
        exports: { MongoClient: { connect: (uri, cb) => cb(null, fakeDb) } } };
    require.cache[configPath] = { id: configPath, filename: configPath, loaded: true,
        exports: { db: "mongodb://fake/test" } };
    delete require.cache[scriptPath];

    process.exit = () => {};
    console.log = (...args) => logs.push(args.join(" "));

    return new Promise((resolve) => {
        try {
            require(scriptPath);
        } finally {
            // allow the Promise.all(...).then chain inside the script to finish
            setImmediate(() => {
                process.exit = origExit;
                console.log = origLog;
                delete require.cache[scriptPath];
                origMongo ? (require.cache[mongoPath] = origMongo) : delete require.cache[mongoPath];
                origConfig ? (require.cache[configPath] = origConfig) : delete require.cache[configPath];
                ENV_NAMES.forEach((n) => {
                    saved[n] === undefined ? delete process.env[n] : (process.env[n] = saved[n]);
                });
                resolve({ users: inserted, logs: logs });
            });
        }
    });
};

describe("artifacts/db-reset.js seed credentials", () => {

    it("contains no hard-coded seed passwords in source", () => {
        const src = fs.readFileSync(scriptPath, "utf8");
        ["Admin_123", "User1_123", "User2_123"].forEach((pw) => {
            assert.strictEqual(src.indexOf(pw), -1, pw + " must not appear in source");
        });
    });

    it("uses passwords supplied through the environment", () => {
        return runSeed({
            SEED_ADMIN_PASSWORD: "env-admin-pw",
            SEED_USER1_PASSWORD: "env-user1-pw",
            SEED_USER2_PASSWORD: "env-user2-pw"
        }).then((res) => {
            assert.deepStrictEqual(res.users.map((u) => u.password),
                ["env-admin-pw", "env-user1-pw", "env-user2-pw"]);
        });
    });

    it("generates distinct random passwords when none are supplied", () => {
        return runSeed({}).then((res) => {
            const pws = res.users.map((u) => u.password);
            pws.forEach((pw) => {
                assert.strictEqual(typeof pw, "string");
                assert.ok(pw.length >= 32);
            });
            assert.strictEqual(new Set(pws).size, 3);
            assert.ok(["Admin_123", "User1_123", "User2_123"].every((d) => pws.indexOf(d) === -1));
        });
    });

    it("does not print passwords to the console", () => {
        return runSeed({ SEED_ADMIN_PASSWORD: "super-secret-admin" }).then((res) => {
            assert.ok(res.logs.length > 0);
            res.logs.forEach((line) => {
                assert.strictEqual(line.indexOf("super-secret-admin"), -1);
            });
        });
    });
});
