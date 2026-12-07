"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const proxyaddr = require("proxy-addr");
const lock = require("../package-lock.json");

const untrustedPeer = "203.0.113.7";
const trustedPeer = "10.1.2.3";
const forwardedClient = "198.51.100.9";

function request(app, remoteAddress) {
  return Object.assign(Object.create(express.request), {
    app,
    socket: { remoteAddress },
    headers: { "x-forwarded-for": forwardedClient }
  });
}

test("installed proxy-addr matches the backend lockfile", () => {
  const { version } = require("proxy-addr/package.json");
  assert.equal(version, lock.packages["node_modules/proxy-addr"].version);
});

for (const subnet of ["::ffff:10.0.0.0/8", "::/1"]) {
  test(`IPv6 trust subnet ${subnet} excludes an unrelated IPv4 peer`, () => {
    const trust = proxyaddr.compile(subnet);
    assert.equal(trust(untrustedPeer), false);
    assert.equal(proxyaddr(request(express(), untrustedPeer), trust), untrustedPeer);
  });
}

test("IPv4 and equivalent mapped IPv6 trust subnets share boundaries", () => {
  for (const subnet of ["10.0.0.0/8", "::ffff:10.0.0.0/104"]) {
    const trust = proxyaddr.compile(subnet);
    assert.equal(trust(trustedPeer), true);
    assert.equal(trust(untrustedPeer), false);
  }
});

test("Express defaults to the socket peer when a forwarded address is present", () => {
  const app = express();
  assert.equal(app.get("trust proxy"), false);
  assert.equal(request(app, untrustedPeer).ip, untrustedPeer);
});

test("Express resolves the forwarded client only for an explicitly trusted IPv4 peer", () => {
  const app = express();
  app.set("trust proxy", "10.0.0.0/8");
  assert.equal(request(app, trustedPeer).ip, forwardedClient);
  assert.equal(request(app, untrustedPeer).ip, untrustedPeer);
});
