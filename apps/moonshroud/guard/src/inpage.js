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
  const sortList = Array.prototype.sort;
  const stopEvent = Event.prototype.stopImmediatePropagation;
  const messageData = getOwnPropertyDescriptor(MessageEvent.prototype, "data").get;
  const messageSource = getOwnPropertyDescriptor(MessageEvent.prototype, "source").get;
  const isTrusted = getOwnPropertyDescriptor(new Event("x"), "isTrusted").get;
  const slice = String.prototype.slice;

  const MAX_TEXT = 4_000_000;
  const MAX_DEPTH = 12;

  const isObject = (v) => (typeof v === "object" && v !== null) || typeof v === "function";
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

  // --- The wallets' own page messages ---------------------------------------
  // Released wallets carry requests from the page to their extension with
  // window.postMessage. Any script can post the same message, which would reach
  // the wallet without touching window.midnight. So those messages are stopped
  // here unless they match a call that was just allowed: same wallet, same
  // method, same arguments, once.
  //
  // On window itself Chrome calls listeners in the order they were added, so
  // this one must be added before the wallets' own. The key in manifest.json
  // sees to that.
  const ONEAM = "com.midnight.1am";
  const LACE = "io.lace.wallet";
  const FREE = { __proto__: null, hintUsage: true, getConnectionStatus: true, getConfiguration: true };
  // 1AM names its arguments; the list puts them back in calling order.
  const oneamCalls = {
    __proto__: null,
    ONEAM_CONNECT: ["connect", "networkId"],
    ONEAM_GET_SHIELDED_BALANCES: ["getShieldedBalances"],
    ONEAM_GET_UNSHIELDED_BALANCES: ["getUnshieldedBalances"],
    ONEAM_GET_DUST_BALANCE: ["getDustBalance"],
    ONEAM_GET_SHIELDED_ADDRESSES: ["getShieldedAddresses"],
    ONEAM_GET_UNSHIELDED_ADDRESS: ["getUnshieldedAddress"],
    ONEAM_GET_DUST_ADDRESS: ["getDustAddress"],
    ONEAM_GET_TX_HISTORY: ["getTxHistory", "pageNumber", "pageSize"],
    ONEAM_BALANCE_UNSEALED_TX: ["balanceUnsealedTransaction", "tx", "options"],
    ONEAM_BALANCE_SEALED_TX: ["balanceSealedTransaction", "tx", "options"],
    ONEAM_MAKE_TRANSFER: ["makeTransfer", "desiredOutputs", "options"],
    ONEAM_MAKE_INTENT: ["makeIntent", "desiredInputs", "desiredOutputs", "options"],
    ONEAM_SIGN_DATA: ["signData", "data", "options"],
    ONEAM_SUBMIT_TRANSACTION: ["submitTransaction", "tx"],
    ONEAM_DECRYPT_TX_OUTPUTS: ["decryptTransactionOutputs", "txHash"],
    ONEAM_GET_CONFIGURATION: ["getConfiguration"],
    ONEAM_GET_CONNECTION_STATUS: ["getConnectionStatus"],
    ONEAM_HINT_USAGE: ["hintUsage", "methodNames"],
  };
  const oneamProofs = { __proto__: null, ONEAM_HAS_HOSTED_PROVING_KEY: true, ONEAM_PROVING_CHECK: true, ONEAM_PROVING_PROVE: true };
  const laceProofs = { __proto__: null, proofCommand: true, checkCircuit: true, proveCircuit: true };
  // Questions Lace asks itself while connecting. They say nothing about the person.
  const laceFree = { __proto__: null, haveAccess: true, checkNetworkSupport: true, getNetworkId: true, isLocked: true };

  const own = (object, key) => {
    const found = getOwnPropertyDescriptor(object, key);
    return found ? found.value : undefined;
  };
  // One text for equal arguments, however the wallet encodes them. Wallets turn
  // bigints into text on the way, so numbers and text compare by their digits.
  const canon = (value, lace) => {
    if (value === undefined) return "u";
    if (value === null) return "null";
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value !== "object") return typeof value === "function" ? "f" : toText("" + value);
    if (isView(value)) return "b" + hex(new U8(apply(viewBuffer, value, []), apply(viewOffset, value, []), apply(viewLength, value, [])));
    let out = "";
    if (isArray(value)) {
      let end = value.length;
      while (end && canon(own(value, "" + (end - 1)), lace) === "u") end -= 1;
      for (let i = 0; i < end; i += 1) out += canon(own(value, "" + i), lace) + ",";
      return "[" + out + "]";
    }
    const tag = lace ? own(value, "__type") : undefined;
    if (tag === "undefined") return "u";
    if (tag === "bigint" || tag === "Buffer") {
      // Anything but text here could turn into one value for this check and
      // another for the wallet.
      const inner = own(value, "value");
      if (typeof inner !== "string") throw new ErrorCtor("unreadable value");
      return tag === "bigint" ? toText(inner) : "b" + inner;
    }
    const keys = apply(sortList, objectKeys(value), []);
    for (let i = 0; i < keys.length; i += 1) {
      const text = canon(own(value, keys[i]), lace);
      if (text !== "u") out += toText(keys[i]) + ":" + text + ",";
    }
    return "{" + out + "}";
  };

  const passes = { __proto__: null };
  const proofs = { __proto__: null };
  const usePass = (wallet, method, args) => {
    if (FREE[method]) return true;
    for (const id in passes) {
      const pass = passes[id];
      if (pass.wallet !== wallet || pass.method !== method || (args !== null && pass.args !== args)) continue;
      // Connecting to Lace can take two rounds, the second after unlocking it.
      if (method !== "connect") delete passes[id];
      return true;
    }
    return false;
  };
  // A method this list does not know can only follow a call it does not know,
  // which the person was warned about before allowing it.
  const useUnknown = (wallet, isKnown) => {
    for (const id in passes) {
      if (passes[id].wallet === wallet && !isKnown(passes[id].method)) { delete passes[id]; return true; }
    }
    return false;
  };
  const oneamKnows = (method) => {
    for (const type in oneamCalls) if (oneamCalls[type][0] === method) return true;
    return method === "getProvingProvider";
  };
  const allowOneam = (type, payload) => {
    if (oneamProofs[type]) return proofs[ONEAM] === true;
    const call = oneamCalls[type];
    if (!call) return useUnknown(ONEAM, oneamKnows);
    const given = isObject(payload) ? objectKeys(payload) : [];
    const args = [];
    for (let i = 1; i < call.length; i += 1) {
      defineProperty(args, i - 1, { __proto__: null, value: isObject(payload) ? own(payload, call[i]) : undefined, writable: true, enumerable: true, configurable: true });
    }
    for (let g = 0; g < given.length; g += 1) {
      let named = false;
      for (let i = 1; i < call.length; i += 1) if (call[i] === given[g]) named = true;
      if (!named) return false;
    }
    return usePass(ONEAM, call[0], canon(args, false));
  };
  const laceMethods = { __proto__: null };
  for (const type in oneamCalls) if (oneamCalls[type][0] !== "decryptTransactionOutputs") laceMethods[oneamCalls[type][0]] = true;
  const laceKnows = (method) => method === "getProvingProvider" || laceMethods[method] === true;
  const allowLace = (channel, method, args) => {
    if (channel === "midnight-authenticator" && method === "requestAccess") return usePass(LACE, "connect", null);
    if (laceFree[method]) return true;
    if (channel !== "midnight-wallet") return false;
    if (laceProofs[method]) return proofs[LACE] === true;
    if (!laceMethods[method] || method === "connect") return useUnknown(LACE, laceKnows);
    return usePass(LACE, method, canon(args, true));
  };
  // Returns the wallet a message must be kept from, or "" to let it through.
  const judge = (data) => {
    if (!isObject(data)) return "";
    if (own(data, "source") === "1am-injected") {
      const type = own(data, "type");
      // 1AM's Cardano side is not Midnight, so it is not guarded here.
      if (typeof type !== "string" || apply(slice, type, [0, 14]) === "ONEAM_CARDANO_") return "";
      return allowOneam(type, own(data, "payload")) ? "" : "1AM";
    }
    const request = own(data, "request");
    const name = isObject(request) ? own(request, "method") : undefined;
    if (typeof name !== "string" || apply(slice, name, [0, 9]) !== "midnight-") return "";
    let cut = 9;
    while (cut < name.length && name[cut] !== "#") cut += 1;
    return allowLace(apply(slice, name, [0, cut]), apply(slice, name, [cut + 1]), own(request, "args")) ? "" : "Lace";
  };
  let told = false;
  apply(listen, win, ["message", (event) => {
    let blocked = "a wallet";
    try {
      if (apply(messageSource, event, []) !== win) return;
      // An event the page builds itself can carry data that reads differently
      // each time, so what is checked here may not be what a wallet gets.
      if (apply(isTrusted, event, [])) blocked = judge(apply(messageData, event, []));
    } catch { /* unreadable: stop it */ }
    if (!blocked) return;
    apply(stopEvent, event, []);
    if (told || blocked === "a wallet") return;
    told = true;
    send('{"kind":"bypass","walletName":' + toText(blocked) + "}");
  }, true]);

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
        if (method === "getProvingProvider") proofs[meta.key] = true;
        else passes[id] = { __proto__: null, wallet: meta.key, method, args: canon(forward, false) };
        let result;
        try {
          result = apply(resolve, P, [apply(fn, owner, forward)]);
        } catch (cause) {
          delete passes[id];
          report(false);
          rejectCall(cause);
          return;
        }
        apply(then, result, [
          (value) => {
            delete passes[id];
            const tx = value !== null && typeof value === "object" ? value.tx : undefined;
            let extra = typeof tx === "string" && tx.length <= MAX_TEXT ? ',"tx":' + toText(tx) : "";
            // Balances the site was allowed to see let the next review say
            // when a request takes nearly all of them.
            if (method === "getUnshieldedBalances" || method === "getShieldedBalances") {
              try { extra = ',"method":' + toText(method) + "," + describe(callMeta) + ',"balances":' + toText(encode(value, 0)); } catch { extra = ""; }
            }
            report(true, extra);
            resolveCall(wrapResult ? wrapResult(value, callMeta) : value);
          },
          (cause) => { delete passes[id]; report(false); rejectCall(cause); },
        ]);
      };
      send('{"kind":"request","id":"' + id + '","method":' + toText(method) + "," + describe(callMeta) + ',"args":' + toText(text) + "}");
    });
  };

  // --- Wrapped wallet objects ----------------------------------------------
  const wrappedOf = new WeakMap();
  const isOurs = new WeakSet();
  const remember = (raw, wrapped) => { apply(wmSet, wrappedOf, [raw, wrapped]); apply(wsAdd, isOurs, [wrapped]); return wrapped; };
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
  // would vanish. Route that call into the guard instead.
  if (installed) {
    const reroute = (holder) => {
      const original = holder.defineProperty;
      const replacement = { defineProperty(target, key, descriptor) {
        if (target === win && key === "midnight" && isObject(descriptor)) {
          adopt(typeof descriptor.get === "function" ? apply(descriptor.get, win, []) : descriptor.value);
          return holder === Reflect ? true : target;
        }
        // A proxy may not swap the value of a locked property, so a wallet
        // that locks its entry (1AM does) would get an error after it was
        // added, and the rest of its script would not run.
        if (target === guarded && isObject(descriptor)) {
          if (holder !== Reflect) apply(original, holder, [registry, key, wrapDescriptor(descriptor, key)]);
          else return defineProperty(registry, key, wrapDescriptor(descriptor, key));
          return target;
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
