// Runs inside every page, before the page's own scripts, and stands between
// the page and any wallet that registers itself on window.midnight.
//
// The page shares this JavaScript world, so nothing here may rely on a global
// or prototype method at call time: a hostile page can replace them. Every
// built-in is captured up front, and calls go through the captured copies.
// Arguments are read exactly once, into a snapshot. The person reviews that
// snapshot and the wallet receives that same snapshot, so a page cannot show
// one transfer and send another.
(() => {
  "use strict";
  const { apply, defineProperty, getOwnPropertyDescriptor, getPrototypeOf, ownKeys, get: reflectGet, has: reflectHas } = Reflect;
  const objectKeys = Object.keys;
  const objectFreeze = Object.freeze;
  const objectProto = Object.prototype;
  const isArray = Array.isArray;
  const toText = JSON.stringify;
  const fromText = JSON.parse;
  const P = Promise;
  const then = P.prototype.then;
  const resolve = P.resolve;
  const ProxyCtor = Proxy;
  const ErrorCtor = Error;
  const BigIntFn = BigInt;
  const bigToString = BigInt.prototype.toString;
  const numberToString = Number.prototype.toString;
  const isFiniteNumber = Number.isFinite;
  const U8 = Uint8Array;
  const isView = ArrayBuffer.isView;
  const AB = ArrayBuffer;
  const abLength = getOwnPropertyDescriptor(AB.prototype, "byteLength").get;
  const typedProto = getPrototypeOf(U8.prototype);
  const viewBuffer = getOwnPropertyDescriptor(typedProto, "buffer").get;
  const viewOffset = getOwnPropertyDescriptor(typedProto, "byteOffset").get;
  const viewLength = getOwnPropertyDescriptor(typedProto, "byteLength").get;
  const CustomEventCtor = CustomEvent;
  const detailOf = getOwnPropertyDescriptor(CustomEvent.prototype, "detail").get;
  const dispatch = EventTarget.prototype.dispatchEvent;
  const listen = EventTarget.prototype.addEventListener;
  const unlisten = EventTarget.prototype.removeEventListener;
  const wmGet = WeakMap.prototype.get;
  const wmSet = WeakMap.prototype.set;
  const wsHas = WeakSet.prototype.has;
  const wsAdd = WeakSet.prototype.add;
  const doc = document;
  const win = window;
  const randomValues = crypto.getRandomValues;
  const cryptoObj = crypto;
  const parseHex = parseInt;
  const slice = String.prototype.slice;

  const MAX_TEXT = 4_000_000;
  const MAX_DEPTH = 12;

  const hex = (bytes) => {
    let out = "";
    for (let i = 0; i < bytes.length; i += 1) {
      const h = apply(numberToString, bytes[i], [16]);
      out += h.length === 1 ? "0" + h : h;
    }
    return out;
  };
  const randomId = () => {
    const b = new U8(16);
    apply(randomValues, cryptoObj, [b]);
    return hex(b);
  };

  // --- Private line to the extension -------------------------------------
  // Both sides run at document_start, so the key changes hands before the
  // page has any script that could listen for it.
  const secret = randomId();
  const toBridge = secret + ">";
  const fromBridge = secret + "<";
  const fire = (name, detail) => { apply(dispatch, doc, [new CustomEventCtor(name, { __proto__: null, detail })]); };
  const pending = { __proto__: null };
  let paired = false;
  const giveKey = () => { if (!paired) fire("moonshroud:key", secret); };
  apply(listen, doc, ["moonshroud:ask", giveKey]);
  apply(listen, doc, [secret + "!", () => { paired = true; apply(unlisten, doc, ["moonshroud:ask", giveKey]); }]);
  apply(listen, doc, [fromBridge, (event) => {
    const verdict = fromText(apply(detailOf, event, []));
    const done = pending[verdict.id];
    if (!done) return;
    delete pending[verdict.id];
    done(verdict);
  }]);
  giveKey();

  const send = (message) => { fire(toBridge, message); };

  // --- Snapshot of call arguments -----------------------------------------
  const encode = (value, depth) => {
    if (depth > MAX_DEPTH) throw new ErrorCtor("nested too deeply");
    if (value === null) return "null";
    switch (typeof value) {
      case "string": return toText(value);
      case "boolean": return value ? "true" : "false";
      case "number": return isFiniteNumber(value) ? toText(value) : '{"$":"x","v":' + toText("" + value) + "}";
      case "bigint": return '{"$":"n","v":"' + apply(bigToString, value, []) + '"}';
      case "undefined": return '{"$":"u"}';
      case "function": return '{"$":"f"}';
      case "symbol": throw new ErrorCtor("symbols cannot be sent to a wallet");
    }
    if (isView(value)) {
      return '{"$":"b","v":"' + hex(new U8(apply(viewBuffer, value, []), apply(viewOffset, value, []), apply(viewLength, value, []))) + '"}';
    }
    let buffer = false;
    try { apply(abLength, value, []); buffer = true; } catch { /* not an ArrayBuffer */ }
    if (buffer) return '{"$":"b","v":"' + hex(new U8(value)) + '"}';
    let out = "";
    if (isArray(value)) {
      const n = value.length;
      if (n > 10_000) throw new ErrorCtor("list too long");
      for (let i = 0; i < n; i += 1) out += (i ? "," : "") + encode(value[i], depth + 1);
      return "[" + out + "]";
    }
    const keys = objectKeys(value);
    for (let i = 0; i < keys.length; i += 1) {
      out += (i ? "," : "") + toText(keys[i]) + ":" + encode(value[keys[i]], depth + 1);
      if (out.length > MAX_TEXT) throw new ErrorCtor("too large");
    }
    return '{"$":"o","v":{' + out + "}}";
  };
  const revive = (node) => {
    if (node === null || typeof node !== "object") return node;
    if (isArray(node)) {
      for (let i = 0; i < node.length; i += 1) node[i] = revive(node[i]);
      return node;
    }
    switch (node.$) {
      case "n": return BigIntFn(node.v);
      case "x": return +node.v;
      case "u": return undefined;
      case "f": return undefined;
      case "b": {
        const bytes = new U8(node.v.length / 2);
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseHex(apply(slice, node.v, [i * 2, i * 2 + 2]), 16);
        return bytes;
      }
      default: {
        const keys = objectKeys(node.v);
        for (let i = 0; i < keys.length; i += 1) {
          defineProperty(node.v, keys[i], { __proto__: null, value: revive(node.v[keys[i]]), writable: true, enumerable: true, configurable: true });
        }
        return node.v;
      }
    }
  };

  const apiError = (code, reason) => {
    const error = new ErrorCtor(reason);
    const set = (key, value) => defineProperty(error, key, { __proto__: null, value, enumerable: true, writable: true, configurable: true });
    set("type", "DAppConnectorAPIError");
    set("code", code);
    set("reason", reason);
    return error;
  };

  // --- Guarded calls -------------------------------------------------------
  const describe = (meta) => '"wallet":' + toText(meta.key) + ',"walletName":' + toText(meta.name) + ',"network":' + toText(meta.network);
  const guardCall = (owner, fn, method, meta, wrapResult) => function (...args) {
    return new P((resolveCall, rejectCall) => {
      let text;
      let forward;
      const isConnect = method === "connect";
      try {
        // A key material provider is an object of functions; it carries no
        // request details, so it is the one argument passed on as it is.
        text = method === "getProvingProvider" ? "[]" : encode(args, 0);
        if (text.length > MAX_TEXT) throw new ErrorCtor("too large");
        forward = method === "getProvingProvider" ? args : revive(fromText(text));
      } catch (cause) {
        rejectCall(apiError("InvalidRequest", "Moonshroud could not read this request: " + (cause && cause.message)));
        return;
      }
      const callMeta = isConnect
        ? { __proto__: null, key: meta.key, name: meta.name, network: typeof forward[0] === "string" ? forward[0] : "" }
        : meta;
      if (!paired) {
        rejectCall(apiError("InternalError", "Moonshroud is not ready on this page. Reload the page and try again."));
        return;
      }
      const id = randomId();
      const report = (ok, extra) => send('{"kind":"report","id":"' + id + '","ok":' + ok + (extra || "") + "}");
      pending[id] = (verdict) => {
        if (verdict.allow !== true) {
          rejectCall(apiError(verdict.code || "Rejected", verdict.reason || "Rejected in Moonshroud."));
          return;
        }
        let result;
        try {
          result = apply(resolve, P, [apply(fn, owner, forward)]);
        } catch (cause) {
          report(false);
          rejectCall(cause);
          return;
        }
        apply(then, result, [
          (value) => {
            const tx = value !== null && typeof value === "object" ? value.tx : undefined;
            report(true, typeof tx === "string" && tx.length <= MAX_TEXT ? ',"tx":' + toText(tx) : "");
            resolveCall(wrapResult ? wrapResult(value, callMeta) : value);
          },
          (cause) => { report(false); rejectCall(cause); },
        ]);
      };
      send('{"kind":"request","id":"' + id + '","method":' + toText(method) + "," + describe(callMeta) + ',"args":' + toText(text) + "}");
    });
  };

  // --- Wrapped wallet objects ----------------------------------------------
  const wrappedOf = new WeakMap();
  const isOurs = new WeakSet();
  const remember = (raw, wrapped) => { apply(wmSet, wrappedOf, [raw, wrapped]); apply(wsAdd, isOurs, [wrapped]); return wrapped; };
  const isObject = (v) => (typeof v === "object" && v !== null) || typeof v === "function";
  const isPlainValue = (v) => !isObject(v) && typeof v !== "symbol";

  // Copies the shape of a wallet object: plain values are read live, functions
  // become guarded calls, and nested objects are left out because they could
  // lead back to the unguarded wallet.
  const wrapApi = (raw, meta, wrapResult, reuse) => {
    if (apply(wsHas, isOurs, [raw])) return raw;
    const known = reuse && apply(wmGet, wrappedOf, [raw]);
    if (known) return known;
    const wrapped = {};
    const seen = { __proto__: null };
    for (let level = raw, depth = 0; level && level !== objectProto && depth < 6; level = getPrototypeOf(level), depth += 1) {
      const names = ownKeys(level);
      for (let i = 0; i < names.length; i += 1) {
        const name = names[i];
        if (typeof name !== "string" || name === "constructor" || name === "__proto__" || seen[name]) continue;
        seen[name] = true;
        let value;
        try { value = raw[name]; } catch { continue; }
        if (typeof value === "function") {
          defineProperty(wrapped, name, { __proto__: null, value: guardCall(raw, value, name, meta, wrapResult), enumerable: true, writable: false, configurable: false });
        } else if (isPlainValue(value)) {
          defineProperty(wrapped, name, { __proto__: null, get: () => { const live = raw[name]; return isPlainValue(live) ? live : undefined; }, enumerable: true, configurable: false });
        }
      }
    }
    objectFreeze(wrapped);
    if (reuse) return remember(raw, wrapped);
    apply(wsAdd, isOurs, [wrapped]);
    return wrapped;
  };
  const wrapConnected = (raw, meta) => {
    if (!isObject(raw)) return raw;
    // Each connect() gets its own wrapper so two networks never share one.
    // A wallet may hand out one object for both.
    return wrapApi(raw, meta, undefined, false);
  };
  const text = (v, fallback) => (typeof v === "string" && v ? apply(slice, v, [0, 80]) : fallback);
  const wrapEntry = (value, key) => {
    if (!isObject(value)) return value;
    const label = typeof key === "string" ? key : "wallet";
    let name;
    let rdns;
    try { name = value.name; rdns = value.rdns; } catch { /* unreadable: use the key */ }
    const meta = { __proto__: null, key: text(rdns, text(label, "wallet")), name: text(name, text(label, "Unnamed wallet")), network: "" };
    const before = apply(wmGet, wrappedOf, [value]) || apply(wsHas, isOurs, [value]);
    const wrapped = wrapApi(value, meta, wrapConnected, true);
    if (!before) queueSeen(meta.name);
    return wrapped;
  };
  let seenText = "";
  const queueSeen = (name) => {
    seenText += (seenText ? "," : "") + toText(name);
    send('{"kind":"wallets","names":[' + seenText + "]}");
  };

  // --- window.midnight -------------------------------------------------------
  const wrapDescriptor = (descriptor, key) => {
    const out = { __proto__: null, enumerable: descriptor.enumerable, configurable: descriptor.configurable };
    if (descriptor.get || descriptor.set) {
      const getter = descriptor.get;
      out.get = getter ? function () { return wrapEntry(apply(getter, this, []), key); } : undefined;
    } else {
      out.value = wrapEntry(descriptor.value, key);
      out.writable = descriptor.writable;
    }
    return out;
  };
  const registry = {};
  const sources = [];
  let sourceCount = 0;
  let started = false;
  const sync = () => {
    for (let s = 0; s < sourceCount; s += 1) {
      const names = ownKeys(sources[s]);
      for (let i = 0; i < names.length; i += 1) {
        if (getOwnPropertyDescriptor(registry, names[i])) continue;
        const descriptor = getOwnPropertyDescriptor(sources[s], names[i]);
        if (descriptor) defineProperty(registry, names[i], wrapDescriptor(descriptor, names[i]));
      }
    }
  };
  const guarded = new ProxyCtor(registry, {
    __proto__: null,
    get(target, key, receiver) { sync(); return reflectGet(target, key, receiver); },
    has(target, key) { sync(); return reflectHas(target, key); },
    ownKeys(target) { sync(); return ownKeys(target); },
    getOwnPropertyDescriptor(target, key) { sync(); return getOwnPropertyDescriptor(target, key); },
    set(target, key, value) {
      const current = getOwnPropertyDescriptor(target, key);
      if (current && !current.configurable && !current.writable) return false;
      return defineProperty(target, key, { __proto__: null, value: wrapEntry(value, key), writable: true, enumerable: current ? current.enumerable : true, configurable: current ? current.configurable : true });
    },
    defineProperty(target, key, descriptor) { return defineProperty(target, key, wrapDescriptor(descriptor, key)); },
  });
  const adopt = (value) => {
    if (value === guarded || !isObject(value)) return;
    started = true;
    const names = ownKeys(value);
    for (let i = 0; i < names.length; i += 1) {
      const descriptor = getOwnPropertyDescriptor(value, names[i]);
      const current = getOwnPropertyDescriptor(registry, names[i]);
      if (!descriptor || (current && !current.configurable)) continue;
      defineProperty(registry, names[i], wrapDescriptor(descriptor, names[i]));
    }
    // A wallet may keep its own reference and add to it later.
    defineProperty(sources, sourceCount, { __proto__: null, value, writable: true, enumerable: true, configurable: true });
    sourceCount += 1;
  };

  const existing = getOwnPropertyDescriptor(win, "midnight");
  if (existing) adopt(win.midnight);
  let installed = false;
  try {
    installed = defineProperty(win, "midnight", {
      __proto__: null,
      get: () => (started ? guarded : undefined),
      set: adopt,
      enumerable: true,
      configurable: false,
    });
  } catch { /* reported below */ }

  // Some wallets install themselves with Object.defineProperty(window,
  // "midnight", …). The property is locked, so that would throw and the wallet
  // would vanish. Route that one call into the guard instead.
  if (installed) {
    const reroute = (holder) => {
      const original = holder.defineProperty;
      const replacement = { defineProperty(target, key, descriptor) {
        if (target === win && key === "midnight" && isObject(descriptor)) {
          adopt(typeof descriptor.get === "function" ? apply(descriptor.get, win, []) : descriptor.value);
          return holder === Reflect ? true : target;
        }
        return apply(original, this, [target, key, descriptor]);
      } }.defineProperty;
      defineProperty(holder, "defineProperty", { __proto__: null, value: replacement, writable: true, enumerable: false, configurable: true });
    };
    reroute(Object);
    reroute(Reflect);
  } else {
    send('{"kind":"unguarded"}');
  }
})();
