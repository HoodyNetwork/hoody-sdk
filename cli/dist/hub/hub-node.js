var wt = (e, t, a) => () => {
  if (e)
    try {
      t = e(e = 0);
    } catch (s) {
      a = [s];
    }
  if (a)
    throw a[0];
  return t;
};

// scripts/term/build/hub-cache.ts
import J from "node:fs";
import xt from "node:os";
import P from "node:path";
function Xe(e) {
  let t = e.XDG_CACHE_HOME;
  if (t && P.isAbsolute(t))
    return P.join(t, "hoody", "hub");
  let a = e.HOME;
  if (a && P.isAbsolute(a) && a !== "/")
    return P.join(a, ".cache", "hoody", "hub");
  return null;
}
function kt() {
  let e = "";
  try {
    e = J.readFileSync("/proc/self/uid_map", "utf8").trim();
  } catch {
    return -1;
  }
  if (/^0\s+0\s+4294967295$/.test(e))
    return -1;
  try {
    return Number(J.readFileSync("/proc/sys/kernel/overflowuid", "utf8").trim());
  } catch {
    return -1;
  }
}
function Tt(e, t = {}) {
  let a = t.user;
  if (a === void 0)
    try {
      a = xt.userInfo().username;
    } catch {
      return !1;
    }
  let s;
  try {
    s = J.readFileSync(t.groupFile ?? "/etc/group", "utf8");
  } catch {
    return !1;
  }
  for (let n of s.split(`
`)) {
    let [o, , r, i = ""] = n.split(":");
    if (r === void 0 || Number(r) !== e || r.trim() === "")
      continue;
    let l = i.split(",").map((d) => d.trim()).filter(Boolean);
    return o === a && l.every((d) => d === a);
  }
  return !1;
}
function Ve(e, t, a, s = kt(), n = Tt) {
  let o = s, r = /* @__PURE__ */ new Set, i = (u) => {
    for (let c = P.dirname(u);; c = P.dirname(c))
      if (r.add(c), c === P.dirname(c))
        break;
  };
  i(P.resolve(e));
  let l;
  try {
    l = J.realpathSync(e);
  } catch {
    throw new G("TERM_HUB_CACHE_UNSAFE", "the cache directory cannot be resolved");
  }
  i(l);
  let d = "remove its group and other write permission, or set XDG_CACHE_HOME to a directory only you can change";
  for (let u of r) {
    let c;
    try {
      c = J.statSync(u);
    } catch {
      throw new G("TERM_HUB_CACHE_UNSAFE", `${u} (above the cache directory) cannot be read`);
    }
    if (t >= 0 && c.uid !== 0 && c.uid !== t && (o < 0 || c.uid !== o))
      throw new G("TERM_HUB_CACHE_UNSAFE", `${u} (above the cache directory) belongs to another user: set XDG_CACHE_HOME to a directory of your own`);
    if (c.mode & 512)
      continue;
    if (c.mode & 2)
      throw new G("TERM_HUB_CACHE_UNSAFE", `${u} (above the cache directory) can be changed by other users: ${d}`);
    if (c.mode & 16 && (a < 0 || c.gid !== a || !n(c.gid)))
      throw new G("TERM_HUB_CACHE_UNSAFE", `${u} (above the cache directory) can be changed by its group: ${d}`);
  }
}
function _e(e) {
  for (let t of St)
    delete e[t];
}
function Je(e) {
  _e(e);
  let t = e[qe];
  if (t === void 0)
    return;
  if (e.BUN_TMPDIR === t)
    delete e.BUN_TMPDIR;
  delete e[qe];
}
var qe = "HOODY_HUB_CACHE", G, St;
var be = wt(() => {
  G = class G extends Error {
    code;
    constructor(e, t) {
      super(`${e}: ${t}`);
      this.code = e;
      this.name = "HubCacheError";
    }
  };
  St = ["OPENTUI_LIB_PATH", "OTUI_ASSET_ROOT"];
});

// scripts/term/build/node-runtime.ts
be();
import Vs from "node:crypto";
import M from "node:fs";
import * as gt from "node:module";
import Js from "node:os";
import Ge from "node:path";
import { pathToFileURL as Qs } from "node:url";

// scripts/term/build/hub-main.ts
be();

// scripts/term/build/hub-store-open.ts
import S from "node:fs";
import D from "node:path";

// scripts/term/build/hub-store.ts
import s0 from "node:crypto";
import Z from "node:fs";
import O from "node:path";

// scripts/term/build/node-ffi.ts
function At(e, t) {
  let a = typeof e === "string" ? e : e instanceof Error ? e.message : "";
  return (typeof t[0] === "string" ? t[0] : t[0]?.type ?? (e instanceof Error ? e.name : void 0)) === "ExperimentalWarning" && /^FFI is an experimental feature/.test(a);
}
function pe() {
  let e = process.getBuiltinModule;
  if (typeof e !== "function")
    return null;
  let t = process.emitWarning;
  process.emitWarning = function(a, ...s) {
    if (At(a, s))
      return;
    return t.call(process, a, ...s);
  };
  try {
    let a = e.call(process, "node:ffi");
    return a && typeof a.dlopen === "function" ? a : null;
  } catch {
    return null;
  } finally {
    process.emitWarning = t;
  }
}

// scripts/term/build/hub-store.ts
class x extends Error {
  code;
  file;
  wrong;
  constructor(e, t, a, s) {
    super(`${e}: ${t}`);
    this.code = e;
    this.file = a;
    this.wrong = s;
    this.name = "HubStoreError";
  }
}
var Et = 1048576, Rt = 8388608, Ot = 4194304, Qe = 448, e0 = 384, Nt = (e, t) => s0.createHash("sha256").update(`${e}\x00${t}`).digest("hex").slice(0, 32);
function fe(e, t, a) {
  if (!e || !O.isAbsolute(e) || e === "/")
    return [];
  let s = Nt(t, a), n = O.join(e, ".hoody-hub", s), o = O.join(e, ".hoody", "hub", s);
  if (!xe(e) && !t0(n))
    return [o];
  return t0(o) ? [n, o] : [n];
}
function t0(e) {
  try {
    return Z.lstatSync(e), !0;
  } catch (t) {
    return !["ENOENT", "ENOTDIR", "ELOOP"].includes(t.code ?? "");
  }
}
function xe(e) {
  try {
    return Z.lstatSync(O.join(e, ".hoody")).isSymbolicLink();
  } catch {
    return !1;
  }
}
var It = (e) => s0.createHash("sha256").update(e).digest("hex").slice(0, 16);
function ve(e) {
  let t = JSON.stringify({ v: 1, n: e.n, t: e.t, key: e.key, op: e.op, value: e.value });
  return `${t.slice(0, -1)},"sum":"${It(t)}"}
`;
}
function Dt(e) {
  let t;
  try {
    t = JSON.parse(e);
  } catch {
    return null;
  }
  if (!t || typeof t !== "object" || Array.isArray(t))
    return null;
  let a = t;
  if (Object.keys(a).join() !== "v,n,t,key,op,value,sum")
    return null;
  if (a.v !== 1 || !Number.isSafeInteger(a.n) || !Number.isSafeInteger(a.t) || typeof a.key !== "string" || a.op !== "set" && a.op !== "del" || typeof a.value !== "string")
    return null;
  let s = { v: 1, n: a.n, t: a.t, key: a.key, op: a.op, value: a.value };
  return ve(s) === e + `
` ? s : null;
}
var N = (e, t, a, s = !1) => {
  throw new x("TERM_STORE_UNSAFE", e, void 0, t !== void 0 && a ? { at: t, how: a, ...s ? { root: s } : {} } : void 0);
};
function Ct(e, t, a, s) {
  if (!O.isAbsolute(t) || !O.isAbsolute(a) || O.resolve(t) !== t || O.resolve(a) !== a)
    N("the store path is not absolute");
  let n = O.relative(a, t);
  if (!n || n.startsWith("..") || O.isAbsolute(n))
    N("the store is not under the home directory");
  let o = [a];
  for (let r of n.split(O.sep))
    o.push(O.join(o[o.length - 1], r));
  o.forEach((r, i) => {
    let l = null;
    try {
      l = e.lstatSync(r);
    } catch {
      l = null;
    }
    if (!l) {
      if (i === 0)
        N("the home directory is missing");
      try {
        e.mkdirSync(r, { mode: Qe });
      } catch (d) {
        if (d.code !== "EEXIST")
          N("a store directory cannot be created", r, "not-made");
      }
      we(e, o[i - 1]), l = e.lstatSync(r);
    }
    if (!l.isDirectory())
      N("an ancestor of the store is not a real directory", r, i === 0 ? "not-home" : l.isSymbolicLink() ? "link" : "not-folder");
    if (l.uid !== s && l.uid !== 0)
      N("an ancestor of the store belongs to another user", r, i === 0 ? "not-home" : "not-yours");
    if ((l.mode & 18) !== 0)
      N("an ancestor of the store can be written by others", r, "writable", l.uid !== s);
    if (i === o.length - 1 && (l.uid !== s || (l.mode & 511) !== Qe))
      N("the store directory is not private to this user", r, l.uid !== s ? "not-yours" : "open-folder");
  });
}
function we(e, t) {
  let a = e.openSync(t, Z.constants.O_RDONLY | Z.constants.O_DIRECTORY | Z.constants.O_NOFOLLOW);
  try {
    e.fsyncSync(a);
  } finally {
    e.closeSync(a);
  }
}
var Mt = ["ELOOP", "EMLINK", "EISDIR", "ENXIO"];
function H(e, t, a, s) {
  let n;
  try {
    n = e.openSync(t, a | Z.constants.O_NOFOLLOW, e0);
  } catch (r) {
    let i = r.code ?? "";
    if (i === "EEXIST")
      return N("a temporary file of the store already exists", t, "not-file");
    if (Mt.includes(i))
      return N("a store file cannot be opened as a plain file", t, "not-file");
    if (i === "EACCES" && Zt(e, t, s))
      return N("a store file belongs to another user", t, "not-yours");
    throw r;
  }
  let o = e.fstatSync(n);
  if (!o.isFile() || o.nlink !== 1 || o.uid !== s || (o.mode & 511) !== e0)
    e.closeSync(n), N("a store file is not a private plain file of this user", t, !o.isFile() || o.nlink !== 1 ? "not-file" : o.uid !== s ? "not-yours" : "open-file");
  return n;
}
function Zt(e, t, a) {
  try {
    return e.lstatSync(t).uid !== a;
  } catch {
    return !1;
  }
}
function a0(e, t, a) {
  let s = H(e, t, Z.constants.O_RDONLY, a), n;
  try {
    n = e.readFileSync(s, "utf8");
  } finally {
    e.closeSync(s);
  }
  let o = /* @__PURE__ */ new Map, r = !1;
  try {
    let i = JSON.parse(n);
    if (i && i.v === 1 && i.keys && typeof i.keys === "object" && !Array.isArray(i.keys) && Object.keys(i).join() === "v,keys") {
      if (r = Object.values(i.keys).every((l) => typeof l === "string"), r)
        for (let [l, d] of Object.entries(i.keys))
          o.set(l, d);
    }
  } catch {
    r = !1;
  }
  if (!r)
    throw new x("TERM_STORE_CORRUPT", "the stored preferences cannot be read", "store.json");
  return o;
}
function he(e, t) {
  let a = { ...Z, ...t.io }, s = t.uid ?? process.getuid?.() ?? -1, n = t.now ?? Date.now, o = t.pid ?? process.pid, r = Z.constants, i = t.limits?.valueMax ?? Et, l = t.limits?.storeMax ?? Rt, d = t.limits?.compactAt ?? Ot;
  if (s < 0)
    N("this platform has no user ids");
  Ct(a, e, t.home, s);
  let u = (_) => O.join(e, _), c = H(a, u("lock"), r.O_RDWR | r.O_CREAT, s), p = !t.tryLock(c), f = /* @__PURE__ */ new Map;
  try {
    for (let [_, h] of a0(a, u("store.json"), s))
      f.set(_, h);
  } catch (_) {
    if (_.code !== "ENOENT")
      throw a.closeSync(c), _;
  }
  let y = /* @__PURE__ */ new Map, A = 0, w = 0, F = !1, v = -1, $e = !1;
  try {
    v = H(a, u("journal.jsonl"), p ? r.O_RDONLY : r.O_RDWR | r.O_APPEND, s);
  } catch (_) {
    if (_.code !== "ENOENT")
      throw a.closeSync(c), _;
    if (!p) {
      try {
        v = H(a, u("journal.jsonl"), r.O_RDWR | r.O_APPEND | r.O_CREAT | r.O_EXCL, s);
      } catch (h) {
        throw a.closeSync(c), h;
      }
      $e = !0;
    }
  }
  if (v >= 0)
    try {
      if ($e)
        a.fsyncSync(v), we(a, e);
      let _ = a.readFileSync(v, "utf8"), h = _.lastIndexOf(`
`) + 1, b = _.slice(0, h);
      F = h < _.length;
      let k = !0;
      for (let R of b === "" ? [] : b.slice(0, -1).split(`
`)) {
        let T = Dt(R);
        if (!T || !k && T.n !== A + 1 || T.n < 1)
          throw new x("TERM_STORE_CORRUPT", "the record of open changes cannot be read", "journal.jsonl");
        if (k = !1, A = T.n, T.op === "set")
          y.set(T.key, T.value);
        else
          y.delete(T.key);
      }
      if (w = Buffer.byteLength(b), F && !p)
        a.ftruncateSync(v, w), a.fsyncSync(v);
    } catch (_) {
      throw a.closeSync(v), a.closeSync(c), _;
    }
  let V = !1, ce = !1, me = () => {
    if (ce)
      throw new x("TERM_STORE_FAILED", "the store is closed");
    if (p)
      throw new x("TERM_STORE_READ_ONLY", "another Hub is open for this account");
    if (V)
      throw new x("TERM_STORE_FAILED", "an earlier write to the store failed");
  }, ge = (_) => {
    try {
      return _();
    } catch (h) {
      if (V = !0, h instanceof x)
        throw h;
      throw new x("TERM_STORE_FAILED", "a write to the store failed");
    }
  }, He = (_, h, b) => {
    if (Buffer.byteLength(h) > i)
      throw new x("TERM_STORE_TOO_LARGE", "a value is too large to keep");
    let k = b + Buffer.byteLength(_);
    for (let [R, T] of y)
      if (R !== _)
        k += Buffer.byteLength(R) + Buffer.byteLength(T);
    for (let [R, T] of f)
      if (R !== _)
        k += Buffer.byteLength(R) + Buffer.byteLength(T);
    if (k > l)
      throw new x("TERM_STORE_TOO_LARGE", "the store is full");
  }, ze = (_, h) => {
    let b = u(`${_}.${o}.tmp`), k = H(a, b, r.O_WRONLY | r.O_CREAT | r.O_EXCL, s), R = Buffer.byteLength(h), T = !1;
    try {
      try {
        if (a.writeSync(k, h) !== R)
          throw new x("TERM_STORE_FAILED", "a write to the store was cut short");
        a.fsyncSync(k);
      } finally {
        a.closeSync(k);
      }
      a.renameSync(b, u(_)), T = !0;
    } finally {
      if (!T)
        try {
          a.unlinkSync(b);
        } catch {}
    }
    return we(a, e), R;
  }, Ye = () => {
    let _ = A, h = [...y].map(([b, k]) => ve({ v: 1, n: ++_, t: n(), key: b, op: "set", value: k })).join("");
    w = ze("journal.jsonl", h), A = _, a.closeSync(v), v = H(a, u("journal.jsonl"), r.O_RDWR | r.O_APPEND, s);
  }, Ke = (_, h, b) => {
    if (me(), h === "set")
      He(_, b, Buffer.byteLength(b));
    ge(() => {
      let k = ve({ v: 1, n: A + 1, t: n(), key: _, op: h, value: b }), R = a.writeSync(v, k);
      if (R !== Buffer.byteLength(k))
        throw new x("TERM_STORE_FAILED", "a write to the store was cut short");
      if (a.fsyncSync(v), A += 1, w += R, h === "set")
        y.set(_, b);
      else
        y.delete(_);
      if (w > d)
        try {
          Ye();
        } catch {
          V = !0;
        }
    });
  }, We = (_) => {
    ge(() => {
      ze("store.json", JSON.stringify({ v: 1, keys: Object.fromEntries(_) }));
    }), f.clear();
    for (let [h, b] of _)
      f.set(h, b);
  };
  return {
    readOnly: p ? "busy" : null,
    droppedTail: F,
    journalGet: (_) => y.get(_) ?? null,
    journalKeys: () => [...y.keys()],
    journalSet: (_, h) => {
      Ke(_, "set", h);
    },
    journalDel: (_) => {
      if (y.has(_))
        Ke(_, "del", "");
      else
        me();
    },
    get: (_) => f.get(_) ?? null,
    keys: () => [...f.keys()],
    set(_, h) {
      me(), He(_, h, Buffer.byteLength(h)), We(new Map(f).set(_, h));
    },
    del(_) {
      if (me(), !f.has(_))
        return;
      let h = new Map(f);
      h.delete(_), We(h);
    },
    failed: () => V,
    refresh() {
      if (!p || ce)
        return !1;
      let _;
      try {
        _ = a0(a, u("store.json"), s);
      } catch {
        return !1;
      }
      f.clear();
      for (let [h, b] of _)
        f.set(h, b);
      return !0;
    },
    close() {
      if (ce)
        return;
      try {
        if (!p && !V && v >= 0 && w > 0)
          ge(Ye);
      } catch {}
      if (ce = !0, v >= 0)
        try {
          a.closeSync(v);
        } catch {}
      try {
        a.closeSync(c);
      } catch {}
    }
  };
}
async function ke() {
  let e = process.platform === "darwin" ? "libSystem.B.dylib" : "libc.so.6", t = 2, a = 4;
  if (typeof globalThis.Bun < "u") {
    let { dlopen: o } = await import("bun:ffi"), r = o(e, { flock: { args: ["i32", "i32"], returns: "i32" } });
    return (i) => r.symbols.flock(i, 6) === 0;
  }
  let s = pe();
  if (!s)
    throw Error("TERM_HUB_NODE_FFI: no node:ffi in this Node");
  let n = s.dlopen(e, { flock: { arguments: ["i32", "i32"], return: "i32" } }).functions.flock;
  return (o) => n(o, 6) === 0;
}

// scripts/term/build/hub-store-open.ts
var Lt = 3, Pt = /^(store\.json|journal\.jsonl)\.unreadable-(\d+)$/, jt = /^(store\.json|journal\.jsonl)\.\d+\.tmp$/, n0 = (e) => {
  let t = S.openSync(e, S.constants.O_RDONLY | S.constants.O_DIRECTORY);
  try {
    S.fsyncSync(t);
  } finally {
    S.closeSync(t);
  }
};
function Ut(e, t, a, s) {
  let n = S.constants, o = -1;
  try {
    if (o = S.openSync(D.join(e, "lock"), n.O_RDWR | n.O_NOFOLLOW), !a(o))
      return null;
    let r = S.readdirSync(e).map((d) => Pt.exec(d)).filter((d) => !!d && d[1] === t).sort((d, u) => Number(d[2]) - Number(u[2])).map((d) => d[0]), i = Math.max(0, Math.floor(s()));
    while (S.existsSync(D.join(e, `${t}.unreadable-${i}`)))
      i += 1;
    let l = `${t}.unreadable-${i}`;
    S.renameSync(D.join(e, t), D.join(e, l));
    for (let d of r.slice(0, Math.max(0, r.length - (Lt - 1))))
      try {
        S.unlinkSync(D.join(e, d));
      } catch {}
    return n0(e), l;
  } catch {
    return null;
  } finally {
    if (o >= 0)
      try {
        S.closeSync(o);
      } catch {}
  }
}
function Bt(e) {
  let t = !1;
  try {
    for (let a of S.readdirSync(e))
      if (jt.test(a))
        try {
          S.unlinkSync(D.join(e, a)), t = !0;
        } catch {}
    if (t)
      n0(e);
  } catch {}
}
function Ft(e) {
  try {
    return S.lstatSync(D.join(e, "journal.jsonl")).size > 0;
  } catch (t) {
    return t.code !== "ENOENT";
  }
}
function o0(e) {
  let t = e.now ?? Date.now, a = t(), [s = null, n] = fe(e.home, e.apiOrigin, e.uid), o = (l, d = [], u) => ({ area: null, openedAt: a, notice: { reason: l, dir: s, files: d, ...u ? { wrong: u } : {} }, close() {} });
  if (!s || !e.home)
    return o("no-home");
  if (n !== void 0 && xe(e.home))
    return o("unsafe", [], { at: D.join(e.home, ".hoody"), how: "moved" });
  let r = n !== void 0 && Ft(n) ? { older: n } : {}, i = [];
  for (let l = 0;l < 3; l++) {
    let d;
    try {
      d = he(s, { home: e.home, tryLock: e.tryLock, now: t, ...e.pid !== void 0 ? { pid: e.pid } : {}, ...e.io ? { io: e.io } : {} });
    } catch (c) {
      if (c instanceof x && c.code === "TERM_STORE_UNSAFE")
        return o("unsafe", [], c.wrong);
      if (!(c instanceof x) || c.code !== "TERM_STORE_CORRUPT")
        return o("failed");
      let p = c.file;
      if (!p || i.some((y) => y.file === p))
        return o("unreadable", p ? [{ file: p, keptAs: null }] : []);
      let f = Ut(s, p, e.tryLock, t);
      if (f === null)
        return o("unreadable", [{ file: p, keptAs: null }]);
      i.push({ file: p, keptAs: f });
      continue;
    }
    if (d.readOnly === null)
      Bt(s);
    let u = i.length ? { reason: "reset", dir: s, files: i, ...d.readOnly === "busy" ? { busy: !0 } : {}, ...r } : d.readOnly === "busy" ? { reason: "busy", dir: s, files: [], ...r } : r.older !== void 0 ? { reason: "older", dir: s, files: [], ...r } : null;
    return { area: d, openedAt: a, notice: u, close: () => {
      d.close();
    } };
  }
  return o("unreadable");
}
var Gt = { "store.json": "preferences", "journal.jsonl": "the list of changes still open" }, $t = {
  "not-home": ["is not a home folder of your own", () => "Set HOME to your own home folder (the folder itself, not a link to it)"],
  "not-folder": ["is not a real folder", (e) => `Rename ${e}`],
  link: ["is a link, not the folder itself", (e) => `Put the folder itself back at ${e}`],
  moved: ["is a link now, and the Hub data saved for your account lies behind it", (e) => `Put the folder itself back at ${e}`],
  "not-yours": ["belongs to another user", (e) => `Run sudo chown "$(id -un)" ${e}`],
  writable: ["can be changed by other users", (e, t) => `Run ${t}chmod go-w ${e}`],
  "open-folder": ["is not private to you", (e) => `Run chmod 700 ${e}`],
  "open-file": ["is not private to you", (e) => `Run chmod 600 ${e}`],
  "not-file": ["is not a plain file of yours", (e) => `Rename ${e}`],
  "not-made": ["could not be made", (e) => `Check that you can write in the folder above ${e}`]
}, Ht = /^[\w./@%+:,-]+$/;
function zt(e) {
  if (/\p{C}/u.test(e.at))
    return null;
  let [t, a] = $t[e.how], s = Ht.test(e.at) ? e.at : `'${e.at.replaceAll("'", "'\\''")}'`, n = e.how === "not-file" && D.basename(e.at) === "journal.jsonl" ? " It holds the list of changes still open: check those changes yourself." : "";
  return `hoody hub: ${e.at} ${t}, so the Hub does not use it. Nothing is kept between runs and changes are off. ${a(s, e.root ? "sudo " : "")}, then start the Hub again.${n}`;
}
var r0 = (e) => `Changes that were still open are also listed in ${D.join(e, "journal.jsonl")}, in the Hub's other folder for your account. The Hub does not show them: check them yourself, then rename that file.`;
function Se(e) {
  if (!e)
    return null;
  if (e.reason === "older")
    return `hoody hub: ${r0(e.older ?? "")}`;
  let t = Yt(e, e.reason);
  return e.older === void 0 ? t : `${t} ${r0(e.older)}`;
}
function Yt(e, t) {
  switch (t) {
    case "no-home":
      return "hoody hub: no home directory was found, so nothing is kept between runs and changes are off.";
    case "unsafe":
      return (e.wrong && zt(e.wrong)) ?? "hoody hub: the folder for the saved Hub data is not private to you (owner or permissions), so it is not used. Nothing is kept between runs and changes are off.";
    case "failed":
      return `hoody hub: the saved Hub data in ${e.dir ?? "your home directory"} could not be opened (no permission, a disk error, or a full or read-only disk), so it is not used. Nothing is kept between runs and changes are off.`;
    case "busy":
      return "hoody hub: another Hub is open for this account, so changes are off in this one.";
    case "unreadable":
      return `hoody hub: the saved Hub data in ${e.dir ?? "your home directory"} could not be read${e.files.length ? ` (${e.files.map((a) => a.file).join(", ")})` : ""} and was left as it is. Nothing is kept between runs and changes are off. Close any other Hub and start again.`;
    case "reset": {
      let a = e.files.map((r) => Gt[r.file]).join(" and "), s = e.files.map((r) => D.join(e.dir ?? "", r.keptAs ?? r.file)).join(", "), n = e.files.some((r) => r.file === "journal.jsonl") ? " A change that was still open when the Hub last closed is no longer listed: check it yourself." : "", o = e.busy ? " Another Hub is open for this account, so changes are off in this one." : "";
      return `hoody hub: the saved ${a} could not be read and started again empty. The old file is kept as ${s}.${n}${o}`;
    }
  }
}
var Kt = {
  "no-home": "Nothing is kept between runs",
  unsafe: "Saved Hub data is not used",
  unreadable: "Saved Hub data could not be read",
  failed: "Saved Hub data could not be opened",
  reset: "Saved Hub data started again empty",
  busy: "Another Hub is open",
  older: "Older changes to check"
};
function i0(e) {
  let t = Se(e);
  if (!e || t === null)
    return null;
  let a = t.replace(/^hoody hub: /, "");
  return { title: Kt[e.reason], body: a.charAt(0).toUpperCase() + a.slice(1) };
}
var Te = "term.resume", Wt = /^[a-z][a-z0-9-]{0,31}$/, qt = /^(?:all|[0-9a-f]{24})$/, l0 = (e) => {
  if (!e || typeof e !== "object" || Array.isArray(e))
    return {};
  let t = e;
  return { ...typeof t.page === "string" && Wt.test(t.page) ? { page: t.page } : {}, ...typeof t.realmId === "string" && qt.test(t.realmId) ? { realmId: t.realmId } : {} };
};
function d0(e) {
  if (!e)
    return {};
  try {
    return l0(JSON.parse(e.get(Te) ?? "null"));
  } catch {
    return {};
  }
}
function u0(e, t) {
  if (!e || e.readOnly !== null || e.failed())
    return !1;
  let a = JSON.stringify(l0(t));
  try {
    if (e.get(Te) !== a)
      e.set(Te, a);
    return !0;
  } catch {
    return !1;
  }
}

// scripts/term/build/hub-main.ts
function Xt(e) {
  return { area: e.area, openedAt: e.openedAt, notice: i0(e.notice) };
}
function Vt(e, t, a) {
  if (t.ok !== !0)
    return !1;
  let s = Jt(t, a);
  try {
    return u0(e.area, { ...t.lastView?.page ? { page: t.lastView.page } : {}, realmId: s });
  } catch {
    return !1;
  }
}
function Jt(e, t) {
  let a = e.lastView?.realm;
  return typeof a === "string" && (a === "all" || /^[0-9a-f]{24}$/.test(a)) ? a : t;
}
function Qt(e) {
  if ((e.NO_COLOR ?? "") !== "" || e.TERM === "dumb")
    return "mono";
  if (e.HUB_TERM_COLOUR === "truecolor" || e.HUB_TERM_COLOUR === "ansi256" || e.HUB_TERM_COLOUR === "ansi16" || e.HUB_TERM_COLOUR === "mono")
    return e.HUB_TERM_COLOUR;
  if (e.COLORTERM === "truecolor" || e.COLORTERM === "24bit" || /-(direct|truecolor)$/.test(e.TERM ?? ""))
    return "truecolor";
  if (/-256colou?r$/.test(e.TERM ?? ""))
    return "ansi256";
  return "ansi16";
}
function c0(e, t) {
  let a = process, s = e.map((o) => [o, a.listeners(o)]);
  for (let [o, r] of s)
    for (let i of r)
      a.off(o, i);
  for (let o of e)
    a.on(o, t);
  let n = !0;
  return () => {
    if (!n)
      return;
    n = !1;
    for (let o of e)
      a.off(o, t);
    for (let [o, r] of s)
      for (let i of r)
        a.on(o, i);
  };
}
var ea = ["uncaughtException", "unhandledRejection"];
function ta(e) {
  return c0(ea, () => {
    try {
      e();
    } catch {}
  });
}
var m0 = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 };
function aa(e) {
  let t = Object.keys(m0).map((a) => c0([a], () => {
    try {
      e(a);
    } catch {}
  }));
  return () => {
    for (let a of t)
      a();
  };
}
function sa(e, t) {
  if (!t && e.reason === "expired")
    return { code: 2, line: "hoody hub: your sign-in has expired. Run `hoody login`, then `hoody hub` again." };
  return null;
}
function ra(e, t) {
  let a = !0, s = (n) => {
    if (a && (typeof n === "string" ? n.includes("\x03") : n.includes(3)))
      t();
  };
  return e.on("data", s), e.resume(), { drawn: () => {
    a = !1;
  }, off: () => {
    a = !1, e.off("data", s);
  } };
}
async function _0(e) {
  let { stdin: t, stdout: a } = process;
  if (!t.isTTY || !a.isTTY)
    return process.stderr.write(`hoody hub: needs an interactive terminal (TERM_HUB_NO_TTY)
`), 2;
  let s = Qt(process.env), n = e.demo ? void 0 : e.store, o = n ? Se(n.notice) : null;
  if (o)
    process.stderr.write(o + `
`);
  let r = new AbortController, i = !1, l = null, d = ta(() => {
    i = !0, r.abort();
  }), u;
  try {
    u = await e.load();
  } catch (y) {
    throw d(), y;
  }
  Je(process.env);
  let c = null, p = aa((y) => {
    c ??= y, r.abort();
  });
  t.setRawMode(!0);
  let f = ra(t, () => {
    c ??= "SIGINT", r.abort();
  });
  try {
    let y = await (e.demo ? u.mountDemoHub.bind(u) : u.mountTerminalHub.bind(u))({
      client: await e.client(),
      context: e.context,
      ...e.route ? { route: e.route } : {},
      ...n ? { store: Xt(n) } : {},
      io: {
        cells: { write: (w) => {
          f.drawn(), a.write(w);
        } },
        input: { onData: (w) => {
          let F = (v) => w(v.toString("utf8"));
          return t.on("data", F), () => {
            t.off("data", F);
          };
        } },
        size: () => ({ cols: a.columns ?? 80, rows: a.rows ?? 24 }),
        onResize: (w) => (a.on("resize", w), () => {
          a.off("resize", w);
        }),
        colourTier: s
      },
      onSetDefault: e.onSetDefault ?? (async () => {}),
      ...e.webOrigin ? { webOrigin: e.webOrigin } : {},
      signal: r.signal
    });
    if (i) {
      if (y.ok !== !1)
        l = "hoody hub: stopped after an error (TERM_HUB_UNCAUGHT)";
      return y.exitCode || 1;
    }
    if (n)
      Vt(n, y, e.context.realmId);
    if (c !== null)
      return 128 + m0[c];
    let A = sa(y, e.demo === !0);
    if (A)
      return l = A.line, A.code;
    return y.exitCode;
  } catch {
    return process.stderr.write(`hoody hub: could not start (TERM_HUB_MOUNT_REFUSED)
`), 1;
  } finally {
    if (f.off(), p(), d(), t.isTTY)
      try {
        t.setRawMode(!1);
      } catch {}
    if (l)
      process.stderr.write(l + `
`);
    if (t.pause(), n)
      try {
        n.close();
      } catch {}
    if (o)
      process.stderr.write(o + `
`);
  }
}

// scripts/term/build/hub-store-logout.ts
import ua from "node:fs";

// src/term/env/secret-shaped.ts
var Ae = /(?:\bhdy_[A-Za-z0-9_-]{8,}|\bhbk_[A-Za-z0-9_-]{8,}|\bBearer\s+\S{8,}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{16,})/;

// src/term/app/boot-keys.ts
var Ee = "term.boot_keys", f0 = 8, na = /^[A-Za-z0-9_-]{1,64}$/, oa = "hub.v3.changes", ia = "attempt\x02", la = "term.direct.boot-token-mint:", Re = (e) => !!e && typeof e === "object" && !Array.isArray(e), da = /^hoody-agent auto term [a-z0-9]{10}$/, h0 = (e) => Re(e) && Object.keys(e).every((t) => ["id", "alias", "expires_at", "at"].includes(t)) && typeof e.id === "string" && na.test(e.id) && typeof e.alias === "string" && da.test(e.alias) && typeof e.expires_at === "string" && e.expires_at.length <= 40 && Number.isFinite(Date.parse(e.expires_at)) && typeof e.at === "number" && Number.isFinite(e.at) && e.at >= 0;
function Oe(e) {
  let t;
  try {
    t = e.get(Ee);
  } catch {
    return null;
  }
  if (t === null)
    return [];
  if (Ae.test(t))
    return null;
  let a;
  try {
    a = JSON.parse(t);
  } catch {
    return null;
  }
  return Array.isArray(a) && a.length <= f0 && a.every(h0) ? [...a].sort((s, n) => s.at - n.at) : null;
}
function p0(e, t) {
  if (e.readOnly !== null || e.failed() || t.length > f0 || !t.every(h0))
    return !1;
  let a = JSON.stringify(t);
  if (Ae.test(a))
    return !1;
  try {
    e.set(Ee, a);
  } catch {
    return !1;
  }
  let s;
  try {
    s = e.get(Ee);
  } catch {
    return !1;
  }
  return s === a;
}
function y0(e) {
  let t;
  try {
    t = e.journalGet(oa);
  } catch {
    return 1;
  }
  if (t === null)
    return 0;
  let a;
  try {
    a = JSON.parse(t);
  } catch {
    return 1;
  }
  if (!Array.isArray(a))
    return 1;
  return a.filter((s) => Re(s) && typeof s.id === "string" && s.id.startsWith(ia) && Re(s.meta) && typeof s.meta.base === "string" && s.meta.base.startsWith(la)).length;
}
async function g0(e, t, a, s, n = Date.now) {
  if (e !== "rw")
    return { revoked: 0, left: null, ok: !1 };
  let o = Oe(t);
  if (o === null)
    return { revoked: 0, left: null, ok: !1 };
  let r = o.filter((l) => Date.parse(l.expires_at) > n());
  if (r.length !== o.length) {
    if (!p0(t, r))
      return { revoked: 0, left: o.length, ok: !1 };
    o = r;
  }
  let i = 0;
  while (o.length > Math.max(0, s)) {
    let l = o[0], d;
    try {
      d = await a(l.id);
    } catch {
      d = "failed";
    }
    if (d !== "gone")
      return { revoked: i, left: o.length, ok: !1 };
    let u = o.slice(1);
    if (!p0(t, u))
      return { revoked: i + 1, left: o.length, ok: !1 };
    o = u, i++;
  }
  return { revoked: i, left: o.length, ok: !0 };
}

// scripts/term/build/hub-store-logout.ts
var j = (e, t = 0, a = 0, s = 0) => ({ state: e, revoked: t, left: a, open: s }), b0 = ["none", "done", "kept", "unreadable", "busy"];
async function v0(e) {
  let t = j("none");
  if (!e.uid || !e.home)
    return t;
  for (let a of fe(e.home, e.apiOrigin, e.uid)) {
    let s = await ca(a, e.home, e);
    t = j(b0.indexOf(s.state) > b0.indexOf(t.state) ? s.state : t.state, t.revoked + s.revoked, t.left + s.left, t.open + s.open);
  }
  return t;
}
async function ca(e, t, a) {
  try {
    ua.lstatSync(e);
  } catch (n) {
    return j(n.code === "ENOENT" ? "none" : "unreadable");
  }
  let s;
  try {
    s = he(e, { home: t, tryLock: a.tryLock, ...a.now ? { now: a.now } : {}, ...a.io ? { io: a.io } : {} });
  } catch {
    return j("unreadable");
  }
  try {
    if (s.readOnly !== null)
      return j("busy", 0, Oe(s)?.length ?? 0);
    let n = y0(s), o = await g0("rw", s, a.revoke, 0, a.now);
    if (o.left === null)
      return j("unreadable", 0, 0, n);
    return j(o.ok && o.left === 0 && n === 0 ? "done" : "kept", o.revoked, o.left, n);
  } catch {
    return j("unreadable");
  } finally {
    try {
      s.close();
    } catch {}
  }
}

// scripts/term/build/demo-answers.ts
var m = (e) => new Date(e).toISOString();
var ne = [
  { id: "7a0000000000000000000001", family: "7f0000000000000000000001", title: "Small", label: "Server slice", cents: 600, cpu: 2, ram: 4, disk: 40, computers: 5, snaps: 3, net: 500, aliases: 10, bots: 25, shares: 5, tier: "plus", mult: 2, about: "A first server of your own.", features: ["2 CPU cores", "4 GB memory", "40 GB disk"] },
  { id: "7a0000000000000000000002", family: "7f0000000000000000000002", title: "Medium", label: "Server slice", cents: 1200, cpu: 4, ram: 8, disk: 80, computers: 10, snaps: 5, net: 1000, aliases: 25, bots: 50, shares: 5, tier: "plus", mult: 3, about: "Room for a few busy computers.", features: ["4 CPU cores", "8 GB memory", "80 GB disk"] },
  { id: "7a0000000000000000000003", family: "7f0000000000000000000003", title: "Large", label: "Server slice", cents: 3900, cpu: 8, ram: 32, disk: 320, computers: 25, snaps: 10, net: 1000, aliases: 50, bots: 100, shares: 25, tier: "pro", mult: 5, about: "For teams and heavy workloads.", features: ["8 CPU cores", "32 GB memory", "320 GB disk"] }
], L0 = (e) => ({ cpu_cores: e.cpu, ram_gb: e.ram, disk_limit_gb: e.disk, disk_io_read_mib: 400, disk_io_write_mib: 200, network_limit_mbps: e.net, max_computers: e.computers, snapshots_per_computer: e.snaps, ai_multiplier: e.mult }), w0 = () => ({
  requested_locale: "en",
  plans: ne.map((e, t) => ({
    id: e.id,
    family_id: e.family,
    type: "slice",
    sort_order: t + 1,
    price_cents_per_month: e.cents,
    hold_days: 7,
    resources: L0(e),
    max_proxy_aliases: e.aliases,
    max_bot_urls: e.bots,
    max_storage_shares: e.shares,
    ai_tier: e.tier,
    text: { title: e.title, description: e.about, type_label: e.label, features: e.features },
    text_locales: { title: "en", description: "en", type_label: "en", features: "en" }
  }))
}), x0 = (e) => ({ family_id: e.family, title: e.title, type_label: e.label, price_cents_per_month: e.cents, hold_days: 7, resources: L0(e), max_proxy_aliases: e.aliases, max_bot_urls: e.bots, max_storage_shares: e.shares, ai_tier: e.tier }), ma = (e) => [
  { id: "7b0000000000000000000012", plan_id: ne[2].id, state: "active", server_id: "5e0000000000000000000012", server_name: "n12", anchor_day: 10, auto_renew: !0, paid_through: m(e + 1555200000), active_operation_id: null, delete_at: null, created_at: m(e - 6220800000), updated_at: m(e - 1036800000), plan: x0(ne[2]) },
  { id: "7b0000000000000000000007", plan_id: ne[1].id, state: "active", server_id: "5e0000000000000000000007", server_name: "fra-7", anchor_day: 3, auto_renew: !0, paid_through: m(e + 777600000), active_operation_id: null, delete_at: null, created_at: m(e - 4406400000), updated_at: m(e - 1814400000), plan: x0(ne[1]) }
], Ne = (e, t, a, s, n) => ({
  cpu: { model: e, cores: t, threads: t * 2, score: null, score_type: null },
  ram: { capacity_gb: a, type: "ECC DDR4", speed_mhz: 3200 },
  disks: { config: s.map(([o, r]) => ({ count: o, capacity_gb: r, type: "NVMe", interface: "NVMe", model: "Enterprise NVMe" })), total_gb: s.reduce((o, [r, i]) => o + r * i, 0), summary: s.map(([o, r]) => `${o} x ${r} GB NVMe`).join(" + ") },
  network: { bandwidth_mbps: n, bandwidth_formatted: n >= 1000 ? `${n / 1000} Gbps` : `${n} Mbps`, traffic_tb: null, traffic_unlimited: !0 },
  additional: { ipv4_count: 1, ipv6_enabled: !0 }
}), _a = (e) => Object.fromEntries(Object.entries(e).map(([t, a]) => [t, { price: a, hold_days: 1, total_first_payment: a }])), Ie = (e) => ({ prices: e, setup_fee: "0.00", setup_fee_cents: 0, price_tiers: _a(e) }), pa = () => [
  {
    id: "5e00000000000000000000a1",
    name: "Singapore M",
    country: "SG",
    region: "West Region",
    city: "Jurong",
    datacenter: "SIN-2",
    model: "AMD EPYC 7313P",
    is_vm: !1,
    category: "general",
    featured: !0,
    popularity_rank: 1,
    setup_time_minutes: 30,
    delivery_hours: 0,
    discount: null,
    pricing: Ie({ "30": "79.00", "90": "225.15", "365": "853.20" }),
    specs: Ne("AMD EPYC 7313P", 16, 64, [[2, 960]], 1000)
  },
  {
    id: "5e00000000000000000000a2",
    name: "Frankfurt L",
    country: "DE",
    region: "Hesse",
    city: "Frankfurt",
    datacenter: "FRA-1",
    model: "AMD EPYC 7443P",
    is_vm: !1,
    category: "compute",
    featured: !1,
    popularity_rank: 2,
    setup_time_minutes: 30,
    delivery_hours: 0,
    discount: null,
    pricing: Ie({ "30": "129.00", "90": "367.65", "365": "1393.20" }),
    specs: Ne("AMD EPYC 7443P", 24, 128, [[2, 1920]], 1000)
  },
  {
    id: "5e00000000000000000000a3",
    name: "Tokyo M",
    country: "JP",
    region: "Chiba",
    city: "Inzai",
    datacenter: "TYO-3",
    model: "Intel Xeon E-2388G",
    is_vm: !1,
    category: "general",
    featured: !1,
    popularity_rank: 3,
    setup_time_minutes: 45,
    delivery_hours: 0,
    discount: null,
    pricing: Ie({ "30": "89.00", "90": "253.65", "365": "961.20" }),
    specs: Ne("Intel Xeon E-2388G", 8, 64, [[2, 960]], 1000)
  }
], k0 = (e, t, a) => ({
  id: t,
  current: a.current === !0,
  active: !0,
  method: a.method,
  client: a.client,
  client_name: a.name,
  user_agent: a.agent,
  created_at: m(e - a.madeDays * 86400000),
  created_ip: a.ip,
  created_country: a.country,
  last_refreshed_at: m(e - a.seenMin * 60000),
  last_ip: a.ip,
  last_country: a.country,
  expires_at: m(e + 2592000000),
  ended_at: null,
  end_reason: null,
  ended_by_session_id: null,
  ended_by_current: !1,
  auth_tokens_created: { count: 0, tokens: [] }
}), fa = (e) => [
  { id: "8c0000000000000000000001", event: "login", outcome: "success", ip_address: "203.0.113.24", country: "SG", client: "Hoody CLI", created_at: m(e - 720000) },
  { id: "8c0000000000000000000002", event: "login", outcome: "success", ip_address: "203.0.113.24", country: "SG", client: "Firefox on Linux", created_at: m(e - 172800000) },
  { id: "8c0000000000000000000003", event: "two_factor_enabled", outcome: "success", ip_address: "203.0.113.24", country: "SG", client: "Firefox on Linux", created_at: m(e - 3456000000) },
  { id: "8c0000000000000000000004", event: "password_changed", outcome: "success", ip_address: "198.51.100.7", country: "DE", client: "Safari on macOS", created_at: m(e - 8294400000) }
], Q = (e, t) => ({ status: "ok", percent_used: e, resets_at: m(t + 86400000 - t % 86400000) }), ye = (e, t, a, s, n) => ({
  id: `8e00000000000000000000${t.toString(16).padStart(2, "0")}`,
  event_type: a,
  resource_type: "computer",
  resource_id: "c0a7150000000000000000a1",
  user_id: "64f0ada00000000000000001",
  payload: n,
  realm_ids: ["f1f1f1f1f1f1f1f1f1f1f1f1"],
  created_at: m(e - s * 60000),
  event: a,
  eventId: `8e00000000000000000000${t.toString(16).padStart(2, "0")}`,
  timestamp: m(e - s * 60000),
  data: n,
  cursor: null,
  schema_version: 1,
  change_id: null,
  operation_id: null,
  project_id: "6a0000000000000000000001",
  computer_id: "c0a7150000000000000000a1",
  all_realms: !1,
  visibility: "full",
  cause_event_id: null,
  actor: { kind: "user", id: "64f0ada00000000000000001" },
  ephemeral: !1
}), ha = (e) => [
  ye(e, 1, "computer.snapshot.created", 95, { id: "c0a7150000000000000000a1", name: "atlas", snapshot: "before-upgrade" }),
  ye(e, 2, "computer.running", 420, { id: "c0a7150000000000000000a1", name: "atlas", status: "running" }),
  ye(e, 3, "computer.stopped", 422, { id: "c0a7150000000000000000a1", name: "atlas", status: "stopped" }),
  ye(e, 4, "computer.ssh_key.added", 4320, { id: "c0a7150000000000000000a1", name: "atlas" })
], g = (e, t, a) => ({ path: e, match: new RegExp("^" + e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), data: t, ...a ? { extra: a } : {} }), z = (e, t, a) => ({ path: e, match: new RegExp("^" + e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(":id", "[0-9a-f]{24}") + "$"), data: a, sample: t }), P0 = (e) => new URLSearchParams(e.replace(/#.*$/s, "").split("?")[1] ?? ""), j0 = [
  { n: 1, subject: "My computer is slow since this morning", category: "computers", status: "waiting_user", unread: !0, thread: [
    ["you", 300, `Since about 08:00 UTC atlas takes a long time to open files, and the terminal lags.
Nothing changed on my side.`],
    ["support", 50, `Thanks for the details. A disk on its host was busy with a check, which finished an hour ago.
Could you try again and tell us whether it is back to normal?`]
  ] },
  { n: 2, subject: "How do I put my own domain on a program?", category: "networking", status: "open", unread: !1, thread: [
    ["you", 1560, "I would like my-app.example.com to open the web program on atlas. Where do I set that up?"]
  ] },
  { n: 3, subject: "Can one Bot answer in two Telegram groups?", category: "bots", status: "closed", unread: !1, closedMin: 7170, thread: [
    ["you", 8640, "Can one Bot answer in two Telegram groups, or do I need a second Bot?"],
    ["support", 8545, "One Bot can answer in both. Add it to the second group, then let the group in from the Bot's Chat apps tab."],
    ["you", 7180, "That worked, thank you!"]
  ] }
], Me = (e) => `6d1c${e.toString(16).padStart(20, "0")}`, ya = (e, t) => `6d1d${(e * 256 + t).toString(16).padStart(20, "0")}`, U0 = (e, t) => {
  let a = e.thread[0], s = e.thread[e.thread.length - 1];
  return {
    id: Me(e.n),
    subject: e.subject,
    category: e.category,
    status: e.status,
    terminal: !1,
    unread: e.unread,
    created_at: m(t - a[1] * 60000),
    last_message_at: m(t - s[1] * 60000),
    closed_at: e.closedMin === void 0 ? null : m(t - e.closedMin * 60000),
    reopenable: e.status === "closed"
  };
};
function ga(e, t) {
  let a = P0(t), s = a.get("status"), n = Number(a.get("limit") ?? 20);
  return { tickets: j0.filter((r) => !s || r.status === s).map((r) => U0(r, e)).slice(0, Number.isInteger(n) && n > 0 ? n : 20), next_cursor: null };
}
function ba(e, t) {
  let a = t.replace(/[?#].*$/s, "").split("/")[3], s = j0.find((r) => Me(r.n) === a);
  if (!s)
    return;
  let n = Number(P0(t).get("before_seq") ?? 1 / 0), o = s.thread.map(([r, i, l], d) => ({ id: ya(s.n, d + 1), seq: d + 1, from: r, body: l, created_at: m(e - i * 60000) })).filter((r) => r.seq < n).reverse();
  return { ticket: U0(s, e), messages: o, has_older: !1 };
}
var oe = "6a0000000000000000000002", Ce = "6a0000000000000000000003", B0 = ["6a0000000000000000000001", oe, Ce], le = (e, t) => e.replace(/[?#].*$/s, "").split("/")[t] ?? "", T0 = "64f0ada00000000000000002";
function va(e, t) {
  let a = le(t, 2);
  if (!B0.includes(a))
    return;
  let s = a === oe ? [{ id: "9a0000000000000000000002", project_id: a, user_id: T0, permission_level: "edit", created_at: m(e - 777600000), updated_at: m(e - 777600000), user: { id: T0, username: "grace", alias: "Grace" } }] : [];
  return { permissions: s, pagination: { total: s.length, page: 1, limit: 100, totalPages: s.length ? 1 : 0 } };
}
var S0 = "hub-ip-203-0-113-0-24";
function wa(e, t) {
  let a = le(t, 2);
  if (!B0.includes(a))
    return;
  return a === "6a0000000000000000000001" ? { project: a, groups: {}, permissions: {}, default: "allow", enable_proxy: !0, schema_version: 2, file_version: 0, etag: "file:v0" } : { project: a, groups: { [S0]: { type: "ip", range: "203.0.113.0/24" } }, permissions: { [S0]: { "*": !0, logs: !0 } }, default: "deny", enable_proxy: !0, schema_version: 2, file_version: 2, etag: "file:v2" };
}
function xa(e, t) {
  let a = le(t, 2), s = a === "5e0000000000000000000012" ? "n12" : a === "5e0000000000000000000007" ? "fra-7" : a === "5e0000000000000000000003" ? "ash-3" : null;
  return s ? { commands: [], server_info: { id: a, name: s, is_ready: !0, rental_status: "rented" } } : void 0;
}
var C = (e) => Math.round(e * 1073741824), ee = (e, t) => Math.round(e / t * 1000) / 10;
function ka(e, t) {
  let a = le(t, 2), s = { ts: m(e - 4000), cache_age_ms: 4000, stale: !1 };
  if (a === "5e0000000000000000000012")
    return {
      scope: "server",
      ...s,
      uptime_s: 2257200,
      cores: 16,
      load: { 1: 0.82, 5: 0.74, 15: 0.69 },
      cpu: { busy_pct: 9.5 },
      mem: { used_bytes: C(21.3), total_bytes: C(64), pct: ee(21.3, 64) },
      swap: { used_bytes: 0, total_bytes: C(4) },
      storage: { used_bytes: C(312), total_bytes: C(1000), pct: ee(312, 1000) }
    };
  let n = (o, r, i, l, d, u, c) => ({
    scope: "subserver",
    ...s,
    health: "ok",
    cpu: { usage_cores: r, usage_pct: ee(r, o), limit_cores: o },
    mem: { used_bytes: C(l), limit_bytes: C(i), pct: ee(l, i) },
    disk: { used_bytes: C(u), limit_bytes: C(d), pct: ee(u, d) },
    pids: { current: c, max: 8192 },
    io: { read_bytes: C(u / 8), write_bytes: C(u / 20) }
  });
  if (a === "5e0000000000000000000007")
    return n(4, 0.6, 8, 2.4, 80, 22, 412);
  if (a === "5e0000000000000000000003")
    return n(4, 0.3, 8, 2.1, 160, 18, 96);
  return;
}
var Ta = [
  [2, "GET", "/api/v1/computers", 200, "cli"],
  [6, "GET", "/api/v1/proxy/aliases", 200, "cli"],
  [11, "GET", "/api/v1/users/auth/me", 200, "cli"],
  [24, "GET", "/api/v1/support/tickets", 200, "web"],
  [38, "GET", "/api/v1/computers/c0a7150000000000000000a1/snapshots", 200, "web"],
  [47, "POST", "/api/v1/proxy/aliases", 409, "web"],
  [96, "POST", "/api/v1/computers/c0a7150000000000000000a1/snapshots", 201, "web"],
  [180, "GET", "/api/v1/projects", 200, "web"],
  [300, "POST", "/api/v1/support/tickets", 201, "web"],
  [1560, "POST", "/api/v1/support/tickets", 201, "web"]
], Sa = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", F0 = (e) => Ta.map(([t, a, s, n, o], r) => ({
  id: `8f00000000000000000000${(r + 1).toString(16).padStart(2, "0")}`,
  user_id: "64f0ada00000000000000001",
  realm_id: null,
  method: a,
  path: s,
  status_code: n,
  ip_address: "203.0.113.24",
  user_agent: o === "cli" ? "hoody-cli" : Sa,
  created_at: m(e - t * 60000)
})), G0 = [
  [95, "Snapshot of atlas is ready", "The snapshot before-upgrade of atlas is ready. You can restore it from the computer's Snapshots tab.", "SUCCESS", "STATUS_UPDATE"],
  [300, "Computer ember did not start", "ember on fra-7 did not start. Open its logs to see why, then start it again from Computers.", "ERROR", "STATUS_UPDATE"],
  [420, "Computer atlas is running", "atlas started again on n12.", "SUCCESS", "STATUS_UPDATE"],
  [422, "Computer atlas stopped", "atlas was stopped from the Hub.", "INFO", "STATUS_UPDATE"],
  [1200, "Maintenance on fra-7 finished", "fra-7 restarted for maintenance. Its computers were back within ten minutes.", "INFO", "MAINTENANCE"],
  [2880, "Computer harbor is running", "harbor finished being created and is running on ash-3.", "SUCCESS", "STATUS_UPDATE"],
  [4320, "SSH key added to atlas", "A new SSH key can now sign in to atlas.", "INFO", "STATUS_UPDATE"],
  [8640, "Computer fjord paused", "fjord was paused. Resume it from Computers when you need it again.", "INFO", "STATUS_UPDATE"]
], $0 = (e) => `4e0d${(e + 1).toString(16).padStart(20, "0")}`, H0 = (e) => G0.map(([t, a, s, n, o], r) => ({
  id: $0(r),
  title: a,
  message: s,
  severity: n,
  type: o,
  is_public: !1,
  is_global: !1,
  expires_at: null,
  created_at: m(e - t * 60000),
  updated_at: m(e - Math.max(0, t - 10) * 60000),
  is_read: !0,
  read_at: m(e - Math.max(0, t - 10) * 60000)
})), Aa = (e) => ({ unread_count: 0, is_capped: !1, unread_cap: 99, latest_id: $0(0), latest_created_at: m(e - G0[0][0] * 60000), poll_interval_seconds: 300 }), Ea = ["k7m2q9xa", "maya-builds"], Ra = ["hoody", "admin", "support", "referral", "staff"], Oa = ["team", "help"], Na = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b" }, A0 = (e) => {
  let t = (s) => s.replace(/[0-9]+$/, ""), a = (s) => s.replace(/[0-9]/g, (n) => Na[n] ?? n);
  return [e, t(e), a(e), t(a(e)), a(t(e)), t(a(t(e)))].filter((s) => s !== "");
}, Ia = (e) => {
  let t = A0(e.replace(/-/g, ""));
  return t.some((a) => Ra.some((s) => a.includes(s))) || [...t, ...e.split("-").flatMap(A0)].some((a) => Oa.includes(a));
};
function Da(e, t) {
  let a = (new URLSearchParams(t.replace(/#.*$/s, "").split("?")[1] ?? "").get("code") ?? "").trim().toLowerCase();
  if (a.length < 4 || a.length > 20 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a))
    return { code: null, valid: !1, available: !1, reason: "REFERRAL_CODE_INVALID" };
  if (Ia(a))
    return { code: a, valid: !1, available: !1, reason: "REFERRAL_CODE_RESERVED" };
  let s = Ea.includes(a);
  return { code: a, valid: !0, available: !s, reason: s ? "REFERRAL_CODE_TAKEN" : null };
}
var z0 = {
  "github-token": "demo-sample-value-not-a-real-key",
  "deploy.notes": "Deploy from main after review, never Friday.",
  "db-password": '{"_enc":1,"alg":"AES-GCM-256","kdf":"PBKDF2","hash":"SHA-512","iter":600000,"salt":"MaETHXNJifSFMrhX/xguFRP7+jIIPRmBudS+B20my0I=","iv":"VN7p5GGkMMSovKOU","ct":"ypq2fSKUlfJr9FngxnsU1Pa6kOf0CT3+rRlP7O1YgoeOW/iGt6Q=","impl":"webcrypto","rng":"webcrypto"}'
}, Ca = Object.freeze([
  g("/wallet/balances", () => ({ general_balance: "42.50", referral_credit: "12.40", referral_credit_owed: "0.00", ai_limit: "10.00", ai_usage: "3.18", ai_remaining: "6.82", ai_reserved: "0.00", ai_usage_status: "live" })),
  g("/wallet/payment-availability", () => ({ card: { enabled: !0, min_usd: 5, max_usd: 2000 }, crypto: { enabled: !0, min_usd: 10, max_usd: 5000 }, ai_credit_fee_bps: 0 })),
  g("/subserver-plans", w0),
  g("/meta/subserver-plans", w0),
  g("/subserver-subscriptions", ma, { total: 2, limit: 50, offset: 0 }),
  g("/servers/available", pa),
  g("/offers", () => []),
  g("/rentals", () => []),
  g("/reservations", () => [], { total: 0, limit: 200, offset: 0 }),
  g("/pools", () => []),
  g("/users/me/free-tier-status", () => ({ free_eligible: !0, free_ineligibility_reason: null, free_ineligibility_detail: null, free_server_waiting: !1, claim_check: null, gate_enabled: !1, unlocked: !0, has_free_server: !0, can_claim: !1, claim_blocked_reason: "already_claimed", signup_code_failed: !1, hold: null })),
  g("/users/me/free-ai-usage", (e) => ({ servers: [{ server: { id: "5e0000000000000000000003", name: "ash-3" }, status: "ok", as_of: m(e - 120000), lanes: { chat: Q(34, e), decisions: Q(12, e), search: Q(8, e), speech: Q(0, e), transcription: Q(0, e) } }], truncated: !1 })),
  g("/users/auth/me", (e) => ({
    id: "64f0ada00000000000000001",
    username: "ada",
    email: "ada@example.com",
    alias: "Ada",
    is_banned: !1,
    email_verified: !0,
    signup_method: "email",
    avatar_url: null,
    created_at: m(e - 10368000000),
    updated_at: m(e - 3456000000),
    pending_email: null,
    pending_email_expires_at: null,
    email_change_undo_until: null,
    pending_pool_invitations: 0,
    support_reply_email: !0,
    support_reply_email_stored: !1
  })),
  g("/users/auth/2fa/status", (e) => ({ enabled: !0, verified: !0, enabled_at: m(e - 3456000000), backup_codes_remaining: 8, require_for_tokens: !1 })),
  g("/users/auth/sessions", (e) => ({ sessions: [
    k0(e, "8a0000000000000000000001", { current: !0, method: "device", client: "cli", name: "Hoody CLI", agent: "hoody-cli", country: "SG", ip: "203.0.113.24", madeDays: 0, seenMin: 1 }),
    k0(e, "8a0000000000000000000002", { method: "two_factor", client: "web", name: "Firefox on Linux", agent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", country: "SG", ip: "203.0.113.24", madeDays: 2, seenMin: 190 })
  ], next_cursor: null })),
  g("/users/me/security-history", fa, { metadata: { total: 4, page: 1, limit: 100, pages: 1 } }),
  g("/ip", (e) => ({ ip: "203.0.113.24", user_agent: "hoody-cli", headers: {}, referer: "", timestamp: m(e), is_logged: !1, protocol: "https", ip_info: null })),
  g("/bot-urls", () => ({ bot_urls: [], next_cursor: null })),
  g("/bot-urls/suggest-label", () => ({ label: "amber-falcon-river-k7m2q", url: "https://amber-falcon-river-k7m2q.bots.demo.invalid" })),
  g("/events", ha, void 0),
  g("/support/tickets", ga),
  z("/support/tickets/:id", `/support/tickets/${Me(1)}`, ba),
  g("/abuse-notices", () => [], { pagination: { page: 1, limit: 100, total: 0, has_more: !1 } }),
  z("/projects/:id/permissions", "/projects/6a0000000000000000000001/permissions", va),
  z("/projects/:id/proxy/permissions", "/projects/6a0000000000000000000001/proxy/permissions", wa),
  z("/servers/:id/available-commands", "/servers/5e0000000000000000000012/available-commands", xa),
  z("/rentals/:id/runtime", "/rentals/5e0000000000000000000012/runtime", ka),
  z("/computers/:id/proxy/permissions", "/computers/c0a7150000000000000000a1/proxy/permissions", ja),
  g("/users/auth/activity", F0),
  g("/notifications", H0),
  g("/notifications/summary", Aa),
  g("/referrals/me/codes/check", Da)
]), Ma = [
  { spec: "hoody-ai/hoody-free", display_name: "Hoody Free" },
  { spec: "hoody-ai/hoody-fast", display_name: "Hoody Fast" }
], Za = ["computer_binding", "gate_envelope", "session_state", "turn_idempotency"];
function La(e) {
  switch (e) {
    case "/version":
      return {
        version: "1.0.0",
        api_version: "1",
        supported: ["1"],
        available: ["1"],
        pinned_realm: null,
        session_protocol_version: 3,
        capabilities: Za.map((t) => ({ name: t, supported: !0, available: !0 }))
      };
    case "/health":
      return { status: "ok", service: "hoody-agent" };
    case "/computers":
      return { items: [], meta: { total: 0, page: 1, limit: 1 } };
    case "/acp/agents":
      return { report: { agents: [] } };
    case "/tools":
      return { items: [{ name: "bash", description: "Run a shell command.", read_only: !1 }, { name: "read_file", description: "Read a file.", read_only: !0 }, { name: "edit_file", description: "Change part of a file.", read_only: !1 }], meta: { total: 3 } };
    case "/hoody/auth/status":
      return { auth_active: !0, account_id: "64f0ada00000000000000001", owner_fingerprint: "demo-owner", restriction: "none", identity_unavailable: !1, last_error: null };
    case "/providers":
      return { providers: [{ id: "hoody-ai", prefix: "hoody-ai/", display_name: "Hoody AI", status: { state: "ready", via: "included" } }] };
    case "/models":
      return { models: Ma };
    case "/agents":
      return { items: [{ name: "bot", model: "" }, { name: "general", model: "hoody-ai/hoody-free", is_configured_default: !0 }, { name: "researcher", model: "hoody-ai/hoody-fast" }] };
    default:
      return;
  }
}
function Y0(e, t, a) {
  if (e !== "GET")
    return null;
  let s = t.replace(/[?#].*$/s, ""), n = new URLSearchParams(t.replace(/#.*$/s, "").split("?")[1] ?? ""), o = (l, d) => {
    let u = n.get(l);
    return u !== null && u !== d;
  };
  if (s === "/proxy/aliases" && o("computer_id", "c0a7150000000000000000a1"))
    return { statusCode: 200, message: "OK", data: { aliases: [] } };
  if (s === "/vault/keys" && o("realm_id", "f1f1f1f1f1f1f1f1f1f1f1f1"))
    return { statusCode: 200, message: "OK", data: [] };
  if (s === "/vault/keys" && !n.has("realm_id"))
    return { statusCode: 200, message: "OK", data: [{ key: "hoody.realm-aliases", realm_id: "", metadata: null, size_bytes: 113, created_at: m(a - 3456000000), updated_at: m(a - 720000) }] };
  if (s === "/vault/stats" && !n.has("realm_id"))
    return { statusCode: 200, message: "OK", data: { total_keys: 1, total_size_bytes: 113, total_size_mb: 0.00010776519775390625, limit_mb: 50, used_percentage: 0, remaining_mb: 50 } };
  if (s === "/vault/stats" && o("realm_id", "f1f1f1f1f1f1f1f1f1f1f1f1"))
    return { statusCode: 200, message: "OK", data: { total_keys: 0, total_size_bytes: 0, total_size_mb: 0, limit_mb: 50, used_percentage: 0, remaining_mb: 50 } };
  let r = Ca.find((l) => l.match.test(s));
  if (!r)
    return null;
  if (r.path === "/events") {
    let l = Date.parse(n.get("start_date") ?? ""), d = Date.parse(n.get("end_date") ?? ""), c = (o("computer_id", "c0a7150000000000000000a1") ? [] : r.data(a, t)).filter((p) => {
      let f = Date.parse(p.created_at);
      return !(f < l) && !(f > d);
    });
    return { statusCode: 200, message: "OK", data: { events: c, pagination: { total: c.length, limit: 200, offset: 0, has_more: !1, next_cursor: null, latest_cursor: null } } };
  }
  if (r.path === "/users/auth/activity") {
    let l = Date.parse(n.get("start_date") ?? ""), d = Date.parse(n.get("end_date") ?? ""), u = Number(n.get("min_status")) || 0, c = (n.get("method") ?? "").toUpperCase(), p = Number(n.get("limit")) || 50, f = F0(a).filter((A) => {
      let w = Date.parse(A.created_at);
      return !(w < l) && !(w > d) && A.status_code >= u && (!c || A.method === c);
    });
    return { statusCode: 200, message: "OK", ...{ metadata: { total: f.length, page: 1, limit: p, pages: 1 } }, data: (Number(n.get("page")) || 1) > 1 ? [] : f.slice(0, p) };
  }
  if (r.path === "/notifications") {
    let l = Number(n.get("limit")) || 20, d = Number(n.get("page")) || 1, u = H0(a).filter((p) => n.get("unread_only") === "true" ? !p.is_read : n.get("read_only") === "true" ? p.is_read : !0);
    return { statusCode: 200, message: "OK", ...{ pagination: { total: u.length, page: d, limit: l, totalPages: Math.ceil(u.length / l), next_cursor: null } }, data: u.slice((d - 1) * l, d * l) };
  }
  let i = r.data(a, t);
  if (i === void 0)
    return null;
  return { statusCode: 200, message: "OK", ...r.extra ?? {}, data: i };
}
var Pa = /^([0-9a-f]{24})-([0-9a-f]{24})-([a-z]+)-(\d+)\.[a-z0-9-]+\.demo\.invalid$/, E0 = "f2f2f2f2f2f2f2f2f2f2f2f2", K = "c0a7150000000000000000b2", B = "c0a715000000000000000107", Ze = "c0a715000000000000000118", K0 = "c0a7150000000000000000c3", W0 = "c0a7150000000000000000d4", q0 = "c0a7150000000000000000e5", X0 = "c0a7150000000000000000f6", Rr = {
  ["c0a7150000000000000000a1"]: "atlas",
  [K]: "borealis",
  [K0]: "cedar",
  [W0]: "dune",
  [q0]: "ember",
  [X0]: "fjord",
  [B]: "granite",
  [Ze]: "harbor"
}, V0 = {
  ["c0a7150000000000000000a1"]: { project: "6a0000000000000000000001", version: 3, deny: !0, ranges: ["198.51.100.0/24", "203.0.113.0/24"] },
  [K]: { project: oe, version: 2, ranges: ["192.0.2.0/24"] },
  [K0]: { project: "6a0000000000000000000001", version: 0 },
  [W0]: { project: Ce, version: 1, deny: !0, mine: "203.0.113.24" },
  [q0]: { project: oe, version: 1, proxyOff: !0 },
  [X0]: { project: "6a0000000000000000000001", version: 0 },
  [B]: { project: oe, version: 2, deny: !0, ranges: ["203.0.113.0/24"] },
  [Ze]: { project: Ce, version: 1, deny: !0, ranges: ["198.51.100.0/24"] }
}, J0 = (e) => {
  let t = V0[e];
  return t === void 0 ? void 0 : t.version > 0 ? "applied" : "missing";
};
function ja(e, t) {
  let a = le(t, 2), s = V0[a];
  if (!s)
    return;
  let n = {}, o = {}, r = (i, l) => {
    n[i] = { type: "ip", range: l }, o[i] = { "*": !0, logs: !0 };
  };
  if (s.mine)
    r("hub-my-ip", `${s.mine}/32`);
  for (let i of s.ranges ?? [])
    r(`hub-ip-${i.replace(/[./]/g, "-")}`, i);
  return {
    project: s.project,
    computer: a,
    groups: n,
    permissions: o,
    default: s.deny ? "deny" : "inherit",
    ...s.proxyOff ? { enable_proxy: !1 } : {},
    hooks: {},
    schema_version: 2,
    file_version: s.version,
    etag: `file:v${s.version}`
  };
}
var Q0 = [
  { computer: "c0a7150000000000000000a1", id: "support-desk", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d01", realm: "f1f1f1f1f1f1f1f1f1f1f1f1", role: "Answers support mail", session: "s-support-desk", running: !0, atLimit: !1, lastMin: 4, madeDays: 34, instructions: "Answer support mail politely and briefly. Tag anything about failed sign-ins for me." },
  { computer: "c0a7150000000000000000a1", id: "release-notes", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d02", realm: "f1f1f1f1f1f1f1f1f1f1f1f1", role: "Drafts release notes", session: "s-release-notes", running: !1, atLimit: !1, lastMin: 1560, madeDays: 21, instructions: "Each week, draft release notes from the merged changes and save them in notes/." },
  { computer: K, id: "inbox-triage", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d03", realm: E0, role: "Sorts the shared inbox", session: "s-inbox-triage", running: !0, atLimit: !1, lastMin: 12, madeDays: 12, instructions: "Sort the shared inbox into bugs, support and other, and flag anything urgent." },
  { computer: B, id: "error-watch", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d04", realm: E0, role: "Watches new errors", session: "s-error-watch", running: !1, atLimit: !0, lastMin: 4320, madeDays: 9, instructions: "Watch new errors and tell me when one is still open after a day." }
], et = (e, t) => ({
  id: e.id,
  uid: e.uid,
  name: e.id,
  role: e.role,
  realm: e.realm,
  model: "hoody-ai/hoody-free",
  session_id: e.session,
  turn_running: e.running,
  queued: 0,
  last_activity: m(t - e.lastMin * 60000),
  autonomy: { used: e.atLimit ? 20 : 3, max: 20 },
  channels: []
}), Ua = (e, t) => ({
  ...et(e, t),
  instructions: e.instructions,
  yolo: !1,
  guardrails: "",
  guardrail_check: "strict",
  revision: 1,
  routing: { mode: "off" },
  async: !1,
  wait_seconds: 0,
  open_delegates: 0,
  created: m(t - e.madeDays * 86400000)
}), Ba = {
  "support-desk": [
    ["user", 180, "Answer the new support mail and tag anything about failed sign-ins for me."],
    ["bot", 176, 'Done: 6 messages answered. 2 are tagged "sign-in" for you to look at.'],
    ["user", 30, "Thanks. Keep the replies short, three sentences at most."],
    ["bot", 4, "Understood. Every reply stays at three sentences or fewer."]
  ],
  "release-notes": [
    ["user", 1566, "Draft the release notes for this week."],
    ["bot", 1560, "The draft is in notes/release-1.4.md: 3 new features and 2 fixes, each with one line."]
  ],
  "inbox-triage": [
    ["user", 120, "Sort what came in this morning."],
    ["bot", 117, "14 messages sorted: 5 bugs, 7 support, 2 other. One support message is marked urgent."],
    ["bot", 12, "3 new messages sorted into support."]
  ],
  "error-watch": [
    ["bot", 4360, "Error 1042 was fixed the same day."],
    ["bot", 4320, "Error 1043 is still open after a day. I have reached my limit of actions and wait for you."]
  ]
}, Fa = (e, t) => ({
  items: (Ba[e.id] ?? []).map(([a, s, n], o) => ({ seq: o + 1, role: a, text: n, at: m(t - s * 60000) })),
  has_more: !1
}), Ga = {
  settings: {},
  effective: { lang: { value: "en", source: "default" }, max_channels: { value: 4, source: "default" }, rate_bot_per_day: { value: 200, source: "default" }, channels_paused: { value: !1, source: "default" } }
};
function $a(e, t, a, s) {
  let n = /^\/bots\/([a-z0-9-]+)(\/[a-z-]+)?$/.exec(t), o = n ? Q0.find((r) => r.computer === e && r.id === n[1] && (a === null || a === "all" || a === r.realm)) : void 0;
  if (!n || !o)
    return;
  switch (n[2]) {
    case void 0:
      return Ua(o, s);
    case "/log":
      return Fa(o, s);
    case "/archive":
      return { items: [], has_more: !1 };
    case "/delegates":
      return { items: [], meta: { total: 0 } };
    case "/channels":
      return { items: [] };
    case "/channel-settings":
      return Ga;
    default:
      return;
  }
}
var R0 = {
  ["c0a7150000000000000000a1"]: [["Weekly plan", "Work", 12], ["Deploy checklist", "Work", 95], ["Reading list", "Personal", 420], ["Meeting notes on the start page", "Work", 1560], ["Trip ideas", "Personal", 5760, !1], ["Backup schedule", "Projects", 12960]],
  [K]: [["Staging release notes", "Work", 40], ["User feedback", "Work", 300], ["Launch timeline", "Projects", 4320]],
  [B]: [["Error export format", "Work", 180], ["Weekly report outline", "Work", 2880]]
}, O0 = (e) => `0a1b2c3d4e5f6a7b8c9d${e.toString(16).padStart(4, "0")}`, Ha = (e) => `0b${e.slice(2)}`;
function za(e, t, a) {
  let s = Ha(e);
  if (t === "/capabilities")
    return { service: "hoody-notes", version: "1", features: ["recent"] };
  if (t === "/me")
    return { userId: "64f0ada00000000000000001", notebookId: s, role: "owner" };
  if (t !== `/notebooks/${s}/recent`)
    return;
  let n = Object.keys(R0).indexOf(e) + 1;
  return {
    notebookId: s,
    partial: !1,
    create: { parentId: O0(n * 256), sectionName: "Work" },
    items: (R0[e] ?? []).map(([o, r, i, l], d) => ({ nodeId: O0(n * 256 + d + 1), name: o, sectionName: r, changedAt: m(a - i * 60000), hasBody: l !== !1 }))
  };
}
var Ya = [
  { computer: "c0a7150000000000000000a1", id: "5c7e0a10-3b1d-4f6a-9d21-0c5b7a9e1f01", name: "Nightly backup", cron: "0 2 * * *", human: "Every day at 02:00", command: "restic backup ~/projects", enabled: !0, lastMin: 420, exit: 0, everyMin: 1440 },
  { computer: B, id: "5c7e0a10-3b1d-4f6a-9d21-0c5b7a9e1f02", name: "Weekly error report", cron: "0 8 * * 1", human: "Every Monday at 08:00", command: "python3 reports/weekly.py", enabled: !0, lastMin: 4320, exit: 1, everyMin: 10080 },
  { computer: K, id: "5c7e0a10-3b1d-4f6a-9d21-0c5b7a9e1f03", name: "Renew certificates", cron: "30 4 1 * *", human: "On day 1 of every month at 04:30", command: "certbot renew", enabled: !1, lastMin: 31680, exit: 0, everyMin: 43200 }
], Ka = ["entries_all", "next_runs", "history_persisted"], N0 = (e) => e.lastMin + 43200;
function Wa(e, t, a, s) {
  if (t === "/health")
    return { status: "ok" };
  if (t === "/info")
    return { service: "hoody-cron", features: Ka, utc_offset_seconds: 0 };
  let n = Ya.filter((i) => i.computer === e), o = (i, l = 0) => {
    let d = s - (i.lastMin + l * i.everyMin) * 60000;
    return { run_id: l === 0 ? `r-${i.id.slice(-4)}` : `r-${i.id.slice(-4)}-${l}`, entry_id: i.id, user: "user", status: "finished", started_at: m(d), finished_at: m(d + 42000), exit_code: l === 0 ? i.exit : 0 };
  };
  if (t === "/runs")
    return { runs: n.filter((l) => a.get("entry_id") === null || a.get("entry_id") === l.id).flatMap((l) => Array.from({ length: 20 }, (d, u) => u).filter((d) => l.lastMin + d * l.everyMin < N0(l)).map((d) => o(l, d))).sort((l, d) => Date.parse(d.started_at) - Date.parse(l.started_at)).slice(0, Math.min(Math.max(Math.floor(Number(a.get("limit") ?? 100)) || 100, 1), 500)) };
  let r = /^\/users\/user\/entries\/([0-9a-f-]{36})$/.exec(t);
  if (r) {
    let i = n.find((d) => d.id === r[1]);
    if (!i)
      return;
    let l = m(s - N0(i) * 60000);
    return {
      id: i.id,
      user: "user",
      revision: i.id.replace(/-/g, "").padEnd(64, "0"),
      name: i.name,
      comment: null,
      schedule: i.cron,
      schedule_human: i.human,
      command: i.command,
      enabled: i.enabled,
      expired: !1,
      expires_at: null,
      created_at: l,
      updated_at: l,
      revision_seen_at: l,
      run_reports: !0,
      tz_override: !1,
      next_runs: i.enabled ? [m(s - i.lastMin * 60000 + i.everyMin * 60000)] : null,
      last_run: o(i)
    };
  }
  if (t !== "/entries")
    return;
  return {
    total: n.length,
    job_lines: 0,
    unreadable_users: [],
    entries: n.map((i) => ({
      type: "managed",
      user: "user",
      id: i.id,
      name: i.name,
      command: i.command,
      schedule: i.cron,
      schedule_human: i.human,
      enabled: i.enabled,
      next_runs: i.enabled ? [m(s - i.lastMin * 60000 + i.everyMin * 60000)] : [],
      last_run: o(i)
    }))
  };
}
var tt = [
  { computer: "c0a7150000000000000000a1", file: "deploy-site.ts", label: "Deploy site", about: "Builds the site and puts it online." },
  { computer: "c0a7150000000000000000a1", file: "rotate-logs.ts", label: "Rotate logs", about: "Archives old logs." },
  { computer: B, file: "health-check.ts", label: "Health check", about: "Asks every part of my-app whether it works." }
], Le = {
  "deploy-site.ts": [[48, "POST", 200, 11840], [135, "POST", 200, 12310], [330, "POST", 200, 10920], [545, "POST", 200, 13400], [1120, "POST", 200, 11250], [1330, "POST", 200, 12060]],
  "rotate-logs.ts": [[390, "POST", 200, 340]],
  "health-check.ts": Array.from({ length: 24 }, (e, t) => t === 9 || t === 10 ? [10 + t * 57, "GET", 500, 180 + t, "Error: my-app answered 503"] : [10 + t * 57, "GET", 200, 380 + t * 37 % 90])
}, te = 3600000, at = (e) => e >= 500 ? "failed" : e === 401 || e === 403 ? "turned_away" : "ok", Pe = (e) => `/${e.file.replace(/\.ts$/, "")}`, st = (e, t) => (Le[e.file] ?? []).map(([a, s, n, o, r], i, l) => ({
  executionId: `exec-${e.file.replace(/\.ts$/, "")}-${l.length - i}`,
  receivedAt: m(t - a * 60000),
  method: s,
  path: Pe(e),
  status: n,
  durationMs: o,
  outcome: at(n),
  ...r ? { error: r } : {}
})), I0 = (e, t) => e.length === 0 ? null : e[Math.ceil(t / 100 * e.length) - 1], D0 = (e) => {
  let t = e.map((a) => a[3]).sort((a, s) => a - s);
  return { calls: e.length, failed: e.filter((a) => at(a[2]) === "failed").length, p50Ms: I0(t, 50), p95Ms: I0(t, 95) };
};
function qa(e, t, a) {
  let s = Math.floor(a / te) * te - 23 * te, n = (Le[e.file] ?? []).filter((r) => a - r[0] * 60000 >= s), o = Array.from({ length: 24 }, (r, i) => {
    let l = s + i * te;
    return { start: m(l), ...D0(n.filter((d) => a - d[0] * 60000 >= l && a - d[0] * 60000 < l + te)) };
  });
  return { scriptPath: t, hours: o, totals: D0(n), coverage: { complete: !0, sampled: n.length } };
}
function Xa(e, t, a, s) {
  let n = Date.parse(a.get("since") ?? ""), o = Date.parse(a.get("until") ?? ""), r = st(e, s), i = r.filter((c) => (a.get("status") !== "failed" || c.outcome === "failed") && !(Date.parse(c.receivedAt) < n) && !(Date.parse(c.receivedAt) > o)), l = a.get("before");
  if (l) {
    let c = i.findIndex((p) => p.executionId === l);
    i = c < 0 ? [] : i.slice(c + 1);
  }
  let d = Math.min(Math.max(Math.floor(Number(a.get("limit") ?? 50)) || 50, 1), 500), u = i.slice(0, d);
  return { scriptPath: t, resolvedPath: `default/1/${e.file}`, executions: u, next: i.length > d ? u[u.length - 1].executionId : null, coverage: { since: r[r.length - 1]?.receivedAt ?? null, logging: "on" } };
}
var Va = ["revisions", "history", "env", "executions", "tests", "publishable"], Ja = {
  "deploy-site.ts": { rev: "d3e1a7c09b4f6215", madeDays: 30, savedDays: 2, text: [
    "// @label Deploy site",
    "// @description Builds the site and puts it online.",
    'import { $ } from "bun";',
    "",
    'const SITE = "/home/ada/projects/site";',
    "",
    "export default async function () {",
    "  await $`npm run build`.cwd(SITE);",
    "  await $`cp -r dist/. /srv/app/public/`.cwd(SITE);",
    "  return Response.json({ deployed: true, at: new Date().toISOString() });",
    "}",
    ""
  ].join(`
`) },
  "rotate-logs.ts": { rev: "6a0e9d3b71c4f282", madeDays: 14, savedDays: 14, text: [
    "// @label Rotate logs",
    "// @description Archives old logs.",
    'import { mkdir, readdir, rename, stat } from "node:fs/promises";',
    "",
    'const LOGS = "/var/log";',
    'const ARCHIVE = "/var/log/archive";',
    "const WEEK = 7 * 24 * 60 * 60 * 1000;",
    "",
    "export default async function () {",
    "  await mkdir(ARCHIVE, { recursive: true });",
    "  const archived: string[] = [];",
    "  for (const name of await readdir(LOGS)) {",
    '    if (!name.endsWith(".log")) continue;',
    '    const { mtimeMs } = await stat(LOGS + "/" + name);',
    "    if (Date.now() - mtimeMs < WEEK) continue;",
    '    await rename(LOGS + "/" + name, ARCHIVE + "/" + name);',
    "    archived.push(name);",
    "  }",
    "  return Response.json({ archived });",
    "}",
    ""
  ].join(`
`) },
  "health-check.ts": { rev: "b85d2f1c6e07a493", madeDays: 20, savedDays: 3, text: [
    "// @label Health check",
    "// @description Asks every part of my-app whether it works.",
    'const APP = "https://my-app.example.com/api/parts";',
    "",
    "export default async function () {",
    '  const res = await fetch(APP, { headers: { authorization: "Bearer " + process.env.MY_APP_API_KEY } });',
    '  if (!res.ok) throw new Error("my-app answered " + res.status);',
    "  const parts: Array<{ name: string; works: boolean }> = await res.json();",
    "  const down = parts.filter((p) => !p.works).map((p) => p.name);",
    "  return Response.json({ checked: parts.length, down });",
    "}",
    ""
  ].join(`
`) }
}, U = (e, t, a, s, n = null, o = null, r = {}) => ({ key: e, directive: `@${e}`, category: t, type: a, description: s, defaults: { when_omitted: null, runtime: n, sdk_import: o }, ...r }), De = [
  U("enabled", "execution", "boolean", "Enable or disable script execution.", !0),
  U("token", "auth", "string|string[]", "Shared secret token for endpoint authentication. Repeatable: a request carrying any listed token passes.", null, null, { repeatable: !0 }),
  U("mode", "execution", "enum", "Execution model for the script.", "serverless", "serverless", { enum_values: ["worker", "serverless"] }),
  U("timeout", "execution", "integer", "Script timeout. A bare number is milliseconds; a unit suffix is honoured (90s, 5m). 0 disables it.", 3600000, 30000, { range: { min: 0, max: 2147483647 } }),
  U("log-level", "logging", "enum", "Logging verbosity.", "standard", "standard", { enum_values: ["none", "minimal", "standard", "full", "debug"] }),
  U("description", "metadata", "string", "Human-readable description for the script."),
  U("label", "metadata", "string", "Short label used for classification/filtering."),
  U("schedule", "execution", "string", "Cron expression (minute hour day month weekday) that also runs the script on a schedule.")
], Qa = {
  schema_version: "1.0.0",
  total_fields: De.length,
  parse_window_lines: 30,
  unknown_keys_behavior: "ignored-by-serializer",
  defaults_context: {
    when_omitted: "Value represented when directive is absent from parsed magic comments.",
    runtime: "Effective runtime value applied by hoody-exec when directive is omitted.",
    sdk_import: "Default value written into generated proxy scripts during SDK import."
  },
  categories: Object.fromEntries(["execution", "logging", "cors", "ai", "metadata", "auth", "remote"].map((e) => [e, De.filter((t) => t.category === e).map((t) => t.key)])),
  fields: De
};
function C0(e, t) {
  let a = { version: 1, revision: [...e.rev].reverse().join(""), savedAt: m(t - e.madeDays * 86400000), text: e.text.split(`
`).filter((s) => !s.startsWith("// @description ")).join(`
`) };
  if (e.madeDays === e.savedDays)
    return [{ ...a, revision: e.rev, text: e.text }];
  return [{ version: 2, revision: e.rev, savedAt: m(t - e.savedDays * 86400000), text: e.text }, { ...a, replacedBy: e.rev }];
}
function es(e, t, a, s) {
  let n = tt.filter((u) => u.computer === e), o = (u) => `default/1/${u.file}`;
  if (t === "/health")
    return { status: "ok", now: m(s), features: Va };
  if (t === "/scripts/list")
    return { scripts: n.map((u) => ({ path: o(u), type: "file", magicComments: { label: u.label, description: u.about } })) };
  if (t === "/monitor/scripts-summary")
    return { scripts: n.map((u) => {
      let c = st(u, s);
      return { scriptPath: o(u), calls: c.length, failed: c.filter((p) => p.outcome === "failed").length, lastOutcome: c[0]?.outcome ?? null };
    }) };
  if (t === "/scripts/history/deleted")
    return { entries: [] };
  if (t === "/schedules/list")
    return { schedules: [] };
  if (t === "/magic-comments/schema")
    return Qa;
  let r = a.get("path") ?? a.get("scriptPath"), i = r === null ? void 0 : n.find((u) => r === o(u) || r === u.file), l = i ? Ja[i.file] : void 0;
  if (!i || !l || r === null)
    return;
  let d = { label: i.label, description: i.about, tokens: [] };
  if (t === "/scripts/read")
    return {
      path: r,
      resolvedPath: o(i),
      content: l.text,
      magicComments: d,
      revision: l.rev,
      metadata: { size: l.text.length, created: m(s - l.madeDays * 86400000), modified: m(s - l.savedDays * 86400000), isDirectory: !1, extension: ".ts" }
    };
  if (t === "/magic-comments/read")
    return { path: r, resolvedPath: o(i), comments: d, warnings: [], revision: l.rev };
  if (t === "/monitor/script-usage")
    return qa(i, r, s);
  if (t === "/logs/executions")
    return Xa(i, r, a, s);
  if (t === "/scripts/history")
    return { versions: C0(l, s).map((u) => ({ version: u.version, revision: u.revision, savedAt: u.savedAt, ...u.replacedBy ? { replacedBy: u.replacedBy } : {} })) };
  if (t === "/scripts/history/read") {
    let u = C0(l, s).find((c) => String(c.version) === a.get("version"));
    return u ? { path: r, resolvedPath: o(i), content: u.text, magicComments: { label: i.label, ...u.text.includes("// @description ") ? { description: i.about } : {}, tokens: [] }, revision: u.revision } : void 0;
  }
  if (t === "/env/keys") {
    let u = [...new Set([...l.text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((c) => c[1]))];
    return {
      files: [
        { scope: "script", rel: `default/1/${i.file.replace(/\.ts$/, ".env")}`, exists: u.length > 0, revision: u.length > 0 ? l.rev.slice(0, 8) : null, keys: u.map((c) => ({ name: c })) },
        { scope: "folder", rel: "default/1/.env", exists: !1, revision: null, keys: [] },
        { scope: "computer", exists: !1, revision: null, keys: [] }
      ],
      effective: u.map((c) => ({ name: c, from: "script" }))
    };
  }
  if (t === "/tests/list")
    return i.file === "health-check.ts" ? { revision: l.rev.slice(8), cases: [{ id: "c1", name: "answers with what is down", method: "GET", route: Pe(i), expect: { status: 200, contains: '"down"' } }] } : { revision: null, cases: [] };
  return;
}
var ts = {
  ["c0a7150000000000000000a1"]: [
    [52, 3000, "GET", "/", 200, 6, "203.0.113.24"],
    [51, 3000, "GET", "/style.css", 200, 2, "203.0.113.24"],
    [44, 8000, "GET", "/health", 200, 2, "198.51.100.7"],
    [27, 3000, "GET", "/wp-login.php", 404, 2, "203.0.113.200"],
    [12, 8000, "GET", "/builds", 200, 21, "198.51.100.7"],
    [9, 3000, "GET", "/", 200, 5, "203.0.113.81"],
    [3, 3000, "GET", "/index.html", 200, 3, "203.0.113.81"]
  ]
}, as = { "deploy-site.ts": "198.51.100.23", "rotate-logs.ts": "198.51.100.23", "health-check.ts": "203.0.113.140" }, ss = ["filters2", "beforeId", "buckets", "retention"], rt = { hours: 168, maxRows: 50000, maxBytes: 104857600 };
function rs(e, t) {
  let a = [1, 2, 3, 4].map((s) => (Math.imul(t * 7919 + s * 104729 + Number.parseInt(e.slice(-4), 16), 2654435761) >>> 0).toString(16).padStart(8, "0")).join("");
  return `${a.slice(0, 8)}-${a.slice(8, 12)}-4${a.slice(13, 16)}-8${a.slice(17, 20)}-${a.slice(20, 32)}`;
}
function nt(e, t) {
  return [
    ...(ts[e] ?? []).map(([s, n, o, r, i, l, d]) => ({ tsMs: t - s * 60000, serviceName: "http", serviceIndex: n, method: o, url: r, status: i, durationMs: l, clientIp: d })),
    ...tt.filter((s) => s.computer === e).flatMap((s) => (Le[s.file] ?? []).map(([n, o, r, i]) => ({ tsMs: t - n * 60000, serviceName: "exec", serviceIndex: 1, method: o, url: Pe(s), status: r, durationMs: i + 4, clientIp: as[s.file] ?? "198.51.100.23" })))
  ].sort((s, n) => s.tsMs - n.tsMs).map((s, n) => ({
    id: n + 1,
    tsIso: m(s.tsMs),
    kind: "request",
    level: s.status >= 500 ? "error" : s.status >= 400 ? "warn" : "info",
    source: "edge",
    computerId: e,
    traceId: rs(e, n + 1),
    ...s
  }));
}
function ot(e, t) {
  let a = (l) => t.get(l) === null || t.get(l) === "" ? null : Number(t.get(l)), s = (l) => t.get(l) === null || t.get(l) === "" ? null : t.get(l), n = a("sinceMs"), o = a("untilMs"), r = a("minStatus"), i = a("status");
  if (n !== null && e.tsMs < n)
    return !1;
  if (o !== null && e.tsMs > o)
    return !1;
  if (s("source") !== null && e.source !== s("source"))
    return !1;
  if (s("kind") !== null && e.kind !== s("kind"))
    return !1;
  if (s("serviceName") !== null && e.serviceName !== s("serviceName"))
    return !1;
  if (s("excludeService") !== null && e.serviceName === s("excludeService"))
    return !1;
  if (s("level") !== null && !s("level").split(",").includes(e.level))
    return !1;
  if (r !== null && !(e.status >= r))
    return !1;
  if (s("path") !== null && !e.url.toLowerCase().includes(s("path").toLowerCase()))
    return !1;
  if (i !== null && e.status !== i)
    return !1;
  if (s("traceId") !== null && e.traceId !== s("traceId").toLowerCase())
    return !1;
  if (s("method") !== null && e.method !== s("method"))
    return !1;
  if (s("botUrl") !== null)
    return !1;
  return !0;
}
function ns(e, t, a) {
  let s = nt(e, a), n = s.filter((u) => ot(u, t)), o = Math.min(Math.max(Math.floor(Number(t.get("limit") ?? 100)) || 100, 1), 1000), r = t.get("afterId"), i = t.get("beforeId"), l = r !== null ? n.filter((u) => u.id > Number(r)).slice(0, o) : i !== null ? n.filter((u) => u.id < Number(i)).reverse().slice(0, o) : n.slice().reverse().slice(0, o), d = s[0];
  return {
    entries: l,
    total: n.length,
    limit: o,
    offset: 0,
    bodiesOmitted: !0,
    newestId: s.length > 0 ? s[s.length - 1].id : null,
    retained: d ? { oldestId: d.id, oldestTsMs: d.tsMs } : null,
    retention: { ...rt }
  };
}
function os(e, t, a) {
  let s = nt(e, a).filter((p) => ot(p, t)), n = Math.max(1, Number(t.get("bucketMs") || 60000)), o = Number(t.get("sinceMs") || (s[0] ? s[0].tsMs : 0)), r = t.get("untilMs") ? Number(t.get("untilMs")) : s.length > 0 ? s[s.length - 1].tsMs : o, i = Math.max(0, Math.min(500, Math.floor((r - o) / n))) + 1, l = (p, f) => {
    p[f] = (p[f] ?? 0) + 1;
  }, d = {}, u = {}, c = Array.from({ length: i }, (p, f) => ({ startMs: o + f * n, byLevel: {}, byStatusClass: {} }));
  for (let p of s) {
    let f = `${Math.floor(p.status / 100)}xx`;
    l(d, p.level), l(u, f);
    let y = c[Math.max(0, Math.floor((p.tsMs - o) / n))];
    if (y)
      l(y.byLevel, p.level), l(y.byStatusClass, f);
  }
  return { features: ss, total: s.length, byLevel: d, byStatusClass: u, buckets: c, retention: { ...rt } };
}
var is = "ELF\x02\x01\x01\x00", ls = {
  "/": { dirs: ["bin", "etc", "home", "srv", "tmp", "usr", "var"] },
  "/bin": { dirs: [], files: [["bash", 1265648], ["cat", 44016], ["ls", 151344]] },
  "/etc": { dirs: ["nginx"], files: [["hostname", 6], ["hosts", 158]] },
  "/etc/nginx": { dirs: [], files: [["nginx.conf", 412]] },
  "/home": { dirs: ["ada"] },
  "/home/ada": { dirs: ["notes", "projects"], files: [["todo.txt", 118]] },
  "/home/ada/notes": { dirs: [], files: [["release-1.4.md", 236]] },
  "/home/ada/projects": { dirs: ["site"], files: [["README.md", 164]] },
  "/home/ada/projects/site": { dirs: [], files: [["config.yaml", 96], ["deploy.sh", 121], ["index.html", 233]] },
  "/srv": { dirs: ["app"] },
  "/srv/app": { dirs: ["public"], files: [["package.json", 141], ["server.js", 297]] },
  "/srv/app/public": { dirs: [], files: [["index.html", 233], ["style.css", 88]] },
  "/tmp": { dirs: [] },
  "/usr": { dirs: ["bin", "lib", "share"] },
  "/usr/bin": { dirs: [], files: [["env", 43976], ["node", 98112400], ["python3", 6634256]] },
  "/usr/lib": { dirs: [] },
  "/usr/share": { dirs: [] },
  "/var": { dirs: ["log"] },
  "/var/log": { dirs: [], files: [["syslog", 312]] }
}, ds = {
  "/": { dirs: ["home", "srv", "tmp"] },
  "/home": { dirs: ["ada"] },
  "/home/ada": { dirs: [], files: [["todo.txt", 118]] },
  "/srv": { dirs: [] },
  "/tmp": { dirs: [] }
}, je = {
  hostname: `atlas
`,
  hosts: `127.0.0.1 localhost
::1 localhost
10.0.0.12 atlas
`,
  "nginx.conf": `server {
    listen 8080;
    root /srv/app/public;
    location /api/ {
        proxy_pass http://localhost:3000;
    }
}
`,
  "todo.txt": `- Renew the certificate of my-app
- Check the weekly error report
- Answer the notes on the start page
`,
  "release-1.4.md": `# Release 1.4

## New
- Search in the app
- Sign in with a passkey
- Error export

## Fixed
- Times on the start page
- Slow sign-up on phones
`,
  "README.md": `# Projects

site/ is the web site of my-app. Run deploy.sh to put it online.
`,
  "config.yaml": `name: my-app
port: 3000
log_level: info
`,
  "deploy.sh": `#!/bin/sh
set -e
npm run build
cp -r dist/* /srv/app/public/
echo "Site deployed"
`,
  "index.html": `<!doctype html>
<html lang="en">
<head><title>My app</title><link rel="stylesheet" href="style.css"></head>
<body><h1>Welcome to my app</h1></body>
</html>
`,
  "style.css": `body { font-family: sans-serif; margin: 2rem; }
h1 { color: #2a6; }
`,
  "package.json": `{
  "name": "my-app",
  "version": "1.4.0",
  "scripts": { "start": "node server.js" }
}
`,
  "server.js": `const http = require("node:http");
const port = 3000;
http.createServer((req, res) => {
  res.end("my-app is running");
}).listen(port);
`,
  syslog: `atlas systemd[1]: Started Daily backup.
atlas systemd[1]: Finished Daily backup.
atlas cron[412]: (user) CMD (restic backup ~/projects)
`
}, us = (e) => je[e] === void 0 || e.endsWith(".sh");
function cs(e, t, a) {
  let s = e === "c0a7150000000000000000a1" ? ls : ds, n = (l) => (s[l]?.dirs.length ?? 0) + (s[l]?.files?.length ?? 0), o = (l, d) => [
    ...d.dirs.map((u, c) => ({ name: u, dir: !0, size: n(l === "/" ? `/${u}` : `${l}/${u}`), at: a - (c + 2) * 86400000 })),
    ...(d.files ?? []).map(([u, c], p) => ({ name: u, dir: !1, size: c, at: a - (p + 1) * 3 * 3600000 }))
  ];
  if (t.pathname === "/" && t.searchParams.has("json") && [...t.searchParams.keys()].length === 1)
    return { body: {
      kind: "Index",
      href: "/",
      uri_prefix: "/",
      allow_upload: !0,
      allow_delete: !0,
      allow_search: !0,
      allow_archive: !0,
      allow_remote: !1,
      auth: !1,
      user: null,
      dir_exists: !0,
      remote_mounts: null,
      paths: o("/", s["/"]).map((l) => ({ path_type: l.dir ? "Dir" : "File", name: l.name, mtime: l.at, size: l.size }))
    } };
  if (!t.pathname.startsWith("/api/v1/files/"))
    return;
  let r = "/" + t.pathname.slice(14).split("/").filter(Boolean).map(decodeURIComponent).join("/"), i = [...t.searchParams.keys()];
  if (i.length === 0) {
    let l = s[r];
    if (!l)
      return;
    let d = o(r, l).map((u) => ({ name: u.name, is_dir: u.dir, size: u.dir ? 0 : u.size, modified: Math.floor(u.at / 1000), type: u.dir ? "dir" : "file", mode: u.dir || us(u.name) ? "755" : "644" }));
    return { body: { path: r, count: d.length, skipped: [], entries: d } };
  }
  if (i.length === 1 && i[0] === "q") {
    let l = (t.searchParams.get("q") ?? "").toLowerCase();
    if (!s[r] || r === "/" || !l)
      return;
    let d = [], u = (c) => {
      for (let p of o(c, s[c])) {
        let f = `${c}/${p.name}`;
        if (p.name.toLowerCase().includes(l))
          d.push({ name: f, is_dir: p.dir, size: p.dir ? 0 : p.size, modified: Math.floor(p.at / 1000) });
        if (p.dir && s[f])
          u(f);
      }
    };
    return u(r), { body: { path: r, count: d.length, entries: d } };
  }
  if (i.length === 1 && i[0] === "lines") {
    let l = r.slice(r.lastIndexOf("/") + 1);
    if (!s[r.slice(0, r.lastIndexOf("/")) || "/"]?.files?.some(([u]) => u === l))
      return;
    return { body: je[l] ?? is, type: "text/plain; charset=utf-8" };
  }
  return;
}
var it = { table_present: !1, chain: null, rules: [] }, ms = { success: !0, configured: null, rev: null, effective: null, live: it, firewall: "none", problems: [] }, _s = {
  success: !0,
  configured: { process: { max_memory: "512M", max_pids: 256, private_tmp: !0 } },
  rev: "5d2e8a41c7b0",
  effective: { bwrap_argv: [], scope_argv: ["<process-limit runner>", "<limits: max_memory 512M, max_pids 256>", "<program argv>"] },
  live: it,
  firewall: "none",
  problems: []
}, ps = ["1"], fs = { status: "ok", sandbox: { bwrap: !0, nft: !0, systemd_run: !0, landlock_abi: 6, bwrap_version: "0.12.0", bwrap_tmpfs_size: !0, firewall: "ok" } }, hs = [
  { id: 1, name: "web", command: "node /srv/app/server.js", boot: !0, autorestart: !0 },
  { id: 2, name: "api", command: "node /srv/app/api.js", ports: [8000, 8003] },
  { id: 3, name: "worker", command: "python3 worker/main.py", boot: !0, autorestart: !0 },
  { id: 4, name: "nightly-sync", command: "sh bin/nightly-sync.sh", autorestart: !1 },
  { id: 5, name: "backup", command: "restic backup projects", autorestart: !1 },
  { id: 6, name: "docs-preview", command: "node docs/preview.js", autorestart: !1 },
  { id: 7, name: "report-builder", command: "node reports/build.js" },
  { id: 8, name: "legacy-cron", command: "sh bin/old-cron.sh", enabled: !1 },
  { id: 9, name: "image-resizer", command: "node jobs/resize-images.js" }
], M0 = [[100, "hoody-agent"], [101, "hoody-terminal"], [102, "hoody-cron"], [103, "hoody-run"], [104, "hoody-notes"], [105, "hoody-display"], [106, "hoody-files"], [107, "hoody-daemon"], [108, "hoody-tunnel"], [120, "hoody-exec"]].map(([e, t]) => ({ id: e, name: t, command: `/hoody/plugins/${t}/${t}`, boot: !0, autorestart: !0 })), ie = (e) => e === "c0a7150000000000000000a1" ? [...hs, ...M0] : M0, ys = (e) => ({
  id: e.id,
  name: e.name,
  command: e.command,
  user: e.id >= 100 ? "root" : "user",
  enabled: e.enabled !== !1,
  boot: e.boot === !0,
  delay_seconds: 0,
  autorestart: e.autorestart ?? "unexpected",
  priority: e.id >= 100 ? 100 : 999,
  hoody_kit: e.id >= 100,
  ...e.ports ? { port_range: { start: e.ports[0], end: e.ports[1] }, port_param: "--port" } : {}
}), gs = {
  web: { stdout: [[4440, "web listening on port 3000"], [52, "GET / 200 4ms"], [51, "GET /style.css 200 1ms"], [27, "GET /wp-login.php 404 1ms"], [9, "GET / 200 3ms"], [3, "GET /index.html 200 2ms"]] },
  api: { stdout: [[60, "api listening on port 8000"], [44, "GET /health 200 1ms"], [12, "GET /builds 200 18ms"]] },
  worker: { stderr: [[16, "Traceback (most recent call last):"], [16, '  File "worker/main.py", line 3, in <module>'], [16, "    import redis"], [15, "ModuleNotFoundError: No module named 'redis'"]] },
  "nightly-sync": { stdout: [[121, "nightly-sync: starting"]], stderr: [[120, "nightly-sync: folder /mnt/share/projects not found"], [120, "nightly-sync: nothing copied (exit 2)"]] },
  backup: { stdout: [[505, "open repository"], [501, "Files: 12 new, 41 changed, 2210 unmodified"], [500, "snapshot 5d07c3b2 saved"]] },
  "docs-preview": { stdout: [[1500, "docs preview on port 4000"], [1440, "docs preview stopped"]] }
};
function bs(e, t, a, s) {
  let n = ie(e).find((l) => String(l.id) === t);
  if (!n)
    return;
  let o = a.get("type") === "stderr" ? "stderr" : "stdout", r = Math.min(Math.max(Math.floor(Number(a.get("lines") ?? 100)) || 0, 0), 1e4), i = r === 0 ? [] : (gs[n.name]?.[o] ?? []).map(([l, d]) => `${m(s - l * 60000)} ${d}`).slice(-r);
  return { success: !0, error: null, logs: i.length > 0 ? i.join(`
`) + `
` : "", type: o, lines: i.length, log_file: `/hoody/storage/hoody-daemon/logs/${n.name}/${o}.log` };
}
var lt = 432000, ae = (e, t, a, s = {}) => ({ final: !0, exit_code: a, ended_at: e - t * 60000, ...s });
function vs(e) {
  return {
    1: { status: "running", autorestart: "always", instances: [{ port: 3000, status: "running", pid: 7000, uptime_s: 266400 }] },
    2: { status: "running", autorestart: "unexpected", instances: [{ port: 8000, status: "running", pid: 12000, uptime_s: 3600 }, { port: 8001, status: "running", pid: 12001, uptime_s: 3600 }, { port: 8002, status: "stopped" }] },
    3: { status: "fatal", autorestart: "always", instances: [{ port: 0, status: "fatal" }], last_result: ae(e, 15, 1, { failure: "launch_failed" }) },
    4: { status: "exited", autorestart: "never", last_result: ae(e, 120, 2), instances: [{ status: "exited", last_result: ae(e, 120, 2) }] },
    5: { status: "exited", autorestart: "never", last_result: ae(e, 500, 0), instances: [{ status: "exited", last_result: ae(e, 500, 0) }] },
    6: { status: "stopped", autorestart: "never", instances: [{ status: "stopped" }], last_result: { ended_at: e - 86400000, exit_code: 0 } },
    7: { status: "stopped", lazy_load: !0, instances: [] },
    8: { status: "stopped", instances: [] },
    9: { status: "stopped", instances: [] }
  };
}
function ws(e, t) {
  let a = e === "c0a7150000000000000000a1" ? vs(t) : {};
  return { programs: ie(e).map((n) => {
    let o = { id: n.id, name: n.name, states_known: !0, hoody_kit: n.id >= 100, ...n.boot ? { boot: !0 } : {}, ...n.enabled === !1 ? { enabled: !1 } : {}, ...n.ports ? { port_range: { start: n.ports[0], end: n.ports[1] } } : {} };
    if (n.id < 100)
      return { ...o, ...a[n.id] };
    if (n.name === "hoody-tunnel" && e !== "c0a7150000000000000000a1")
      return { ...o, status: "stopped", lazy_load: !0, autorestart: "always", instances: [] };
    return { ...o, status: "running", autorestart: "always", instances: [{ port: 15000 + (n.id - 100), status: "running", pid: 19000 + (n.id - 100), uptime_s: lt }] };
  }), temporary: e === "c0a7150000000000000000a1" ? [{ temporary_id: "quick_1760000000_1", name: "http-server", status: "running", expires_at: t + 2400000 }] : [], features: ["restart", "boot_switch"] };
}
var xs = "sess-4f7a2c91", Y = { expose: 5173, pull: 5432 };
function ks(e, t, a) {
  let s = e === "c0a7150000000000000000a1", n = xs;
  switch (t) {
    case "/health":
      return { status: "ok", started: m(a - lt * 1000) };
    case "/tunnels":
      return { sessions: s ? [{ sessionId: n, peerAddr: "203.0.113.24:51234", protocol: "v2", activeStreams: 2, exposeBindings: [{ bindId: 1, computerPort: Y.expose }], pullBindings: [{ bindId: 2, computerPort: Y.pull, bindAddr: "127.0.0.1" }] }] : [], orphanedSessions: 0 };
    case "/sessions":
      return { sessions: s ? [{ sessionId: n, maxStreams: 1024 }] : [] };
    case "/bindings":
      return { bindings: s ? [{ sessionId: n, bindId: 1, port: Y.expose, mode: "expose" }, { sessionId: n, bindId: 2, port: Y.pull, mode: "pull", bindAddr: "127.0.0.1" }] : [] };
    default:
      return;
  }
}
function dt(e) {
  let t = (i, l, d, u, c, p = "0.0.0.0", f = "user") => ({ protocol: "tcp", port: i, ip: p, pid: l, user: f, program: d, path: u, args: c }), a = ie(e).filter((i) => i.id >= 100 && (i.name !== "hoody-tunnel" || e === "c0a7150000000000000000a1")).map((i) => t(15000 + (i.id - 100), 19000 + (i.id - 100), i.name, i.command, i.command, "127.0.0.1", "root")), s = "/hoody/plugins/hoody-tunnel/hoody-tunnel", n = "/usr/bin/node", o = e !== "c0a7150000000000000000a1" ? [] : [
    t(3000, 7000, "node", "/usr/bin/node", "node /srv/app/server.js"),
    t(8000, 12000, "node", "/usr/bin/node", "node /srv/app/api.js --port 8000"),
    t(8001, 12001, "node", "/usr/bin/node", "node /srv/app/api.js --port 8001"),
    t(Y.expose, 19008, "hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "0.0.0.0", "root"),
    t(Y.pull, 19008, "hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "127.0.0.1", "root")
  ];
  return { network_services: [t(22, 410, "sshd", "/usr/sbin/sshd", "/usr/sbin/sshd -D", "0.0.0.0", "root"), ...o, ...a].sort((i, l) => i.port - l.port), terminals: [], displays: [] };
}
function Ts(e, t, a, s) {
  if (t === "/health")
    return fs;
  if (t === "/programs/overview")
    return ws(e, s);
  if (t === "/programs")
    return { programs: ie(e).map(ys) };
  let n = /^\/programs\/(\d+)\/logs$/.exec(t);
  if (n)
    return bs(e, n[1], a, s);
  let o = /^\/programs\/(\d+)\/sandbox$/.exec(t);
  if (!o || !ie(e).some((r) => String(r.id) === o[1]))
    return;
  return ps.includes(o[1]) ? _s : ms;
}
var I = (e) => ({ kind: "text", text: e }), se = (e, t, a) => ({ kind: "tool_use", tool_id: e, tool_name: t, input: a }), re = (e, t, a = !1) => ({ kind: "tool_result", tool_id: e, output: t, is_error: a }), Ss = "Deploy my-app to the staging site and send me its address.", As = [
  { id: "s-today", cwd: "/home/ada/projects/my-app", agoMin: 2, messages: [
    ["user", [I("Fix the failing sign-up tests")]],
    ["assistant", [I("I will run the sign-up tests first."), se("tu-1", "bash", { command: "npm test -- signup" })]],
    ["user", [re("tu-1", `Tests: 2 failed, 12 passed, 14 total
  x trims the email address
  x trims the email address and the name`, !0)]],
    ["assistant", [
      I("Both failures keep the spaces around what the person typed. I changed that and ran the tests again."),
      se("tu-2", "edit_file", { path: "src/signup/form.ts", old_string: "return check(form);", new_string: "return check(trimmed(form));" }),
      se("tu-3", "bash", { command: "npm test -- signup" })
    ]],
    ["user", [re("tu-2", "Edited src/signup/form.ts"), re("tu-3", "Tests: 14 passed, 14 total")]],
    ["assistant", [I("All 14 sign-up tests pass now. The form is trimmed once, before it is checked (src/signup/form.ts).")]]
  ] },
  { id: "s-claude", cwd: "/home/ada", agoMin: 180, acp: !0, messages: [
    ["user", [I("Review the release notes")]],
    ["assistant", [se("tu-1", "read_file", { path: "notes/release-1.4.md" })]],
    ["user", [re("tu-1", je["release-1.4.md"])]],
    ["assistant", [I('The notes are clear and short. Two suggestions: add the release date under the title, and say what changed for slow sign-up on phones (for example "sign-up loads twice as fast").')]]
  ] },
  { id: "s-wait", name: "Deploy the staging site", cwd: "/home/ada/projects/my-app", agoMin: 57600, gate: !0, messages: [
    ["user", [I(Ss)]],
    ["assistant", [I("I will build the app first, then deploy it."), se("tu-1", "bash", { command: "npm run build" })]],
    ["user", [re("tu-1", "Build finished in 41 s.")]],
    ["assistant", [I("The build passed. Deploying to staging needs your OK.")]]
  ] },
  { id: "s-delegate", cwd: "/home/ada", agoMin: 1560, fromBot: !0, messages: [
    ["user", [I("Answer the support ticket")]],
    ["assistant", [I('I answered the ticket: the build stopped because the disk was full, and the reply says how to make room. I tagged the ticket "disk full".')]]
  ] },
  { id: "s-old", cwd: "/home/ada", agoMin: 43200, messages: [
    ["user", [I("Plan the backup job")]],
    ["assistant", [I(`A plan for the backup:
1. Back up ~/projects with restic every night at 02:00.
2. Keep 7 daily and 4 weekly snapshots.
3. Check the backup each Sunday and tell you if it fails.`)]]
  ] }
], Es = (e) => e.messages[0][1][0].text;
function Rs(e) {
  let t = e.messages.flatMap(([a, s], n) => n > 0 && a === "user" && s.some((o) => o.kind === "text") ? [n - 1] : []);
  if (!e.gate)
    t.push(e.messages.length - 1);
  return t;
}
function Os(e, t, a) {
  let s = m(a - e.agoMin * 60000), n = {
    id: e.id,
    ...e.name ? { name: e.name } : {},
    first_message: Es(e),
    realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
    model: "hoody-ai/hoody-free",
    cwd: e.cwd,
    state: "idle",
    ...e.gate ? { pending_gate: !0 } : {},
    ...e.acp ? { backend_kind: "acp" } : {},
    ...e.fromBot ? { origin: { kind: "bot", bot_uid: "uid-support-desk", bot_id: "support-desk", realm: "f1f1f1f1f1f1f1f1f1f1f1f1", ref: `work-${e.id}` } } : {},
    started_at: s,
    last_request_at: s
  }, o = Rs(e), r = o.length + (e.gate ? 1 : 0);
  switch (t) {
    case "":
      return { session: n };
    case "/turns":
      return { session_id: e.id, turns: Array.from({ length: r }, (i, l) => ({ turn_id: `turn-demo-${r - l}`, state: e.gate && l === 0 ? "dispatched" : "completed", accepted_at: s, dispatched_at: s })) };
    case "/transcript":
      return {
        session_id: e.id,
        live: !0,
        realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
        name: e.name ?? "",
        model: n.model,
        cwd: e.cwd,
        after_turn: 0,
        turns_total: o.length,
        turns_returned: o.length,
        turn_boundaries: o,
        started_at: s,
        last_request_at: s,
        messages: e.messages.map(([i, l]) => ({ role: i, blocks: l }))
      };
    case "/state":
      return {
        session_id: e.id,
        live: !0,
        state: e.gate ? "parked" : "idle",
        current_turn_id: null,
        queued_turn_ids: [],
        incarnation: "inc-demo-1",
        seq: 42,
        ...e.gate ? {
          pending_gate: { type: "confirm", gate_id: 1, generation: 1, tool_name: "bash", gate_cause: "static_stakes", risk: "write", human_only: !1, lease_required: !1, params: { command: "npm run deploy -- --target staging" }, detail: "Deploys my-app to the staging site." },
          pending_gate_ref: { id: "g1-0", generation: 1, type: "confirm", tool_name: "bash", gate_cause: "static_stakes", risk: "write", human_only: !1 }
        } : {}
      };
    default:
      return;
  }
}
function Ns(e, t, a) {
  let s = /^\/api\/v1\/agent\/sessions\/(s-[a-z]+)((?:\/[a-z]+)?)$/.exec(e), n = s ? As.find((o) => o.id === s[1]) : void 0;
  return n && (t === null || t === "f1f1f1f1f1f1f1f1f1f1f1f1" || t === "all") ? Os(n, s[2], a) : void 0;
}
var Z0 = {
  "/api/v1/agent/sessions": { items: [], meta: { total: 0, page: 1, limit: 50 } },
  "/api/v1/agent/gates": { items: [], meta: { total: 0, page: 1, limit: 100, omitted: 0 } },
  "/api/v1/agent/sessions/cwds": { cwds: [] },
  "/api/v1/agent/changes": { scope: "scope-empty", tokens: { sessions: "c0:s0", gates: "c0:g0" } },
  "/api/v1/agent/pause": { paused: !1, since_ms: 0, gen: 1 }
}, Is = [
  { id: "firefox", name: "Firefox", description: "Web browser", opens: "window" },
  { id: "mousepad", name: "Mousepad", description: "Text editor", opens: "window" },
  { id: "vscodium", name: "VSCodium", description: "Code editor", opens: "window" },
  { id: "gimp", name: "GIMP", description: "Image editor", opens: "window" },
  { id: "pcmanfm", name: "PCManFM", description: "File manager", opens: "window" },
  { id: "htop", name: "htop", description: "Process viewer", opens: "terminal" },
  { id: "ncdu", name: "ncdu", description: "Disk usage", opens: "terminal" },
  { id: "btop", name: "btop", description: "Resource monitor", opens: "terminal" },
  { id: "jupyterlab", name: "JupyterLab", description: "Notebooks in the browser", opens: "web" },
  { id: "miniserve", name: "Shared folder", description: "Share files with a link", opens: "web" }
], Ds = {
  ["c0a7150000000000000000a1"]: ["firefox", "htop", "btop", "jupyter-lab", "miniserve", "claude", "codex"],
  [K]: ["htop", "claude", "codex", "opencode"],
  [B]: ["htop", "firefox"],
  [Ze]: ["claude", "codium", "jupyter-lab"]
};
function Cs(e, t, a) {
  if (t === "/catalog") {
    let r = (a.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    return {
      entries: Is.filter((i) => r.every((l) => `${i.id} ${i.name} ${i.description}`.toLowerCase().includes(l))).map((i) => ({ catalog_id: i.id, name: i.name, description: i.description, opens_in: i.opens, available: !0 }))
    };
  }
  if (t !== "/search")
    return;
  let s = (a.get("app") ?? "").toLowerCase(), n = a.get("source") ?? "system", o = n === "system" && s ? (Ds[e] ?? []).filter((r) => r.includes(s)) : [];
  return {
    set_id: `demo-${n}-${s}`,
    candidates: o.map((r) => {
      let i = `/usr/bin/${r}`;
      return {
        candidate_id: `system:${i}`,
        title: r,
        description: "",
        kind: "any",
        provider: "system",
        source_id: "system",
        score: 1,
        run_plan: { command: i },
        execution_plan: { mode: "argv", argv: [i] }
      };
    }),
    warnings: []
  };
}
function ut(e, t) {
  let a;
  try {
    a = new URL(e);
  } catch {
    return null;
  }
  let s = Pa.exec(a.hostname);
  if (!s)
    return null;
  let [, , n, o] = s;
  if (o === "agent" && a.pathname === "/api/v1/agent/bots") {
    let r = a.searchParams.get("realm") ?? "all", i = Q0.filter((l) => l.computer === n && (r === "all" || l.realm === r)).map((l) => et(l, t));
    return { status: 200, body: { items: i, meta: { total: i.length } } };
  }
  if (o === "agent" && a.pathname.startsWith("/api/v1/agent/bots/")) {
    let r = $a(n, a.pathname.slice(13), a.searchParams.get("realm"), t);
    return r === void 0 ? null : { status: 200, body: r };
  }
  if (o === "files") {
    let r = cs(n, a, t);
    return r === void 0 ? null : { status: 200, ...r };
  }
  if (o === "daemon" && a.pathname.startsWith("/api/v1/daemon/")) {
    let r = Ts(n, a.pathname.slice(14), a.searchParams, t);
    return r === void 0 ? null : { status: 200, body: r };
  }
  if (o === "tunnel" && a.pathname.startsWith("/api/v1/tunnel/")) {
    let r = ks(n, a.pathname.slice(14), t);
    return r === void 0 ? null : { status: 200, body: r };
  }
  if (o === "cron" && a.pathname.startsWith("/api/v1/cron/")) {
    let r = Wa(n, a.pathname.slice(12), a.searchParams, t);
    return r === void 0 ? null : { status: 200, body: r };
  }
  if (o === "exec" && a.pathname.startsWith("/api/v1/exec/")) {
    let r = es(n, a.pathname.slice(12), a.searchParams, t);
    return r === void 0 ? null : { status: 200, body: r };
  }
  if (o === "run" && a.pathname.startsWith("/api/v1/run/")) {
    let r = Cs(n, a.pathname.slice(11), a.searchParams);
    return r === void 0 ? null : { status: 200, body: r };
  }
  if (o === "agent" && n === "c0a7150000000000000000a1") {
    let r = Ns(a.pathname, a.searchParams.get("realm"), t);
    if (r !== void 0)
      return { status: 200, body: r };
  }
  if (o === "agent" && n !== "c0a7150000000000000000a1" && Z0[a.pathname] !== void 0)
    return { status: 200, body: Z0[a.pathname] };
  if (o === "agent" && a.pathname.startsWith("/api/v1/agent/")) {
    let r = La(a.pathname.slice(13));
    if (r !== void 0)
      return { status: 200, body: r };
  }
  if (o === "agent" && a.pathname === "/api/v1/agent/script-instances")
    return { status: 200, body: { instances: [] } };
  if (o === "curl" && a.pathname === "/api/v1/curl/schedule")
    return { status: 200, body: { items: [] } };
  if (o === "agent" && a.pathname === "/api/v1/agent/loops")
    return { status: 200, body: { items: [], meta: { total: 0 } } };
  if (o === "logs" && a.pathname === "/_logs")
    return { status: 200, body: ns(n, a.searchParams, t) };
  if (o === "logs" && a.pathname === "/_logs/stats")
    return { status: 200, body: os(n, a.searchParams, t) };
  if (o === "notes" && a.pathname.startsWith("/api/v1/notes/")) {
    let r = za(n, a.pathname.slice(13), t);
    return r === void 0 ? null : { status: 200, body: r };
  }
  return null;
}

// scripts/term/build/fake-empty.ts
var E = (e, t = "OK") => ({ statusCode: 200, message: t, data: e });
var Nr = Object.freeze([
  { path: "/computers", match: /^\/computers$/, body: E({ computers: [], pagination: { total: 0, page: 1, limit: 100, totalPages: 0 } }) },
  { path: "/notifications/summary", match: /^\/notifications\/summary$/, body: E({ unread_count: 0, is_capped: !1, unread_cap: 100, latest_id: null, latest_created_at: null, poll_interval_seconds: 300 }) },
  { path: "/wallet/balances", match: /^\/wallet\/balances$/, body: E({ general_balance: "0.00", referral_credit: "0.00", referral_credit_owed: "0.00", ai_limit: "0.00", ai_usage: "0.00", ai_remaining: "0.00", ai_reserved: "0.00", ai_usage_status: "live" }) },
  { path: "/subserver-subscriptions", match: /^\/subserver-subscriptions$/, body: E([]) },
  { path: "/subserver-plans", match: /^\/subserver-plans$/, body: E({ requested_locale: "en", plans: [] }) },
  { path: "/servers/available", match: /^\/servers\/available$/, body: E([]) },
  { path: "/offers", match: /^\/offers$/, body: E([]) },
  { path: "/rentals", match: /^\/rentals$/, body: E([]) },
  { path: "/users/me/free-ai-usage", match: /^\/users\/me\/free-ai-usage$/, body: E({ servers: [], truncated: !1 }) },
  { path: "/pools", match: /^\/pools$/, body: E([]) },
  { path: "/reservations", match: /^\/reservations$/, body: E([]) },
  { path: "/users/me/free-tier-status", match: /^\/users\/me\/free-tier-status$/, body: E({ free_eligible: !1, free_ineligibility_reason: "not_available", free_ineligibility_detail: null, gate_enabled: !1, unlocked: !1, has_free_server: !1, can_claim: !1, claim_blocked_reason: "not_available", signup_code_failed: !1, hold: null, free_server_waiting: !1, claim_check: null }, "Free-tier status retrieved") },
  { path: "/auth/tokens", match: /^\/auth\/tokens$/, body: E([]) },
  { path: "/auth/tokens/templates", match: /^\/auth\/tokens\/templates$/, body: E([]) }
]);
// scripts/term/build/demo-world.gen.json
var ct = {
  note: "GENERATED by scripts/term/demo-record.ts from the fixture world. Do not edit: record again.",
  source: "69ae8ff0e56fcac41a306eb96094c1fb72e01601537a9fb3b3597b857a5aa185",
  recordedAt: "2026-11-11T09:00:00.000Z",
  account: "64f0ada00000000000000001",
  context: {
    realmId: "f1f1f1f1f1f1f1f1f1f1f1f1",
    projectId: "6a0000000000000000000001",
    containerId: "c0a7150000000000000000a1"
  },
  records: [
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            name: "Support desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            pending_gate: null
          },
          {
            id: "release-notes",
            name: "Release notes",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            pending_gate: null
          },
          {
            id: "scout",
            name: "Scout",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            pending_gate: null
          },
          {
            id: "support-desk",
            name: "Support desk",
            realm: "f2f2f2f2f2f2f2f2f2f2f2f2",
            pending_gate: null
          },
          {
            id: "release-notes",
            name: "Release notes",
            realm: "f2f2f2f2f2f2f2f2f2f2f2f2",
            pending_gate: null
          },
          {
            id: "scout",
            name: "Scout",
            realm: "f2f2f2f2f2f2f2f2f2f2f2f2",
            pending_gate: null
          },
          {
            id: "support-desk",
            name: "Support desk",
            realm: "f3f3f3f3f3f3f3f3f3f3f3f3",
            pending_gate: null
          },
          {
            id: "release-notes",
            name: "Release notes",
            realm: "f3f3f3f3f3f3f3f3f3f3f3f3",
            pending_gate: null
          },
          {
            id: "scout",
            name: "Scout",
            realm: "f3f3f3f3f3f3f3f3f3f3f3f3",
            pending_gate: null
          }
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/bots?limit=20&page=1&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown",
            allowed_agents: []
          }
        ],
        meta: {
          total: 1
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/changes?realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        scope: "scope-1",
        tokens: {
          sessions: "c1:s1",
          gates: "c1:g1"
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/gates?limit=100&page=1&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            gate_id: "g1-0",
            generation: 1,
            kind: "confirm",
            parked_at: "2026-11-11T09:00:00.000Z",
            gate: {},
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-wait"
          }
        ],
        meta: {
          total: 1,
          page: 1,
          limit: 100,
          omitted: 0
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/pause",
      status: 200,
      body: {
        paused: !1,
        since_ms: 0,
        gen: 1
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/sessions/cwds?realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        cwds: [
          "/home/ada/projects/my-app",
          "/home/ada"
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/sessions/s-wait?realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        session: {
          realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
          model: "hoody-ai/hoody-free",
          started_at: "2026-10-02T09:00:00.000Z",
          cwd: "/home/ada/projects/my-app",
          id: "s-wait",
          name: "Deploy the staging site",
          first_message: "deploy",
          last_request_at: "2026-10-02T09:00:00.000Z",
          state: "idle",
          pending_gate: !0,
          auto_review: {
            enabled: !1,
            reviewer_model: "",
            verifier_model: "",
            max_rounds: 2,
            min_severity: "medium",
            verify: !0,
            max_cost_usd: 0,
            max_wall_ms: 600000,
            allowed: !0,
            source: "default"
          }
        },
        attached: !1
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/sessions?limit=50&page=1&order=last_active&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-11-11T08:59:00.000Z",
            cwd: "/home/ada",
            id: "s-bot",
            first_message: "bot work",
            agent: "bot",
            last_request_at: "2026-11-11T08:59:00.000Z",
            state: "idle"
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-11-11T08:59:00.000Z",
            cwd: "/home/ada",
            id: "s-botown",
            first_message: "bot own session",
            last_request_at: "2026-11-11T08:59:00.000Z",
            state: "idle",
            origin: {
              kind: "bot",
              bot_uid: "uid-support-desk",
              bot_id: "support-desk",
              realm: "f1f1f1f1f1f1f1f1f1f1f1f1"
            }
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-11-11T08:59:00.000Z",
            cwd: "/home/ada",
            id: "s-draft",
            state: "idle"
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-11-11T08:58:00.000Z",
            cwd: "/home/ada/projects/my-app",
            id: "s-today",
            first_message: `Fix the failing sign-up tests
more`,
            last_request_at: "2026-11-11T08:58:00.000Z",
            state: "running"
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-11-11T06:00:00.000Z",
            cwd: "/home/ada",
            id: "s-claude",
            first_message: "Review the release notes",
            backend_kind: "acp",
            last_request_at: "2026-11-11T06:00:00.000Z",
            state: "idle"
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-11-10T07:00:00.000Z",
            cwd: "/home/ada",
            id: "s-delegate",
            first_message: "Answer the support ticket",
            last_request_at: "2026-11-10T07:00:00.000Z",
            state: "idle",
            origin: {
              kind: "bot",
              bot_uid: "uid-support-desk",
              bot_id: "support-desk",
              realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
              ref: "work-s-delegate"
            }
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-10-12T09:00:00.000Z",
            cwd: "/home/ada",
            id: "s-old",
            first_message: "Plan the backup job",
            last_request_at: "2026-10-12T09:00:00.000Z",
            state: "idle"
          },
          {
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            model: "hoody-ai/hoody-free",
            started_at: "2026-10-02T09:00:00.000Z",
            cwd: "/home/ada/projects/my-app",
            id: "s-wait",
            name: "Deploy the staging site",
            first_message: "deploy",
            last_request_at: "2026-10-02T09:00:00.000Z",
            state: "idle",
            pending_gate: !0
          }
        ],
        meta: {
          total: 8,
          page: 1,
          limit: 50
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/version",
      status: 200,
      body: {
        api_version: "1",
        supported: [
          "1"
        ],
        available: [
          "1"
        ],
        pinned_realm: null,
        capabilities: [
          {
            name: "feeds",
            supported: !0,
            available: !0
          },
          {
            name: "feed_effort",
            supported: !0,
            available: !0
          }
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-daemon-1.n12.demo.invalid/api/v1/daemon/programs/overview",
      status: 200,
      body: {
        programs: [
          {
            id: 1,
            name: "web",
            status: "running",
            states_known: !0,
            boot: !0,
            autorestart: "always",
            hoody_kit: !1,
            instances: [
              {
                port: 3000,
                status: "running",
                pid: 7000,
                uptime_s: 266400
              }
            ]
          },
          {
            id: 2,
            name: "api",
            status: "running",
            states_known: !0,
            boot: !1,
            autorestart: "unexpected",
            hoody_kit: !1,
            port_range: {
              start: 8000,
              end: 8003
            },
            instances: [
              {
                port: 8000,
                status: "running",
                pid: 12000,
                uptime_s: 3600
              },
              {
                port: 8001,
                status: "running",
                pid: 12001,
                uptime_s: 3600
              },
              {
                port: 8002,
                status: "stopped"
              }
            ]
          },
          {
            id: 3,
            name: "worker",
            status: "fatal",
            states_known: !0,
            boot: !0,
            autorestart: "always",
            hoody_kit: !1,
            instances: [
              {
                port: 0,
                status: "fatal"
              }
            ],
            last_result: {
              final: !0,
              exit_code: 1,
              ended_at: 1794386700000,
              failure: "launch_failed"
            }
          },
          {
            id: 4,
            name: "nightly-sync",
            status: "exited",
            states_known: !0,
            boot: !1,
            autorestart: "never",
            hoody_kit: !1,
            last_result: {
              final: !0,
              exit_code: 2,
              ended_at: 1794380400000
            },
            instances: [
              {
                status: "exited",
                last_result: {
                  final: !0,
                  exit_code: 2,
                  ended_at: 1794380400000
                }
              }
            ]
          },
          {
            id: 5,
            name: "backup",
            status: "exited",
            states_known: !0,
            boot: !1,
            autorestart: "never",
            hoody_kit: !1,
            last_result: {
              final: !0,
              exit_code: 0,
              ended_at: 1794357600000
            },
            instances: [
              {
                status: "exited",
                last_result: {
                  final: !0,
                  exit_code: 0,
                  ended_at: 1794357600000
                }
              }
            ]
          },
          {
            id: 6,
            name: "docs-preview",
            status: "stopped",
            states_known: !0,
            boot: !1,
            autorestart: "never",
            hoody_kit: !1,
            instances: [
              {
                status: "stopped"
              }
            ],
            last_result: {
              ended_at: 1794301200000,
              exit_code: 0
            }
          },
          {
            id: 7,
            name: "report-builder",
            status: "stopped",
            states_known: !0,
            lazy_load: !0,
            hoody_kit: !1,
            instances: []
          },
          {
            id: 8,
            name: "legacy-cron",
            status: "stopped",
            states_known: !0,
            enabled: !1,
            hoody_kit: !1,
            instances: []
          },
          {
            id: 9,
            name: "mystery",
            status: "unknown",
            states_known: !1,
            hoody_kit: !1,
            instances: []
          },
          {
            id: 100,
            name: "hoody-agent",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15000,
                status: "running",
                pid: 19000,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 101,
            name: "hoody-terminal",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15001,
                status: "running",
                pid: 19001,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 102,
            name: "hoody-cron",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15002,
                status: "running",
                pid: 19002,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 103,
            name: "hoody-run",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15003,
                status: "running",
                pid: 19003,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 104,
            name: "hoody-notes",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15004,
                status: "running",
                pid: 19004,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 105,
            name: "hoody-display",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15005,
                status: "running",
                pid: 19005,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 106,
            name: "hoody-files",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15006,
                status: "running",
                pid: 19006,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 107,
            name: "hoody-daemon",
            status: "running",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                port: 15007,
                status: "running",
                pid: 19007,
                uptime_s: 432000
              }
            ]
          },
          {
            id: 120,
            name: "hoody-exec",
            status: "fatal",
            states_known: !0,
            hoody_kit: !0,
            autorestart: "always",
            instances: [
              {
                status: "fatal"
              }
            ],
            last_result: {
              final: !0,
              exit_code: 1,
              ended_at: 1794387300000
            }
          }
        ],
        temporary: [
          {
            temporary_id: "quick_1760000000_1",
            name: "http-server",
            status: "running",
            expires_at: 1794390000000
          }
        ],
        features: [
          "restart",
          "boot_switch"
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-files-1.n12.demo.invalid/?json=",
      status: 200,
      body: {
        kind: "Index",
        href: "/",
        uri_prefix: "/",
        allow_upload: !0,
        allow_delete: !0,
        allow_search: !0,
        allow_archive: !0,
        allow_remote: !1,
        auth: !1,
        user: null,
        dir_exists: !0,
        remote_mounts: null,
        paths: [
          {
            path_type: "Dir",
            name: "bin",
            mtime: 1761200000000,
            size: 3
          },
          {
            path_type: "SymlinkDir",
            name: "copy",
            mtime: 1761113600000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "etc",
            mtime: 1761027200000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "home",
            mtime: 1760940800000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "root",
            mtime: 1760854400000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "srv",
            mtime: 1760768000000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "tmp",
            mtime: 1760681600000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "usr",
            mtime: 1760595200000,
            size: 3
          },
          {
            path_type: "Dir",
            name: "var",
            mtime: 1760508800000,
            size: 3
          }
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-files-1.n12.demo.invalid/api/v1/files/home/user",
      status: 404,
      body: {
        error: "NOT_FOUND"
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-tunnel-1.n12.demo.invalid/api/v1/tunnel/bindings",
      status: 200,
      body: {
        bindings: [
          {
            port: 3000,
            kind: "http",
            mode: "expose",
            sessionId: "S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51",
            bindId: 1
          },
          {
            port: 5173,
            kind: "http",
            mode: "expose",
            sessionId: "S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51",
            bindId: 2
          },
          {
            port: 5432,
            kind: "tcp",
            mode: "pull",
            sessionId: "S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51",
            bindId: 3,
            bindAddr: "127.0.0.1"
          },
          {
            port: 5432,
            kind: "tcp",
            mode: "pull",
            sessionId: "S-9b1d7e20-41c6-4f8a-b2d3-5e6f7a8b9c02",
            bindId: 1,
            bindAddr: "127.0.0.2"
          },
          {
            port: 6379,
            kind: "tcp",
            mode: "pull",
            sessionId: "S-9b1d7e20-41c6-4f8a-b2d3-5e6f7a8b9c02",
            bindId: 2,
            bindAddr: "127.0.0.1"
          },
          {
            port: 8080,
            kind: "http",
            mode: "expose",
            sessionId: "S-77aa31c5-2d4e-4b6f-8a9b-1c2d3e4f5a09",
            bindId: 4
          }
        ],
        total: 6
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-tunnel-1.n12.demo.invalid/api/v1/tunnel/health",
      status: 200,
      body: {
        status: "ok",
        service: "hoody-tunnel",
        built: null,
        started: "2026-11-11T06:00:00.000Z",
        memory: null,
        fds: 40,
        pid: 812,
        ip: "",
        user_agent: ""
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-tunnel-1.n12.demo.invalid/api/v1/tunnel/sessions",
      status: 200,
      body: {
        sessions: [
          {
            sessionId: "S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51",
            peerAddr: "203.0.113.42:51234",
            isV2: !0,
            connectionsGranted: 4,
            activeStreams: 3,
            maxStreams: 1024,
            bindings: [
              {
                bindId: 1,
                computerPort: 3000,
                kind: "http",
                mode: "expose"
              },
              {
                bindId: 2,
                computerPort: 5173,
                kind: "http",
                mode: "expose"
              },
              {
                bindId: 3,
                computerPort: 5432,
                bindAddr: "127.0.0.1",
                kind: "tcp",
                mode: "pull"
              }
            ]
          },
          {
            sessionId: "S-9b1d7e20-41c6-4f8a-b2d3-5e6f7a8b9c02",
            peerAddr: "192.0.2.44:40112",
            isV2: !0,
            connectionsGranted: 4,
            activeStreams: 0,
            maxStreams: 1024,
            bindings: [
              {
                bindId: 1,
                computerPort: 5432,
                bindAddr: "127.0.0.2",
                kind: "tcp",
                mode: "pull"
              },
              {
                bindId: 2,
                computerPort: 6379,
                bindAddr: "127.0.0.1",
                kind: "tcp",
                mode: "pull"
              }
            ]
          }
        ],
        total: 2
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-tunnel-1.n12.demo.invalid/api/v1/tunnel/tunnels",
      status: 200,
      body: {
        sessions: [
          {
            sessionId: "S-4f2a9c1e-7b3d-4e21-9a55-0c1d2e3f4a51",
            peerAddr: "203.0.113.42:51234",
            protocol: "v2",
            connectionsGranted: 4,
            activeStreams: 3,
            exposeBindings: [
              {
                bindId: 1,
                computerPort: 3000
              },
              {
                bindId: 2,
                computerPort: 5173
              }
            ],
            pullBindings: [
              {
                bindId: 3,
                computerPort: 5432,
                bindAddr: "127.0.0.1"
              }
            ]
          },
          {
            sessionId: "S-9b1d7e20-41c6-4f8a-b2d3-5e6f7a8b9c02",
            peerAddr: "192.0.2.44:40112",
            protocol: "v2",
            connectionsGranted: 4,
            activeStreams: 0,
            exposeBindings: [],
            pullBindings: [
              {
                bindId: 1,
                computerPort: 5432,
                bindAddr: "127.0.0.2"
              },
              {
                bindId: 2,
                computerPort: 6379,
                bindAddr: "127.0.0.1"
              }
            ]
          }
        ],
        orphanedSessions: 1,
        totalStreams: 3,
        totalBindings: 5,
        fdPermitsAvailable: 900
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/capabilities",
      status: 200,
      body: {
        kvm_present: !0,
        fuse_present: !0,
        unprivileged_port_start: 1024,
        memory: {
          ceiling_bytes: 17179869184,
          admitted: [
            {
              name: "web-1",
              admitted_bytes: 2415919104
            },
            {
              name: "db-1",
              admitted_bytes: 4563402752
            },
            {
              name: "stuck",
              admitted_bytes: 1342177280
            }
          ]
        },
        misc: {
          kvm_vm: {
            used: 3,
            ceiling: 16
          },
          kvm_vcpu: {
            used: 8,
            ceiling: 64
          },
          kvm_memslot: null
        },
        provisioning: {
          uefi: !0,
          virtio_win_iso: !0,
          templates: !0,
          machine_type: "pc-q35-9.2",
          tpm: !0,
          secure_boot: !0,
          file_sharing: !0,
          audio: !1
        },
        storage: {
          free_bytes: 440234147840
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms",
      status: 200,
      body: [
        {
          name: "web-1",
          vm_id: "0195c0de00000001",
          phase: "committed",
          state: "Running"
        },
        {
          name: "win11",
          vm_id: "0195c0de00000002",
          phase: "committed",
          state: "Stopped"
        },
        {
          name: "build",
          vm_id: "0195c0de00000003",
          phase: "creating",
          state: "Creating"
        },
        {
          name: "db-1",
          vm_id: "0195c0de00000004",
          phase: "committed",
          state: "Paused"
        },
        {
          name: "cache",
          vm_id: "0195c0de00000005",
          phase: "committed",
          state: "Starting"
        },
        {
          name: "old-api",
          vm_id: "0195c0de00000006",
          phase: "committed",
          state: "Stopping"
        },
        {
          name: "batch",
          vm_id: "0195c0de00000007",
          phase: "committed",
          state: "Failed"
        },
        {
          name: "import-1",
          vm_id: "0195c0de00000008",
          phase: "creating",
          state: "Failed"
        },
        {
          name: "ghost",
          vm_id: "0195c0de00000009",
          phase: "committed",
          state: "Orphaned"
        },
        {
          name: "stuck",
          vm_id: "0195c0de00000010",
          phase: "committed",
          state: "Running"
        },
        {
          name: "files-1",
          vm_id: "0195c0de00000011",
          phase: "committed",
          state: "Stopped",
          share: {
            bytes: 12884901888,
            partial: !1,
            sampled_unix: 1792745880,
            quota_bytes: 10737418240,
            over_quota: !0
          }
        },
        {
          name: "lab-01",
          vm_id: "0195c0de00000020",
          phase: "committed",
          state: "Stopped"
        },
        {
          name: "lab-02",
          vm_id: "0195c0de00000021",
          phase: "committed",
          state: "Stopped"
        },
        {
          name: "lab-03",
          vm_id: "0195c0de00000022",
          phase: "committed",
          state: "Stopped"
        },
        {
          name: "lab-04",
          vm_id: "0195c0de00000023",
          phase: "committed",
          state: "Stopped"
        },
        {
          name: "lab-05",
          vm_id: "0195c0de00000024",
          phase: "committed",
          state: "Stopped"
        },
        {
          name: "lab-06",
          vm_id: "0195c0de00000025",
          phase: "committed",
          state: "Stopped"
        }
      ]
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/batch",
      status: 200,
      body: {
        name: "batch",
        vm_id: "0195c0de00000007",
        state: "Failed",
        seq: 9,
        spec: {
          memory_mib: 32768,
          vcpus: 8,
          disk_bytes: 21474836480,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: []
        },
        reason: "not enough memory in this computer",
        error: {
          error: {
            code: "MemoryExceedsCgroup",
            message: "the VM needs 33024 MiB and 9472 MiB is left",
            retryable: !1
          }
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/build",
      status: 200,
      body: {
        name: "build",
        vm_id: "0195c0de00000003",
        state: "Creating",
        seq: 2,
        progress: {
          phase: "importing",
          bytes_done: 8589934592,
          bytes_total: 21474836480
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/cache",
      status: 200,
      body: {
        name: "cache",
        vm_id: "0195c0de00000005",
        state: "Starting",
        run: "a1b2c3d400000005",
        seq: 7,
        spec: {
          memory_mib: 1024,
          vcpus: 1,
          disk_bytes: 21474836480,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: []
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/db-1",
      status: 200,
      body: {
        name: "db-1",
        vm_id: "0195c0de00000004",
        state: "Paused",
        run: "a1b2c3d400000004",
        seq: 30,
        spec: {
          memory_mib: 4096,
          vcpus: 4,
          disk_bytes: 107374182400,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: [],
          ports: [
            {
              proto: "tcp",
              host: 5432,
              guest: 5432
            }
          ]
        },
        sidecars: [
          {
            kind: "passt",
            state: "ready"
          }
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/ghost",
      status: 200,
      body: {
        name: "ghost",
        vm_id: "0195c0de00000009",
        state: "Orphaned",
        seq: 3,
        spec: {
          memory_mib: 2048,
          vcpus: 2,
          disk_bytes: 21474836480,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: []
        },
        reason: "a process is still using this VM's disk and cannot be matched to a run"
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/import-1",
      status: 200,
      body: {
        name: "import-1",
        vm_id: "0195c0de00000008",
        state: "Failed",
        progress: {
          phase: "failed",
          bytes_done: 3221225472,
          bytes_total: 42949672960,
          error: {
            error: {
              code: "InsufficientSpace",
              message: "the disk needs 40 GiB and 12 GiB is free",
              retryable: !1
            }
          }
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/old-api",
      status: 200,
      body: {
        name: "old-api",
        vm_id: "0195c0de00000006",
        state: "Stopping",
        run: "a1b2c3d400000006",
        seq: 19,
        spec: {
          memory_mib: 2048,
          vcpus: 2,
          disk_bytes: 21474836480,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: []
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/stuck",
      status: 200,
      body: {
        name: "stuck",
        vm_id: "0195c0de00000010",
        state: "Running",
        run: "a1b2c3d400000010",
        seq: 55,
        monitor_stalled: !0,
        spec: {
          memory_mib: 1024,
          vcpus: 1,
          disk_bytes: 21474836480,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: [],
          display: 7003
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/web-1",
      status: 200,
      body: {
        name: "web-1",
        vm_id: "0195c0de00000001",
        state: "Running",
        run: "a1b2c3d400000001",
        seq: 41,
        spec: {
          memory_mib: 2048,
          vcpus: 2,
          disk_bytes: 21474836480,
          firmware: "uefi",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !1,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !0,
          cdroms: [],
          display: 7001,
          ports: [
            {
              proto: "tcp",
              host: 8080,
              guest: 80
            },
            {
              proto: "tcp",
              host: 2222,
              guest: 22
            }
          ]
        },
        sidecars: [
          {
            kind: "passt",
            state: "ready"
          }
        ]
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-vm-1.n12.demo.invalid/api/v1/vm/vms/win11",
      status: 200,
      body: {
        name: "win11",
        vm_id: "0195c0de00000002",
        state: "Stopped",
        seq: 12,
        spec: {
          memory_mib: 4096,
          vcpus: 2,
          disk_bytes: 68719476736,
          firmware: "uefi-secure-boot",
          bus: "virtio",
          display_adapter: "virtio-vga",
          cpu: "westmere",
          tpm: !0,
          file_sharing: !1,
          agent: !0,
          console: !0,
          console_input: !0,
          audio: "none",
          machine_type: "pc-q35-9.2",
          autostart: !1,
          cdroms: [
            "/var/lib/hoody-vm/isos/win11.iso",
            "/usr/share/virtio-win/virtio-win.iso"
          ],
          display: 7002
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000c3-agent-1.n12.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "error-watch",
            name: "error-watch",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            pending_gate: null
          }
        ],
        suspended_count: 0,
        meta: {
          total: 1
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000001-c0a7150000000000000000f6-agent-1.ash-3.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [],
        suspended_count: 0,
        meta: {
          total: 0
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000002-c0a7150000000000000000b2-agent-1.fra-7.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown",
            allowed_agents: []
          }
        ],
        meta: {
          total: 1
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000002-c0a715000000000000000107-agent-1.n12.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown",
            allowed_agents: []
          }
        ],
        meta: {
          total: 1
        }
      }
    },
    {
      leg: "fetch",
      method: "GET",
      url: "https://6a0000000000000000000003-c0a715000000000000000118-agent-1.ash-3.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown",
            allowed_agents: []
          }
        ],
        meta: {
          total: 1
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/addresses/limits",
      status: 501,
      body: {
        error: "NO_FIXTURE",
        route: "GET base /addresses/limits"
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/addresses?limit=1",
      status: 501,
      body: {
        error: "NO_FIXTURE",
        route: "GET base /addresses"
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/auth/tokens",
      status: 200,
      body: {
        data: [
          {
            id: "9e3779b19e3779b19e3779b1",
            alias: "ci-deploy",
            prefix: "hdy_9e37",
            realm_ids: [
              "f1f1f1f1f1f1f1f1f1f1f1f1"
            ],
            allow_no_realm: !1,
            permissions: {
              computers: {
                read: !0,
                update: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                }
              },
              projects: {
                read: !0
              },
              resources: {
                events: !0
              }
            },
            is_enabled: !0,
            expires_at: "2027-01-20T09:00:00.000Z",
            ip_whitelist: [
              "203.0.113.7/32"
            ],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-11-02T09:00:00.000Z"
          },
          {
            id: "3c6ef3623c6ef3623c6ef362",
            alias: "hoody-agent auto 7f3a",
            prefix: "hdy_77c1",
            realm_ids: [],
            allow_no_realm: !0,
            permissions: {
              computers: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                },
                features: {
                  ai: !0,
                  hoody_kit: !0,
                  snapshots: !0,
                  networking: !0,
                  kvm: !0,
                  env_values: !0
                }
              },
              projects: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                members: {
                  invite: !0,
                  remove: !0,
                  change_roles: !0
                }
              },
              financial: {
                wallet: {
                  read: !0,
                  transfer: !0,
                  withdraw: !0
                },
                billing: {
                  read: !0,
                  manage_payment_methods: !0,
                  download_invoices: !0,
                  read_details: !1
                },
                server_rental: {
                  view_marketplace: !0,
                  rent_servers: !0,
                  extend_rentals: !0,
                  terminate_rentals: !0
                },
                subscriptions: {
                  purchase: !0
                }
              },
              resources: {
                vault: !0,
                events: !0,
                ssh_keys: !0,
                storage_shares: !0,
                proxy_aliases: !0,
                bot_urls: !0,
                firewalls: !0,
                realms: !0,
                auth_token_public_profile: !0,
                read_account: !0,
                create_tokens: !0
              },
              admin: {
                users: !0
              }
            },
            is_enabled: !0,
            expires_at: null,
            ip_whitelist: [],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-10-24T09:00:00.000Z"
          },
          {
            id: "daa66d13daa66d13daa66d13",
            alias: "hoody-agent realm Acme client",
            prefix: "hdy_a901",
            realm_ids: [
              "f2f2f2f2f2f2f2f2f2f2f2f2"
            ],
            allow_no_realm: !1,
            permissions: {
              computers: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                },
                features: {
                  ai: !0,
                  hoody_kit: !0,
                  snapshots: !0,
                  networking: !0,
                  kvm: !0,
                  env_values: !0
                }
              },
              projects: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                members: {
                  invite: !0,
                  remove: !0,
                  change_roles: !0
                }
              },
              financial: {
                wallet: {
                  read: !0,
                  transfer: !0,
                  withdraw: !0
                },
                billing: {
                  read: !0,
                  manage_payment_methods: !0,
                  download_invoices: !0,
                  read_details: !1
                },
                server_rental: {
                  view_marketplace: !0,
                  rent_servers: !0,
                  extend_rentals: !0,
                  terminate_rentals: !0
                },
                subscriptions: {
                  purchase: !0
                }
              },
              resources: {
                vault: !0,
                events: !0,
                ssh_keys: !0,
                storage_shares: !0,
                proxy_aliases: !0,
                bot_urls: !0,
                firewalls: !0,
                realms: !0,
                auth_token_public_profile: !0,
                read_account: !0,
                create_tokens: !0
              },
              admin: {
                users: !0
              }
            },
            is_enabled: !0,
            expires_at: null,
            ip_whitelist: [],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-10-15T09:00:00.000Z"
          },
          {
            id: "78dde6c478dde6c478dde6c4",
            alias: "sdk-readonly",
            prefix: "hdy_b2e4",
            realm_ids: [],
            allow_no_realm: !0,
            permissions: {
              computers: {
                read: !0
              },
              projects: {
                read: !0
              }
            },
            is_enabled: !0,
            expires_at: "2026-11-20T09:00:00.000Z",
            ip_whitelist: [],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-10-06T09:00:00.000Z"
          },
          {
            id: "171560751715607517156075",
            alias: "laptop-cli",
            prefix: "hdy_c8d0",
            realm_ids: [
              "f1f1f1f1f1f1f1f1f1f1f1f1",
              "f2f2f2f2f2f2f2f2f2f2f2f2"
            ],
            allow_no_realm: !1,
            permissions: {
              computers: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                },
                features: {
                  ai: !0,
                  hoody_kit: !0,
                  snapshots: !0,
                  networking: !0,
                  kvm: !0,
                  env_values: !0
                }
              },
              projects: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                members: {
                  invite: !0,
                  remove: !0,
                  change_roles: !0
                }
              },
              financial: {
                wallet: {
                  read: !0,
                  transfer: !0,
                  withdraw: !0
                },
                billing: {
                  read: !0,
                  manage_payment_methods: !0,
                  download_invoices: !0,
                  read_details: !1
                },
                server_rental: {
                  view_marketplace: !0,
                  rent_servers: !0,
                  extend_rentals: !0,
                  terminate_rentals: !0
                },
                subscriptions: {
                  purchase: !0
                }
              },
              resources: {
                vault: !0,
                events: !0,
                ssh_keys: !0,
                storage_shares: !0,
                proxy_aliases: !0,
                bot_urls: !0,
                firewalls: !0,
                realms: !0,
                auth_token_public_profile: !0,
                read_account: !0,
                create_tokens: !0
              },
              admin: {
                users: !0
              }
            },
            is_enabled: !1,
            expires_at: null,
            ip_whitelist: [],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-09-27T09:00:00.000Z"
          },
          {
            id: "b54cda26b54cda26b54cda26",
            alias: "old-build-bot",
            prefix: "hdy_d114",
            realm_ids: [],
            allow_no_realm: !0,
            permissions: {
              computers: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                },
                features: {
                  ai: !0,
                  hoody_kit: !0,
                  snapshots: !0,
                  networking: !0,
                  kvm: !0,
                  env_values: !0
                }
              },
              projects: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                members: {
                  invite: !0,
                  remove: !0,
                  change_roles: !0
                }
              },
              financial: {
                wallet: {
                  read: !0,
                  transfer: !0,
                  withdraw: !0
                },
                billing: {
                  read: !0,
                  manage_payment_methods: !0,
                  download_invoices: !0,
                  read_details: !1
                },
                server_rental: {
                  view_marketplace: !0,
                  rent_servers: !0,
                  extend_rentals: !0,
                  terminate_rentals: !0
                },
                subscriptions: {
                  purchase: !0
                }
              },
              resources: {
                vault: !0,
                events: !0,
                ssh_keys: !0,
                storage_shares: !0,
                proxy_aliases: !0,
                bot_urls: !0,
                firewalls: !0,
                realms: !0,
                auth_token_public_profile: !0,
                read_account: !0,
                create_tokens: !0
              },
              admin: {
                users: !0
              }
            },
            is_enabled: !0,
            expires_at: "2026-10-02T09:00:00.000Z",
            ip_whitelist: [],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-09-18T09:00:00.000Z"
          },
          {
            id: "538453d7538453d7538453d7",
            alias: "finance-export",
            prefix: "hdy_e52b",
            realm_ids: [
              "f2f2f2f2f2f2f2f2f2f2f2f2"
            ],
            allow_no_realm: !1,
            permissions: {
              financial: {
                billing: {
                  read: !0,
                  download_invoices: !0
                },
                wallet: {
                  read: !0
                }
              }
            },
            is_enabled: !0,
            expires_at: null,
            ip_whitelist: [
              "198.51.100.0/24",
              "203.0.113.9"
            ],
            vault_access: !1,
            event_access: !0,
            delegation_depth: 0,
            created_at: "2026-09-09T09:00:00.000Z"
          }
        ],
        truncated: !1
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/auth/tokens/templates",
      status: 200,
      body: {
        data: [
          {
            name: "full_access",
            permissions: {
              computers: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                },
                features: {
                  ai: !0,
                  hoody_kit: !0,
                  snapshots: !0,
                  networking: !0,
                  kvm: !0,
                  env_values: !0
                }
              },
              projects: {
                create: !0,
                read: !0,
                update: !0,
                delete: !0,
                members: {
                  invite: !0,
                  remove: !0,
                  change_roles: !0
                }
              },
              financial: {
                wallet: {
                  read: !0,
                  transfer: !0,
                  withdraw: !0
                },
                billing: {
                  read: !0,
                  manage_payment_methods: !0,
                  download_invoices: !0,
                  read_details: !1
                },
                server_rental: {
                  view_marketplace: !0,
                  rent_servers: !0,
                  extend_rentals: !0,
                  terminate_rentals: !0
                },
                subscriptions: {
                  purchase: !0
                }
              },
              resources: {
                vault: !0,
                events: !0,
                ssh_keys: !0,
                storage_shares: !0,
                proxy_aliases: !0,
                bot_urls: !0,
                firewalls: !0,
                realms: !0,
                auth_token_public_profile: !0,
                read_account: !0,
                create_tokens: !0
              },
              admin: {
                users: !0
              }
            }
          },
          {
            name: "read_only",
            permissions: {
              computers: {
                read: !0
              },
              projects: {
                read: !0
              }
            }
          },
          {
            name: "dev_team",
            permissions: {
              computers: {
                read: !0,
                update: !0,
                actions: {
                  start: !0,
                  stop: !0,
                  restart: !0,
                  exec: !0,
                  logs: !0
                }
              },
              projects: {
                read: !0
              },
              resources: {
                events: !0
              }
            }
          },
          {
            name: "finance_team",
            permissions: {
              financial: {
                billing: {
                  read: !0,
                  download_invoices: !0
                },
                wallet: {
                  read: !0
                }
              }
            }
          }
        ]
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/computers/c0a7150000000000000000a1/stats",
      status: 200,
      body: {
        data: {
          id: "c0a7150000000000000000a1",
          hoody_programs: {
            running_version: "20261224-101112",
            available_version: "20261228-124500",
            update_ready: !0
          },
          started_at: "2026-10-21T06:00:00.000Z",
          started_at_exact: !0,
          disk: {
            root: {
              usage: 4300000000,
              total: 40000000000
            }
          }
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/computers?limit=100",
      status: 200,
      body: {
        data: {
          computers: [
            {
              id: "c0a7150000000000000000a1",
              name: "atlas",
              status: "running",
              project_id: "6a0000000000000000000001",
              server_id: "5e0000000000000000000012",
              server_name: "n12",
              server_display_name: "Swift Otter",
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
                display_name: "Swift Otter",
                city: "Singapore",
                country: "SG",
                country_name: "Singapore",
                datacenter: "SIN-DC1",
                is_free: !1,
                paid_subserver: !1,
                expires_at: "2026-12-10T09:00:00.000Z",
                specs: {
                  cpu_cores: 4,
                  ram_gb: 8,
                  disk_gb: 200
                }
              },
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "computer",
              ssh_hostname: "atlas.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-09-13T09:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 1,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !0,
              computer_image: "debian/13",
              comment: "Main workstation",
              color: "#3B82F6",
              created_at: "2026-09-13T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000b2",
              name: "borealis",
              status: "running",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000007",
              server_name: "fra-7",
              server_display_name: "Bright Lynx",
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
                display_name: "Bright Lynx",
                city: "Frankfurt",
                country: "DE",
                country_name: "Germany",
                datacenter: "FRA-DC2",
                is_free: !1,
                paid_subserver: !0,
                expires_at: "2026-10-20T09:00:00.000Z",
                specs: {
                  cpu_cores: 2,
                  ram_gb: 4,
                  disk_gb: 80
                }
              },
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "both",
              ssh_hostname: "borealis.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !0,
              computer_image: "debian/13",
              comment: "my-app staging",
              color: "#10B981",
              created_at: "2026-10-02T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000c3",
              name: "cedar",
              status: "stopped",
              project_id: "6a0000000000000000000001",
              server_id: "5e0000000000000000000012",
              server_name: "n12",
              server_display_name: "Swift Otter",
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
                display_name: "Swift Otter",
                city: "Singapore",
                country: "SG",
                country_name: "Singapore",
                datacenter: "SIN-DC1",
                is_free: !1,
                paid_subserver: !1,
                expires_at: "2026-12-10T09:00:00.000Z",
                specs: {
                  cpu_cores: 2,
                  ram_gb: 4,
                  disk_gb: 200
                }
              },
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              has_proxy_permissions: !1,
              proxy_permissions_scope: "none",
              ssh_hostname: "cedar.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-07-25T09:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#F59E0B",
              created_at: "2026-07-25T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000d4",
              name: "dune",
              status: "creating",
              project_id: "6a0000000000000000000003",
              server_id: "5e0000000000000000000003",
              server_name: "ash-3",
              server_display_name: "Vivid Hawk",
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
                display_name: "Vivid Hawk",
                city: "Ashburn",
                country: "US",
                country_name: "United States",
                datacenter: "IAD-DC1",
                is_free: !0,
                paid_subserver: !1,
                expires_at: null,
                specs: {
                  cpu_cores: 1,
                  ram_gb: 2,
                  disk_gb: 20
                }
              },
              realm_ids: [
                "f3f3f3f3f3f3f3f3f3f3f3f3"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "computer",
              ssh_hostname: "dune.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#EF4444",
              created_at: "2026-10-23T08:57:00.000Z",
              owned_since: "2026-11-11T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000e5",
              name: "ember",
              status: "failed",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000007",
              server_name: "fra-7",
              server_display_name: "Bright Lynx",
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
                display_name: "Bright Lynx",
                city: "Frankfurt",
                country: "DE",
                country_name: "Germany",
                datacenter: "FRA-DC2",
                is_free: !1,
                paid_subserver: !0,
                expires_at: "2026-10-20T09:00:00.000Z",
                specs: {
                  cpu_cores: 2,
                  ram_gb: 4,
                  disk_gb: 80
                }
              },
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "both",
              ssh_hostname: "ember.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-10-23T04:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#8B5CF6",
              created_at: "2026-10-23T04:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000f6",
              name: "fjord",
              status: "paused",
              project_id: "6a0000000000000000000001",
              server_id: "5e0000000000000000000003",
              server_name: "ash-3",
              server_display_name: "Vivid Hawk",
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
                display_name: "Vivid Hawk",
                city: "Ashburn",
                country: "US",
                country_name: "United States",
                datacenter: "IAD-DC1",
                is_free: !0,
                paid_subserver: !1,
                expires_at: null,
                specs: {
                  cpu_cores: 1,
                  ram_gb: 2,
                  disk_gb: 20
                }
              },
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              has_proxy_permissions: !1,
              proxy_permissions_scope: "none",
              ssh_hostname: "fjord.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#EC4899",
              created_at: "2026-10-11T09:00:00.000Z"
            },
            {
              id: "c0a715000000000000000107",
              name: "granite",
              status: "running",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000012",
              server_name: "n12",
              server_display_name: "Swift Otter",
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
                display_name: "Swift Otter",
                city: "Singapore",
                country: "SG",
                country_name: "Singapore",
                datacenter: "SIN-DC1",
                is_free: !1,
                paid_subserver: !1,
                expires_at: "2026-12-10T09:00:00.000Z",
                specs: {
                  cpu_cores: 4,
                  ram_gb: 16,
                  disk_gb: 200
                }
              },
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "computer",
              ssh_hostname: "granite.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-10-16T09:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              comment: "Acme database",
              color: "#14B8A6",
              created_at: "2026-10-16T09:00:00.000Z"
            },
            {
              id: "c0a715000000000000000118",
              name: "harbor",
              status: "running",
              project_id: "6a0000000000000000000003",
              server_id: "5e0000000000000000000003",
              server_name: "ash-3",
              server_display_name: "Vivid Hawk",
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
                display_name: "Vivid Hawk",
                city: "Ashburn",
                country: "US",
                country_name: "United States",
                datacenter: "IAD-DC1",
                is_free: !0,
                paid_subserver: !1,
                expires_at: null,
                specs: {
                  cpu_cores: 1,
                  ram_gb: 2,
                  disk_gb: 20
                }
              },
              realm_ids: [
                "f3f3f3f3f3f3f3f3f3f3f3f3"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "both",
              ssh_hostname: "harbor.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#F97316",
              created_at: "2026-10-21T09:00:00.000Z"
            }
          ]
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/computers?page=1&limit=100",
      status: 200,
      body: {
        data: {
          computers: [
            {
              id: "c0a7150000000000000000a1",
              name: "atlas",
              status: "running",
              project_id: "6a0000000000000000000001",
              server_id: "5e0000000000000000000012",
              server_name: "n12",
              server_display_name: "Swift Otter",
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
                display_name: "Swift Otter",
                city: "Singapore",
                country: "SG",
                country_name: "Singapore",
                datacenter: "SIN-DC1",
                is_free: !1,
                paid_subserver: !1,
                expires_at: "2026-12-10T09:00:00.000Z",
                specs: {
                  cpu_cores: 4,
                  ram_gb: 8,
                  disk_gb: 200
                }
              },
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "computer",
              ssh_hostname: "atlas.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-09-13T09:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 1,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !0,
              computer_image: "debian/13",
              comment: "Main workstation",
              color: "#3B82F6",
              created_at: "2026-09-13T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000b2",
              name: "borealis",
              status: "running",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000007",
              server_name: "fra-7",
              server_display_name: "Bright Lynx",
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
                display_name: "Bright Lynx",
                city: "Frankfurt",
                country: "DE",
                country_name: "Germany",
                datacenter: "FRA-DC2",
                is_free: !1,
                paid_subserver: !0,
                expires_at: "2026-10-20T09:00:00.000Z",
                specs: {
                  cpu_cores: 2,
                  ram_gb: 4,
                  disk_gb: 80
                }
              },
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "both",
              ssh_hostname: "borealis.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !0,
              computer_image: "debian/13",
              comment: "my-app staging",
              color: "#10B981",
              created_at: "2026-10-02T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000c3",
              name: "cedar",
              status: "stopped",
              project_id: "6a0000000000000000000001",
              server_id: "5e0000000000000000000012",
              server_name: "n12",
              server_display_name: "Swift Otter",
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
                display_name: "Swift Otter",
                city: "Singapore",
                country: "SG",
                country_name: "Singapore",
                datacenter: "SIN-DC1",
                is_free: !1,
                paid_subserver: !1,
                expires_at: "2026-12-10T09:00:00.000Z",
                specs: {
                  cpu_cores: 2,
                  ram_gb: 4,
                  disk_gb: 200
                }
              },
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              has_proxy_permissions: !1,
              proxy_permissions_scope: "none",
              ssh_hostname: "cedar.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-07-25T09:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#F59E0B",
              created_at: "2026-07-25T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000d4",
              name: "dune",
              status: "creating",
              project_id: "6a0000000000000000000003",
              server_id: "5e0000000000000000000003",
              server_name: "ash-3",
              server_display_name: "Vivid Hawk",
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
                display_name: "Vivid Hawk",
                city: "Ashburn",
                country: "US",
                country_name: "United States",
                datacenter: "IAD-DC1",
                is_free: !0,
                paid_subserver: !1,
                expires_at: null,
                specs: {
                  cpu_cores: 1,
                  ram_gb: 2,
                  disk_gb: 20
                }
              },
              realm_ids: [
                "f3f3f3f3f3f3f3f3f3f3f3f3"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "computer",
              ssh_hostname: "dune.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#EF4444",
              created_at: "2026-10-23T08:57:00.000Z",
              owned_since: "2026-11-11T09:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000e5",
              name: "ember",
              status: "failed",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000007",
              server_name: "fra-7",
              server_display_name: "Bright Lynx",
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
                display_name: "Bright Lynx",
                city: "Frankfurt",
                country: "DE",
                country_name: "Germany",
                datacenter: "FRA-DC2",
                is_free: !1,
                paid_subserver: !0,
                expires_at: "2026-10-20T09:00:00.000Z",
                specs: {
                  cpu_cores: 2,
                  ram_gb: 4,
                  disk_gb: 80
                }
              },
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "both",
              ssh_hostname: "ember.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-10-23T04:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#8B5CF6",
              created_at: "2026-10-23T04:00:00.000Z"
            },
            {
              id: "c0a7150000000000000000f6",
              name: "fjord",
              status: "paused",
              project_id: "6a0000000000000000000001",
              server_id: "5e0000000000000000000003",
              server_name: "ash-3",
              server_display_name: "Vivid Hawk",
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
                display_name: "Vivid Hawk",
                city: "Ashburn",
                country: "US",
                country_name: "United States",
                datacenter: "IAD-DC1",
                is_free: !0,
                paid_subserver: !1,
                expires_at: null,
                specs: {
                  cpu_cores: 1,
                  ram_gb: 2,
                  disk_gb: 20
                }
              },
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              has_proxy_permissions: !1,
              proxy_permissions_scope: "none",
              ssh_hostname: "fjord.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#EC4899",
              created_at: "2026-10-11T09:00:00.000Z"
            },
            {
              id: "c0a715000000000000000107",
              name: "granite",
              status: "running",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000012",
              server_name: "n12",
              server_display_name: "Swift Otter",
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
                display_name: "Swift Otter",
                city: "Singapore",
                country: "SG",
                country_name: "Singapore",
                datacenter: "SIN-DC1",
                is_free: !1,
                paid_subserver: !1,
                expires_at: "2026-12-10T09:00:00.000Z",
                specs: {
                  cpu_cores: 4,
                  ram_gb: 16,
                  disk_gb: 200
                }
              },
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "computer",
              ssh_hostname: "granite.ssh.cloud.example",
              ssh_public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000 ada@laptop",
              ssh_key_fingerprint: "SHA256:Xq0hF1x7Uu3mKc5vQf8T0yWb2NnRr4sLgPzEaYdJkHo",
              ssh_key_installed_at: "2026-10-16T09:00:00.000Z",
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !0,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              comment: "Acme database",
              color: "#14B8A6",
              created_at: "2026-10-16T09:00:00.000Z"
            },
            {
              id: "c0a715000000000000000118",
              name: "harbor",
              status: "running",
              project_id: "6a0000000000000000000003",
              server_id: "5e0000000000000000000003",
              server_name: "ash-3",
              server_display_name: "Vivid Hawk",
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
                display_name: "Vivid Hawk",
                city: "Ashburn",
                country: "US",
                country_name: "United States",
                datacenter: "IAD-DC1",
                is_free: !0,
                paid_subserver: !1,
                expires_at: null,
                specs: {
                  cpu_cores: 1,
                  ram_gb: 2,
                  disk_gb: 20
                }
              },
              realm_ids: [
                "f3f3f3f3f3f3f3f3f3f3f3f3"
              ],
              has_proxy_permissions: !0,
              proxy_permissions_scope: "both",
              ssh_hostname: "harbor.ssh.cloud.example",
              ssh_public_key: "",
              ssh_key_fingerprint: null,
              ssh_key_installed_at: null,
              last_restored_snapshot: null,
              last_restored_at: null,
              last_restore_operation_id: null,
              last_restore_request_id: null,
              proxy_domains_count: 0,
              ai: !0,
              hoody_kit: !0,
              dev_kit: !1,
              kvm: !1,
              autostart: !0,
              ramdisk: !1,
              computer_image: "debian/13",
              color: "#F97316",
              created_at: "2026-10-21T09:00:00.000Z"
            }
          ]
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/domains/limits",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          registrations_day: {
            used: 0,
            max: 5
          },
          domains_held: {
            used: 33,
            max: 50
          },
          contacts: {
            used: 3,
            max: 20
          },
          years_per_order: {
            max: 3
          },
          dns_writes_enabled: !0,
          point_enabled: !0,
          purchase_enabled: !0,
          apex_redirect_enabled: !1
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/domains?limit=200",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "d00000000000000000000001",
              name: "ada.dev",
              tld: "dev",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2025-12-30T09:00:00.000Z",
              expires_at: "2026-12-30T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2026-11-25T09:00:00.000Z",
                charge_cents: 1699,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-02-08T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: {
                computer_id: "c0a7150000000000000000a1",
                host: "www",
                apex: "none",
                status: "active",
                port: 3000,
                program: "http",
                target_path: null
              },
              mail: null,
              https_only: !0,
              registered_at: "2025-12-30T09:00:00.000Z",
              dns: {
                zone_version: 8,
                etag: "zone:v8",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000002",
              name: "acme-staging.com",
              tld: "com",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-01-08T09:00:00.000Z",
              expires_at: "2027-01-08T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "pending",
                deadline_at: "2026-11-20T21:00:00.000Z",
                email_masked: "o**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2026-12-04T09:00:00.000Z",
                charge_cents: 1899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-02-17T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-01-08T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000003",
              name: "atlas-notes.org",
              tld: "org",
              status: "pending",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-11-11T08:50:00.000Z",
              expires_at: null,
              transfer_lock: null,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: null,
                deadline_at: null,
                email_masked: null
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: null,
                charge_cents: null,
                will_renew: null,
                wallet_coverage: null,
                years: 1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: null,
              dns: {
                zone_version: 0,
                etag: "zone:v0",
                publish_status: "pending",
                published_at: null,
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000004",
              name: "granite-labs.net",
              tld: "net",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-01-26T09:00:00.000Z",
              expires_at: "2027-01-26T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "custom",
                hosts: [
                  "ns1.example.net",
                  "ns2.example.net"
                ]
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2026-12-22T09:00:00.000Z",
                charge_cents: 1999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-03-07T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: {
                computer_id: "c0a715000000000000000107",
                host: "www",
                apex: "none",
                status: "waiting_dns",
                port: 8080,
                program: "http",
                target_path: null
              },
              mail: null,
              https_only: !1,
              registered_at: "2026-01-26T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000005",
              name: "borealis.shop",
              tld: "shop",
              status: "expired",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-02-04T09:00:00.000Z",
              expires_at: "2026-11-05T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !1,
                renew_lead_days: 35,
                renews_at: null,
                charge_cents: 3999,
                will_renew: !1,
                wallet_coverage: "covers_nothing",
                years: 1,
                grace_ends_at: "2026-12-15T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-02-04T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000006",
              name: "ember-lab.com",
              tld: "com",
              status: "active",
              holds: [
                {
                  kind: "abuse",
                  since: "2026-11-08T09:00:00.000Z"
                }
              ],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-02-13T09:00:00.000Z",
              expires_at: "2027-02-13T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-01-09T09:00:00.000Z",
                charge_cents: 1899,
                will_renew: !1,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-03-25T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-02-13T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000007",
              name: "cedar-builds.xyz",
              tld: "xyz",
              status: "active",
              holds: [
                {
                  kind: "verification",
                  since: "2026-11-09T09:00:00.000Z"
                }
              ],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-02-22T09:00:00.000Z",
              expires_at: "2027-02-22T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "suspended",
                deadline_at: "2026-11-09T09:00:00.000Z",
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-01-18T09:00:00.000Z",
                charge_cents: 1499,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-04-03T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-02-22T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000008",
              name: "harbor-sail.com",
              tld: "com",
              status: "transferred_out",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-03-03T09:00:00.000Z",
              expires_at: "2027-05-30T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !1,
                renew_lead_days: 35,
                renews_at: null,
                charge_cents: null,
                will_renew: !1,
                wallet_coverage: null,
                years: 1,
                grace_ends_at: "2027-07-09T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-03-03T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000009",
              name: "quill-press.net",
              tld: "net",
              status: "failed",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-11-07T09:00:00.000Z",
              expires_at: null,
              transfer_lock: null,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: null,
                deadline_at: null,
                email_masked: null
              },
              renewal: {
                auto_renew: !1,
                renew_lead_days: 35,
                renews_at: null,
                charge_cents: null,
                will_renew: null,
                wallet_coverage: null,
                years: 1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: null,
              dns: {
                zone_version: 0,
                etag: "zone:v0",
                publish_status: "pending",
                published_at: null,
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000000a",
              name: "lumen-labs.ai",
              tld: "ai",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-03-21T09:00:00.000Z",
              expires_at: "2028-03-21T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2028-02-15T09:00:00.000Z",
                charge_cents: 13998,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 2,
                grace_ends_at: "2028-04-30T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-03-21T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000014",
              name: "golden-gazelle.com",
              tld: "com",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-06-19T09:00:00.000Z",
              expires_at: "2027-06-19T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-05-15T09:00:00.000Z",
                charge_cents: 1899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-07-29T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-06-19T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000015",
              name: "rapid-raven.net",
              tld: "net",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-06-28T09:00:00.000Z",
              expires_at: "2027-06-28T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-05-24T09:00:00.000Z",
                charge_cents: 1999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-08-07T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-06-28T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000016",
              name: "proud-koala.org",
              tld: "org",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-07-07T09:00:00.000Z",
              expires_at: "2027-07-07T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-06-02T09:00:00.000Z",
                charge_cents: 1799,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-08-16T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-07-07T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000017",
              name: "gentle-raven.dev",
              tld: "dev",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-07-16T09:00:00.000Z",
              expires_at: "2027-07-16T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-06-11T09:00:00.000Z",
                charge_cents: 1699,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-08-25T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !0,
              registered_at: "2026-07-16T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000018",
              name: "dandy-coyote.me",
              tld: "me",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-07-25T09:00:00.000Z",
              expires_at: "2027-07-25T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-06-20T09:00:00.000Z",
                charge_cents: 2299,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-09-03T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-07-25T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000019",
              name: "witty-raven.cloud",
              tld: "cloud",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-08-03T09:00:00.000Z",
              expires_at: "2027-08-03T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-06-29T09:00:00.000Z",
                charge_cents: 2499,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-09-12T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-08-03T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000001a",
              name: "cosmic-bison.studio",
              tld: "studio",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-08-12T09:00:00.000Z",
              expires_at: "2027-08-12T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-07-08T09:00:00.000Z",
                charge_cents: 2899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-09-21T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-08-12T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000001b",
              name: "gentle-panda.site",
              tld: "site",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-08-21T09:00:00.000Z",
              expires_at: "2027-08-21T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-07-17T09:00:00.000Z",
                charge_cents: 2999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-09-30T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-08-21T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000001c",
              name: "quiet-ocelot.com",
              tld: "com",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-08-30T09:00:00.000Z",
              expires_at: "2027-08-30T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-07-26T09:00:00.000Z",
                charge_cents: 1899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-10-09T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-08-30T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000001d",
              name: "brisk-jaguar.net",
              tld: "net",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-09-08T09:00:00.000Z",
              expires_at: "2027-09-08T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-08-04T09:00:00.000Z",
                charge_cents: 1999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-10-18T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-09-08T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            }
          ],
          next_cursor: "d0000000000000000000001d"
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/domains?limit=200&cursor=d0000000000000000000001d",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "d0000000000000000000001e",
              name: "steady-squid.org",
              tld: "org",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-09-17T09:00:00.000Z",
              expires_at: "2027-09-17T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-08-13T09:00:00.000Z",
                charge_cents: 1799,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-10-27T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-09-17T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000001f",
              name: "mighty-dolphin.dev",
              tld: "dev",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-09-26T09:00:00.000Z",
              expires_at: "2027-09-26T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-08-22T09:00:00.000Z",
                charge_cents: 1699,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-11-05T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !0,
              registered_at: "2026-09-26T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000020",
              name: "snappy-squid.me",
              tld: "me",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-10-05T09:00:00.000Z",
              expires_at: "2027-10-05T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-08-31T09:00:00.000Z",
                charge_cents: 2299,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-11-14T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-10-05T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000021",
              name: "gentle-yak.cloud",
              tld: "cloud",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-10-14T09:00:00.000Z",
              expires_at: "2027-10-14T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-09-09T09:00:00.000Z",
                charge_cents: 2499,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-11-23T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-10-14T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000022",
              name: "smart-wombat.studio",
              tld: "studio",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-10-23T09:00:00.000Z",
              expires_at: "2027-10-23T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-09-18T09:00:00.000Z",
                charge_cents: 2899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-12-02T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-10-23T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000023",
              name: "swift-cheetah.site",
              tld: "site",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-11-01T09:00:00.000Z",
              expires_at: "2027-11-01T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-09-27T09:00:00.000Z",
                charge_cents: 2999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-12-11T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-11-01T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000024",
              name: "happy-finch.com",
              tld: "com",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-11-10T09:00:00.000Z",
              expires_at: "2027-11-10T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-10-06T09:00:00.000Z",
                charge_cents: 1899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-12-20T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-11-10T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000025",
              name: "agile-sparrow.net",
              tld: "net",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-11-19T09:00:00.000Z",
              expires_at: "2027-11-19T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-10-15T09:00:00.000Z",
                charge_cents: 1999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2027-12-29T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-11-19T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000026",
              name: "amber-squid.org",
              tld: "org",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-11-28T09:00:00.000Z",
              expires_at: "2027-11-28T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-10-24T09:00:00.000Z",
                charge_cents: 1799,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-01-07T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-11-28T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000027",
              name: "warm-stork.dev",
              tld: "dev",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-12-07T09:00:00.000Z",
              expires_at: "2027-12-07T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-11-02T09:00:00.000Z",
                charge_cents: 1699,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-01-16T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !0,
              registered_at: "2026-12-07T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000028",
              name: "vivid-otter.me",
              tld: "me",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-12-16T09:00:00.000Z",
              expires_at: "2027-12-16T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-11-11T09:00:00.000Z",
                charge_cents: 2299,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-01-25T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-12-16T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d00000000000000000000029",
              name: "quick-finch.cloud",
              tld: "cloud",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2026-12-25T09:00:00.000Z",
              expires_at: "2027-12-25T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-11-20T09:00:00.000Z",
                charge_cents: 2499,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-02-03T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2026-12-25T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000002a",
              name: "fancy-marten.studio",
              tld: "studio",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2027-01-03T09:00:00.000Z",
              expires_at: "2028-01-03T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-11-29T09:00:00.000Z",
                charge_cents: 2899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-02-12T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2027-01-03T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000002b",
              name: "bright-bison.site",
              tld: "site",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2027-01-12T09:00:00.000Z",
              expires_at: "2028-01-12T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-12-08T09:00:00.000Z",
                charge_cents: 2999,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-02-21T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2027-01-12T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            },
            {
              id: "d0000000000000000000002c",
              name: "bold-moose.com",
              tld: "com",
              status: "active",
              holds: [],
              registration_mode: "own_name",
              registrant: {
                first_name: "Ada",
                last_name: "Example",
                organization: null,
                email: "ada@example.com",
                country: "CA"
              },
              created_at: "2027-01-21T09:00:00.000Z",
              expires_at: "2028-01-21T09:00:00.000Z",
              transfer_lock: !0,
              nameservers: {
                mode: "hoody",
                hosts: []
              },
              verification: {
                status: "verified",
                deadline_at: null,
                email_masked: "a**@example.com"
              },
              renewal: {
                auto_renew: !0,
                renew_lead_days: 35,
                renews_at: "2027-12-17T09:00:00.000Z",
                charge_cents: 1899,
                will_renew: !0,
                wallet_coverage: "covers_term",
                years: 1,
                grace_ends_at: "2028-03-01T09:00:00.000Z",
                restore_available: !1,
                moved_away: !1
              },
              point: null,
              mail: null,
              https_only: !1,
              registered_at: "2027-01-21T09:00:00.000Z",
              dns: {
                zone_version: 3,
                etag: "zone:v3",
                publish_status: "published",
                published_at: "2026-11-09T09:00:00.000Z",
                ttl_editable: !0,
                ttl_min: 300,
                ttl_max: 86400,
                ttl_default: 3600
              }
            }
          ],
          next_cursor: null
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/ip/lookup?ip=203.0.113.148%2C203.0.113.135%2C203.0.113.122%2C203.0.113.109%2C203.0.113.96%2C203.0.113.83%2C203.0.113.70%2C203.0.113.57%2C203.0.113.44%2C203.0.113.31",
      status: 200,
      body: {
        data: {
          "203.0.113.148": {
            ip: "203.0.113.148",
            country: "AU"
          },
          "203.0.113.135": {
            ip: "203.0.113.135",
            country: "BR"
          },
          "203.0.113.122": {
            ip: "203.0.113.122",
            country: "DE"
          },
          "203.0.113.109": {
            ip: "203.0.113.109",
            country: "ZA"
          },
          "203.0.113.96": {
            ip: "203.0.113.96",
            country: "GB"
          },
          "203.0.113.83": null,
          "203.0.113.70": {
            ip: "203.0.113.70",
            country: "FR"
          },
          "203.0.113.57": {
            ip: "203.0.113.57",
            country: "IN"
          },
          "203.0.113.44": {
            ip: "203.0.113.44",
            country: "JP"
          },
          "203.0.113.31": {
            ip: "203.0.113.31",
            country: "US"
          }
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/ip/lookup?ip=203.0.113.18%2C203.0.113.5%2C203.0.113.242%2C203.0.113.229%2C203.0.113.216%2C203.0.113.203%2C203.0.113.190%2C203.0.113.177%2C203.0.113.164%2C203.0.113.151%2C203.0.113.138%2C203.0.113.125%2C203.0.113.112%2C203.0.113.99%2C203.0.113.86%2C203.0.113.73%2C203.0.113.60",
      status: 200,
      body: {
        data: {
          "203.0.113.18": {
            ip: "203.0.113.18",
            country: "AU"
          },
          "203.0.113.5": {
            ip: "203.0.113.5",
            country: "BR"
          },
          "203.0.113.242": {
            ip: "203.0.113.242",
            country: "DE"
          },
          "203.0.113.229": {
            ip: "203.0.113.229",
            country: "ZA"
          },
          "203.0.113.216": null,
          "203.0.113.203": {
            ip: "203.0.113.203",
            country: "SG"
          },
          "203.0.113.190": {
            ip: "203.0.113.190",
            country: "FR"
          },
          "203.0.113.177": {
            ip: "203.0.113.177",
            country: "IN"
          },
          "203.0.113.164": {
            ip: "203.0.113.164",
            country: "JP"
          },
          "203.0.113.151": {
            ip: "203.0.113.151",
            country: "US"
          },
          "203.0.113.138": {
            ip: "203.0.113.138",
            country: "AU"
          },
          "203.0.113.125": null,
          "203.0.113.112": {
            ip: "203.0.113.112",
            country: "DE"
          },
          "203.0.113.99": {
            ip: "203.0.113.99",
            country: "ZA"
          },
          "203.0.113.86": {
            ip: "203.0.113.86",
            country: "GB"
          },
          "203.0.113.73": {
            ip: "203.0.113.73",
            country: "SG"
          },
          "203.0.113.60": {
            ip: "203.0.113.60",
            country: "FR"
          }
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/account",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          state: "active",
          subdomain: {
            label: "ada",
            platform_domain_id: "6d0000000000000000000001",
            domain_name: "ada.hoody-mail.example.test"
          },
          subdomain_catch_all: !0,
          default_mailbox_id: "7b0000000000000000000001",
          sending_state: "ok",
          holds: [],
          subdomain_changed_at: 1789290000,
          created_at: 1789290000
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/addresses",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "ad0000000000000000000001",
              mailbox_id: "7b0000000000000000000001",
              address: "ada@hoody-mail.example.test",
              domain: "base",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "primary",
              generated: !1,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789290000
            },
            {
              id: "ad0000000000000000000002",
              mailbox_id: "7b0000000000000000000001",
              address: "signups@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "alias",
              generated: !1,
              note: "Sign-ups",
              state: "active",
              expires_at: null,
              created_at: 1791018000
            },
            {
              id: "ad0000000000000000000003",
              mailbox_id: "7b0000000000000000000001",
              address: "quiet-otter-4821@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter sign-up",
              state: "active",
              expires_at: 1793264400,
              created_at: 1792659600
            },
            {
              id: "ad0000000000000000000004",
              mailbox_id: "7b0000000000000000000002",
              address: "invoices@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "alias",
              generated: !1,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1791968400
            },
            {
              id: "ad0000000000000000000005",
              mailbox_id: "7b0000000000000000000003",
              address: "alerts@hoodymail.test",
              domain: "base",
              platform_domain_id: "6d0000000000000000000002",
              domain_id: null,
              kind: "primary",
              generated: !1,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790154000
            },
            {
              id: "ad0000000000000000000064",
              mailbox_id: "7b0000000000000000000001",
              address: "golden-gazelle-4100@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "paused",
              expires_at: null,
              created_at: 1792573200
            },
            {
              id: "ad0000000000000000000065",
              mailbox_id: "7b0000000000000000000001",
              address: "rapid-raven-4101@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1792486800
            },
            {
              id: "ad0000000000000000000066",
              mailbox_id: "7b0000000000000000000001",
              address: "proud-koala-4102@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1792400400
            },
            {
              id: "ad0000000000000000000067",
              mailbox_id: "7b0000000000000000000001",
              address: "gentle-raven-4103@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1792314000
            },
            {
              id: "ad0000000000000000000068",
              mailbox_id: "7b0000000000000000000001",
              address: "dandy-coyote-4104@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1792227600
            },
            {
              id: "ad0000000000000000000069",
              mailbox_id: "7b0000000000000000000001",
              address: "witty-raven-4105@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1792141200
            },
            {
              id: "ad000000000000000000006a",
              mailbox_id: "7b0000000000000000000001",
              address: "cosmic-bison-4106@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1792054800
            },
            {
              id: "ad000000000000000000006b",
              mailbox_id: "7b0000000000000000000001",
              address: "gentle-panda-4107@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1791968400
            },
            {
              id: "ad000000000000000000006c",
              mailbox_id: "7b0000000000000000000001",
              address: "quiet-ocelot-4108@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1791882000
            },
            {
              id: "ad000000000000000000006d",
              mailbox_id: "7b0000000000000000000001",
              address: "brisk-jaguar-4109@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1791795600
            },
            {
              id: "ad000000000000000000006e",
              mailbox_id: "7b0000000000000000000001",
              address: "steady-squid-4110@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1791709200
            },
            {
              id: "ad000000000000000000006f",
              mailbox_id: "7b0000000000000000000001",
              address: "mighty-dolphin-4111@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1791622800
            },
            {
              id: "ad0000000000000000000070",
              mailbox_id: "7b0000000000000000000001",
              address: "snappy-squid-4112@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1791536400
            },
            {
              id: "ad0000000000000000000071",
              mailbox_id: "7b0000000000000000000001",
              address: "gentle-yak-4113@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1791450000
            },
            {
              id: "ad0000000000000000000072",
              mailbox_id: "7b0000000000000000000001",
              address: "smart-wombat-4114@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1791363600
            },
            {
              id: "ad0000000000000000000073",
              mailbox_id: "7b0000000000000000000001",
              address: "swift-cheetah-4115@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1791277200
            },
            {
              id: "ad0000000000000000000074",
              mailbox_id: "7b0000000000000000000001",
              address: "happy-finch-4116@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1791190800
            },
            {
              id: "ad0000000000000000000075",
              mailbox_id: "7b0000000000000000000001",
              address: "agile-sparrow-4117@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1791104400
            },
            {
              id: "ad0000000000000000000076",
              mailbox_id: "7b0000000000000000000001",
              address: "amber-squid-4118@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1791018000
            },
            {
              id: "ad0000000000000000000077",
              mailbox_id: "7b0000000000000000000001",
              address: "warm-stork-4119@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790931600
            },
            {
              id: "ad0000000000000000000078",
              mailbox_id: "7b0000000000000000000001",
              address: "vivid-otter-4120@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790845200
            },
            {
              id: "ad0000000000000000000079",
              mailbox_id: "7b0000000000000000000001",
              address: "quick-finch-4121@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "paused",
              expires_at: null,
              created_at: 1790758800
            },
            {
              id: "ad000000000000000000007a",
              mailbox_id: "7b0000000000000000000001",
              address: "fancy-marten-4122@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790672400
            },
            {
              id: "ad000000000000000000007b",
              mailbox_id: "7b0000000000000000000001",
              address: "bright-bison-4123@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790586000
            },
            {
              id: "ad000000000000000000007c",
              mailbox_id: "7b0000000000000000000001",
              address: "bold-moose-4124@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1790499600
            },
            {
              id: "ad000000000000000000007d",
              mailbox_id: "7b0000000000000000000001",
              address: "brisk-raven-4125@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790413200
            },
            {
              id: "ad000000000000000000007e",
              mailbox_id: "7b0000000000000000000001",
              address: "clever-koala-4126@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790326800
            },
            {
              id: "ad000000000000000000007f",
              mailbox_id: "7b0000000000000000000001",
              address: "gentle-ferret-4127@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1790240400
            },
            {
              id: "ad0000000000000000000080",
              mailbox_id: "7b0000000000000000000001",
              address: "fast-ferret-4128@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1790154000
            },
            {
              id: "ad0000000000000000000081",
              mailbox_id: "7b0000000000000000000001",
              address: "fast-fox-4129@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1790067600
            },
            {
              id: "ad0000000000000000000082",
              mailbox_id: "7b0000000000000000000001",
              address: "sleek-magpie-4130@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1789981200
            },
            {
              id: "ad0000000000000000000083",
              mailbox_id: "7b0000000000000000000001",
              address: "rapid-squid-4131@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789894800
            },
            {
              id: "ad0000000000000000000084",
              mailbox_id: "7b0000000000000000000001",
              address: "tidy-ibis-4132@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789808400
            },
            {
              id: "ad0000000000000000000085",
              mailbox_id: "7b0000000000000000000001",
              address: "amber-crane-4133@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1789722000
            },
            {
              id: "ad0000000000000000000086",
              mailbox_id: "7b0000000000000000000001",
              address: "sunny-moose-4134@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789635600
            },
            {
              id: "ad0000000000000000000087",
              mailbox_id: "7b0000000000000000000001",
              address: "proud-stork-4135@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1789549200
            },
            {
              id: "ad0000000000000000000088",
              mailbox_id: "7b0000000000000000000001",
              address: "epic-gazelle-4136@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1789462800
            },
            {
              id: "ad0000000000000000000089",
              mailbox_id: "7b0000000000000000000001",
              address: "fast-puffin-4137@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789376400
            },
            {
              id: "ad000000000000000000008a",
              mailbox_id: "7b0000000000000000000001",
              address: "proud-llama-4138@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789290000
            },
            {
              id: "ad000000000000000000008b",
              mailbox_id: "7b0000000000000000000001",
              address: "zesty-ocelot-4139@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1789203600
            },
            {
              id: "ad000000000000000000008c",
              mailbox_id: "7b0000000000000000000001",
              address: "noble-koala-4140@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789117200
            },
            {
              id: "ad000000000000000000008d",
              mailbox_id: "7b0000000000000000000001",
              address: "snappy-crane-4141@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1789030800
            },
            {
              id: "ad000000000000000000008e",
              mailbox_id: "7b0000000000000000000001",
              address: "happy-yak-4142@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "paused",
              expires_at: null,
              created_at: 1788944400
            },
            {
              id: "ad000000000000000000008f",
              mailbox_id: "7b0000000000000000000001",
              address: "bold-sparrow-4143@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1788858000
            },
            {
              id: "ad0000000000000000000090",
              mailbox_id: "7b0000000000000000000001",
              address: "agile-eagle-4144@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1788771600
            }
          ],
          next_cursor: "50"
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/addresses?cursor=50",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "ad0000000000000000000091",
              mailbox_id: "7b0000000000000000000001",
              address: "smart-fox-4145@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1788685200
            },
            {
              id: "ad0000000000000000000092",
              mailbox_id: "7b0000000000000000000001",
              address: "bright-fox-4146@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1788598800
            },
            {
              id: "ad0000000000000000000093",
              mailbox_id: "7b0000000000000000000001",
              address: "brisk-quail-4147@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1788512400
            },
            {
              id: "ad0000000000000000000094",
              mailbox_id: "7b0000000000000000000001",
              address: "glad-newt-4148@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1788426000
            },
            {
              id: "ad0000000000000000000095",
              mailbox_id: "7b0000000000000000000001",
              address: "smart-magpie-4149@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1788339600
            },
            {
              id: "ad0000000000000000000096",
              mailbox_id: "7b0000000000000000000001",
              address: "fancy-cheetah-4150@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1788253200
            },
            {
              id: "ad0000000000000000000097",
              mailbox_id: "7b0000000000000000000001",
              address: "golden-parrot-4151@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1788166800
            },
            {
              id: "ad0000000000000000000098",
              mailbox_id: "7b0000000000000000000001",
              address: "mighty-wombat-4152@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1788080400
            },
            {
              id: "ad0000000000000000000099",
              mailbox_id: "7b0000000000000000000001",
              address: "tidy-cobra-4153@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1787994000
            },
            {
              id: "ad000000000000000000009a",
              mailbox_id: "7b0000000000000000000001",
              address: "quiet-falcon-4154@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1787907600
            },
            {
              id: "ad000000000000000000009b",
              mailbox_id: "7b0000000000000000000001",
              address: "daring-orca-4155@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1787821200
            },
            {
              id: "ad000000000000000000009c",
              mailbox_id: "7b0000000000000000000001",
              address: "vivid-marten-4156@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "paused",
              expires_at: null,
              created_at: 1787734800
            },
            {
              id: "ad000000000000000000009d",
              mailbox_id: "7b0000000000000000000001",
              address: "kind-magpie-4157@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: "Newsletter",
              state: "active",
              expires_at: null,
              created_at: 1787648400
            },
            {
              id: "ad000000000000000000009e",
              mailbox_id: "7b0000000000000000000001",
              address: "daring-sparrow-4158@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1787562000
            },
            {
              id: "ad000000000000000000009f",
              mailbox_id: "7b0000000000000000000001",
              address: "deft-tapir-4159@ada.hoody-mail.example.test",
              domain: "subdomain",
              platform_domain_id: "6d0000000000000000000001",
              domain_id: null,
              kind: "throwaway",
              generated: !0,
              note: null,
              state: "active",
              expires_at: null,
              created_at: 1787475600
            }
          ],
          next_cursor: null
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/domains",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "d00000000000000000000001",
              name: "ada.example.test",
              name_unicode: "ada.example.test",
              state: "active",
              review: null,
              mx_state: "ok",
              dkim_state: "ok",
              catch_all_enabled: !1,
              catch_all_mailbox_id: null,
              realm_ids: [],
              last_check_at: 1792742400,
              next_check_at: 1792828800,
              created_at: 1790154000,
              revision: 3
            },
            {
              id: "d00000000000000000000002",
              name: "my-app.example.test",
              name_unicode: "my-app.example.test",
              state: "pending_proof",
              review: null,
              mx_state: "missing",
              dkim_state: "missing",
              catch_all_enabled: !1,
              catch_all_mailbox_id: null,
              realm_ids: [],
              last_check_at: 1792745400,
              next_check_at: 1792749000,
              created_at: 1792659600,
              revision: 1
            },
            {
              id: "d00000000000000000000003",
              name: "mail.example.test",
              name_unicode: "mail.example.test",
              state: "verified",
              review: null,
              mx_state: "missing",
              dkim_state: "ok",
              catch_all_enabled: !1,
              catch_all_mailbox_id: null,
              realm_ids: [],
              last_check_at: 1792738800,
              next_check_at: 1792760400,
              created_at: 1792486800,
              revision: 2
            },
            {
              id: "d00000000000000000000004",
              name: "news.example.test",
              name_unicode: "news.example.test",
              state: "verified",
              review: null,
              mx_state: "ok",
              dkim_state: "missing",
              catch_all_enabled: !1,
              catch_all_mailbox_id: null,
              realm_ids: [],
              last_check_at: 1792744200,
              next_check_at: 1792747800,
              created_at: 1792573200,
              revision: 2
            }
          ],
          next_cursor: null
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/mailboxes?limit=200",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "7b0000000000000000000001",
              address: "ada@hoody-mail.example.test",
              display_name: "Ada",
              signature_text: `Ada
Sent from Hoody`,
              state: "active",
              role: "owner",
              unread: {
                inbox: 2,
                held: 1,
                spam: 1
              },
              storage: {
                used_bytes: 182000000,
                max_bytes: 2147483648,
                as_of: 1792745700
              },
              plus_addressing: !0,
              created_at: 1789290000,
              retention_days: "none",
              trash_days: 30,
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              project_id: null,
              pgp_encrypt_fingerprint: null,
              revision: 1,
              is_default: !0,
              subdomain: {
                label: "ada",
                platform_domain_id: "6d0000000000000000000001",
                domain_name: "ada.hoody-mail.example.test"
              }
            },
            {
              id: "7b0000000000000000000002",
              address: "work@ada.hoody-mail.example.test",
              display_name: "Ada at work",
              signature_text: `Ada
Sent from Hoody`,
              state: "active",
              role: "owner",
              unread: {
                inbox: 1,
                held: 0,
                spam: 0
              },
              storage: {
                used_bytes: 64000000,
                max_bytes: 2147483648,
                as_of: 1792746000
              },
              plus_addressing: !0,
              created_at: 1789290000,
              retention_days: "none",
              trash_days: 30,
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              project_id: null,
              pgp_encrypt_fingerprint: null,
              revision: 1
            },
            {
              id: "7b0000000000000000000003",
              address: "alerts@hoodymail.test",
              display_name: "Alerts",
              signature_text: `Ada
Sent from Hoody`,
              state: "active",
              role: "owner",
              unread: {
                inbox: 0,
                held: 0,
                spam: 0
              },
              storage: {
                used_bytes: 182000000,
                max_bytes: 2147483648,
                as_of: 1792745700
              },
              plus_addressing: !0,
              created_at: 1789290000,
              retention_days: "none",
              trash_days: 30,
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              project_id: null,
              pgp_encrypt_fingerprint: null,
              revision: 1
            }
          ],
          next_cursor: null
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/platform-domains",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              id: "6d0000000000000000000001",
              name: "hoody-mail.example.test",
              is_default: !0,
              subdomains: !0,
              usable: !0
            },
            {
              id: "6d0000000000000000000002",
              name: "hoodymail.test",
              is_default: !1,
              subdomains: !1,
              usable: !0
            }
          ]
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/summary",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          mailboxes: [
            {
              id: "7b0000000000000000000001",
              address: "ada@hoody-mail.example.test",
              unread: {
                inbox: 2,
                held: 1,
                spam: 1
              }
            },
            {
              id: "7b0000000000000000000002",
              address: "work@ada.hoody-mail.example.test",
              unread: {
                inbox: 1,
                held: 0,
                spam: 0
              }
            },
            {
              id: "7b0000000000000000000003",
              address: "alerts@hoodymail.test",
              unread: {
                inbox: 0,
                held: 0,
                spam: 0
              }
            }
          ],
          unread_total: 3,
          sending_state: "ok",
          forwarding_paused: !1,
          domains_failing: 0,
          poll_seconds: 60,
          sends_today: 12,
          sends_max: 100
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/threads?folder=inbox",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          items: [
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0001",
              subject: "Your invoice for October",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792746000,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0002",
              subject: "Welcome to Hoody Email",
              participants: [
                "ada@hoody-mail.example.test",
                "notes@personal.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792740360,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0003",
              subject: "Sign-in code",
              participants: [
                "atlas@ada.hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792734720,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0003",
              subject: "Sign-in code",
              participants: [
                "reports@lab.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792731900,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0004",
              subject: "Notes from Tuesday",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792729080,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0005",
              subject: "Build finished on atlas",
              participants: [
                "ada@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792723440,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0005",
              subject: "Build finished on atlas",
              participants: [
                "notes@personal.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792720620,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0006",
              subject: "Weekly lab report",
              participants: [
                "atlas@ada.hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792717800,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0007",
              subject: "Meeting moved to Thursday",
              participants: [
                "billing@acme.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792712160,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0008",
              subject: "Receipt for your plan",
              participants: [
                "ada@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792706520,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0008",
              subject: "Receipt for your plan",
              participants: [
                "notes@personal.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792703700,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0009",
              subject: "Password reset requested",
              participants: [
                "atlas@ada.hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792700880,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0010",
              subject: "Shared folder updated",
              participants: [
                "billing@acme.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792695240,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0011",
              subject: "Your invoice for October",
              participants: [
                "ada@hoody-mail.example.test",
                "notes@personal.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792689600,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0012",
              subject: "Welcome to Hoody Email",
              participants: [
                "reports@lab.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792681140,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0013",
              subject: "Sign-in code",
              participants: [
                "billing@acme.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792678320,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0013",
              subject: "Sign-in code",
              participants: [
                "team@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792675500,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0014",
              subject: "Notes from Tuesday",
              participants: [
                "notes@personal.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792669860,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0015",
              subject: "Build finished on atlas",
              participants: [
                "atlas@ada.hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792667040,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0015",
              subject: "Build finished on atlas",
              participants: [
                "reports@lab.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792664220,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0016",
              subject: "Weekly lab report",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792661400,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0017",
              subject: "Meeting moved to Thursday",
              participants: [
                "ada@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792655760,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0018",
              subject: "Receipt for your plan",
              participants: [
                "reports@lab.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792647300,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0019",
              subject: "Password reset requested",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792644480,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0021",
              subject: "Your invoice for October",
              participants: [
                "atlas@ada.hoody-mail.example.test",
                "reports@lab.example.test"
              ],
              message_count: 2,
              unread_count: 0,
              last_at: 1792633200,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0022",
              subject: "Welcome to Hoody Email",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792627560,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0023",
              subject: "Sign-in code",
              participants: [
                "notes@personal.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792619100,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0024",
              subject: "Notes from Tuesday",
              participants: [
                "atlas@ada.hoody-mail.example.test",
                "reports@lab.example.test"
              ],
              message_count: 2,
              unread_count: 0,
              last_at: 1792616280,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0025",
              subject: "Build finished on atlas",
              participants: [
                "billing@acme.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792610640,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0025",
              subject: "Build finished on atlas",
              participants: [
                "team@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792607820,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0026",
              subject: "Weekly lab report",
              participants: [
                "ada@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792605000,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0027",
              subject: "Meeting moved to Thursday",
              participants: [
                "reports@lab.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792596540,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0028",
              subject: "Receipt for your plan",
              participants: [
                "billing@acme.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792593720,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0029",
              subject: "Password reset requested",
              participants: [
                "ada@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792588080,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0030",
              subject: "Shared folder updated",
              participants: [
                "atlas@ada.hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792582440,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0030",
              subject: "Shared folder updated",
              participants: [
                "reports@lab.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792579620,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0031",
              subject: "Your invoice for October",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792576800,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0032",
              subject: "Welcome to Hoody Email",
              participants: [
                "ada@hoody-mail.example.test",
                "notes@personal.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792571160,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0033",
              subject: "Sign-in code",
              participants: [
                "atlas@ada.hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792565520,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0034",
              subject: "Notes from Tuesday",
              participants: [
                "team@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792557060,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0035",
              subject: "Build finished on atlas",
              participants: [
                "notes@personal.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792551420,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0036",
              subject: "Weekly lab report",
              participants: [
                "atlas@ada.hoody-mail.example.test",
                "reports@lab.example.test"
              ],
              message_count: 2,
              unread_count: 0,
              last_at: 1792548600,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0037",
              subject: "Meeting moved to Thursday",
              participants: [
                "billing@acme.example.test",
                "team@hoody-mail.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792542960,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0038",
              subject: "Receipt for your plan",
              participants: [
                "ada@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792537320,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0038",
              subject: "Receipt for your plan",
              participants: [
                "notes@personal.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792534500,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0040",
              subject: "Shared folder updated",
              participants: [
                "team@hoody-mail.example.test"
              ],
              message_count: 1,
              unread_count: 0,
              last_at: 1792523220,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0041",
              subject: "Your invoice for October",
              participants: [
                "ada@hoody-mail.example.test",
                "notes@personal.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792520400,
              has_attachments: !0
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0042",
              subject: "Welcome to Hoody Email",
              participants: [
                "atlas@ada.hoody-mail.example.test",
                "reports@lab.example.test"
              ],
              message_count: 2,
              unread_count: 0,
              last_at: 1792514760,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000002",
              thread_id: "t0043",
              subject: "Sign-in code",
              participants: [
                "billing@acme.example.test"
              ],
              message_count: 1,
              unread_count: 1,
              last_at: 1792509120,
              has_attachments: !1
            },
            {
              mailbox_id: "7b0000000000000000000001",
              thread_id: "t0044",
              subject: "Notes from Tuesday",
              participants: [
                "ada@hoody-mail.example.test",
                "notes@personal.example.test"
              ],
              message_count: 2,
              unread_count: 1,
              last_at: 1792503480,
              has_attachments: !1
            }
          ],
          next_cursor: "50"
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/mail/usage",
      status: 200,
      body: {
        statusCode: 200,
        message: "OK",
        data: {
          tier: "paid",
          resets_at: 1792800000,
          items: [
            {
              key: "subdomain_granted",
              kind: "feature",
              allowed: !0
            },
            {
              key: "max_mailboxes",
              kind: "count",
              max: 10,
              used: 3,
              source: "plan"
            },
            {
              key: "max_base_addresses",
              kind: "count",
              max: 3,
              used: 1,
              source: "plan"
            },
            {
              key: "custom_domains_allowed",
              kind: "feature",
              allowed: !0
            },
            {
              key: "max_custom_domains",
              kind: "count",
              max: 5,
              used: 2,
              source: "plan"
            },
            {
              key: "catch_all_allowed",
              kind: "feature",
              allowed: !0
            },
            {
              key: "plus_addressing_allowed",
              kind: "feature",
              allowed: !0
            },
            {
              key: "max_aliases",
              kind: "count",
              max: 100,
              used: 4,
              source: "custom"
            },
            {
              key: "max_throwaways",
              kind: "count",
              max: 300,
              used: 61,
              source: "plan"
            },
            {
              key: "throwaways_per_day",
              kind: "daily",
              max: 100,
              used: 2,
              source: "plan"
            },
            {
              key: "sending_mode",
              kind: "enum",
              value: "full"
            },
            {
              key: "sends_per_account_per_day",
              kind: "daily",
              max: 500,
              used: 12,
              source: "plan",
              effective_max: 100,
              ramp_next_at: 1792918800
            },
            {
              key: "sends_per_mailbox_per_day",
              kind: "daily",
              max: 250
            },
            {
              key: "recipients_per_message",
              kind: "count",
              max: 25
            },
            {
              key: "max_message_size_mb",
              kind: "bytes",
              max: 25
            },
            {
              key: "storage_per_mailbox_mb",
              kind: "bytes",
              max: 2048
            },
            {
              key: "storage_per_account_mb",
              kind: "bytes",
              max: 10240
            },
            {
              key: "mail_cache_mb",
              kind: "bytes",
              max: 500,
              used: 500,
              source: "plan"
            },
            {
              key: "retention_days_max",
              kind: "days",
              value: "none"
            },
            {
              key: "trash_days",
              kind: "days",
              value: 30
            },
            {
              key: "max_hooks",
              kind: "count",
              max: 20,
              used: 2,
              source: "plan"
            },
            {
              key: "hook_calls_per_day",
              kind: "daily",
              max: 1e4,
              used: 37,
              source: "plan"
            },
            {
              key: "ai_filter_allowed",
              kind: "feature",
              allowed: !0
            },
            {
              key: "ai_filter_calls_per_day",
              kind: "daily",
              max: 1000,
              used: 5,
              source: "plan"
            },
            {
              key: "forwarding_allowed",
              kind: "feature",
              allowed: !0
            },
            {
              key: "max_forward_destinations",
              kind: "count",
              max: 3,
              used: 2,
              source: "plan"
            },
            {
              key: "forwards_per_day",
              kind: "daily",
              max: 100,
              used: 4,
              source: "plan"
            },
            {
              key: "auto_reply_allowed",
              kind: "feature",
              allowed: !0
            },
            {
              key: "sharing_allowed",
              kind: "feature",
              allowed: !0
            }
          ],
          sending: {
            mode: "full",
            state: "ok",
            external_available: !0
          },
          forwarding: {
            available: "on"
          },
          hooks: {
            computer_targets_available: !0
          },
          image_proxy: !0,
          ai_filter: {
            available: !0
          },
          mailboxes: [
            {
              id: "7b0000000000000000000001",
              address: "ada@hoody-mail.example.test",
              storage_used_bytes: 182000000,
              storage_max_bytes: 2147483648,
              sends_today: 4,
              sends_max: 250
            },
            {
              id: "7b0000000000000000000002",
              address: "work@ada.hoody-mail.example.test",
              storage_used_bytes: 64000000,
              storage_max_bytes: 2147483648,
              sends_today: 4,
              sends_max: 250
            },
            {
              id: "7b0000000000000000000003",
              address: "alerts@hoodymail.test",
              storage_used_bytes: 182000000,
              storage_max_bytes: 2147483648,
              sends_today: 4,
              sends_max: 250
            }
          ]
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/notifications/summary",
      status: 200,
      body: {
        data: {
          unread_count: 26,
          is_capped: !1,
          unread_cap: 99,
          latest_id: "4e0000000000000000000000",
          latest_created_at: "2026-10-23T02:56:00.000Z",
          poll_interval_seconds: 300
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/notifications?read_only=true&limit=100&page=1",
      status: 200,
      body: {
        data: [
          {
            id: "4e001e000000000000000000",
            title: "Storage share fancy-marten expires tomorrow",
            message: 'The share "fancy-marten" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T00:26:00.000Z",
            is_read: !0
          },
          {
            id: "4e001f000000000000000000",
            title: "Hoody news: bright-bison",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-21T23:33:00.000Z",
            is_read: !0
          },
          {
            id: "4e0020000000000000000000",
            title: "Computer bold-moose stopped",
            message: "bold-moose stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T22:40:00.000Z",
            is_read: !0
          },
          {
            id: "4e0021000000000000000000",
            title: "Payment received for brisk-raven",
            message: "Your payment for brisk-raven was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-21T21:47:00.000Z",
            is_read: !0
          },
          {
            id: "4e0022000000000000000000",
            title: "Server clever-koala rental ends in 3 days",
            message: "Your rental of clever-koala ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-21T20:54:00.000Z",
            is_read: !0
          },
          {
            id: "4e0023000000000000000000",
            title: "Computer gentle-ferret is running",
            message: "gentle-ferret finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T20:01:00.000Z",
            is_read: !0
          },
          {
            id: "4e0024000000000000000000",
            title: "Planned maintenance for fast-ferret",
            message: "The server for fast-ferret restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-21T19:08:00.000Z",
            is_read: !0
          },
          {
            id: "4e0025000000000000000000",
            title: "Renewal coming up for fast-fox",
            message: "Your paid server for fast-fox renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-21T18:15:00.000Z",
            is_read: !0
          },
          {
            id: "4e0026000000000000000000",
            title: "Storage share sleek-magpie expires tomorrow",
            message: 'The share "sleek-magpie" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T17:22:00.000Z",
            is_read: !0
          },
          {
            id: "4e0027000000000000000000",
            title: "Hoody news: rapid-squid",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-21T16:29:00.000Z",
            is_read: !0
          },
          {
            id: "4e0028000000000000000000",
            title: "Computer tidy-ibis stopped",
            message: "tidy-ibis stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T15:36:00.000Z",
            is_read: !0
          },
          {
            id: "4e0029000000000000000000",
            title: "Payment received for amber-crane",
            message: "Your payment for amber-crane was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-21T14:43:00.000Z",
            is_read: !0
          },
          {
            id: "4e002a000000000000000000",
            title: "Server sunny-moose rental ends in 3 days",
            message: "Your rental of sunny-moose ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-21T13:50:00.000Z",
            is_read: !0
          },
          {
            id: "4e002b000000000000000000",
            title: "Computer proud-stork is running",
            message: "proud-stork finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T12:57:00.000Z",
            is_read: !0
          },
          {
            id: "4e002c000000000000000000",
            title: "Planned maintenance for epic-gazelle",
            message: "The server for epic-gazelle restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-21T12:04:00.000Z",
            is_read: !0
          },
          {
            id: "4e002d000000000000000000",
            title: "Renewal coming up for fast-puffin",
            message: "Your paid server for fast-puffin renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-21T11:11:00.000Z",
            is_read: !0
          },
          {
            id: "4e002e000000000000000000",
            title: "Storage share proud-llama expires tomorrow",
            message: 'The share "proud-llama" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T10:18:00.000Z",
            is_read: !0
          },
          {
            id: "4e002f000000000000000000",
            title: "Hoody news: zesty-ocelot",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-21T09:25:00.000Z",
            is_read: !0
          },
          {
            id: "4e0030000000000000000000",
            title: "Computer noble-koala stopped",
            message: "noble-koala stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T08:32:00.000Z",
            is_read: !0
          },
          {
            id: "4e0031000000000000000000",
            title: "Payment received for snappy-crane",
            message: "Your payment for snappy-crane was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-21T07:39:00.000Z",
            is_read: !0
          },
          {
            id: "4e0032000000000000000000",
            title: "Server happy-yak rental ends in 3 days",
            message: "Your rental of happy-yak ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-21T06:46:00.000Z",
            is_read: !0
          },
          {
            id: "4e0033000000000000000000",
            title: "Computer bold-sparrow is running",
            message: "bold-sparrow finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T05:53:00.000Z",
            is_read: !0
          },
          {
            id: "4e0034000000000000000000",
            title: "Planned maintenance for agile-eagle",
            message: "The server for agile-eagle restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-21T05:00:00.000Z",
            is_read: !0
          },
          {
            id: "4e0035000000000000000000",
            title: "Renewal coming up for smart-fox",
            message: "Your paid server for smart-fox renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-21T04:07:00.000Z",
            is_read: !0
          },
          {
            id: "4e0036000000000000000000",
            title: "Storage share bright-fox expires tomorrow",
            message: 'The share "bright-fox" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T03:14:00.000Z",
            is_read: !0
          },
          {
            id: "4e0037000000000000000000",
            title: "Hoody news: brisk-quail",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-21T02:21:00.000Z",
            is_read: !0
          },
          {
            id: "4e0038000000000000000000",
            title: "Computer glad-newt stopped",
            message: "glad-newt stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-21T01:28:00.000Z",
            is_read: !0
          },
          {
            id: "4e0039000000000000000000",
            title: "Payment received for smart-magpie",
            message: "Your payment for smart-magpie was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-21T00:35:00.000Z",
            is_read: !0
          },
          {
            id: "4e003a000000000000000000",
            title: "Server fancy-cheetah rental ends in 3 days",
            message: "Your rental of fancy-cheetah ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-20T23:42:00.000Z",
            is_read: !0
          },
          {
            id: "4e003b000000000000000000",
            title: "Computer golden-parrot is running",
            message: "golden-parrot finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-20T22:49:00.000Z",
            is_read: !0
          },
          {
            id: "4e003c000000000000000000",
            title: "Planned maintenance for mighty-wombat",
            message: "The server for mighty-wombat restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-20T21:56:00.000Z",
            is_read: !0
          },
          {
            id: "4e003d000000000000000000",
            title: "Renewal coming up for tidy-cobra",
            message: "Your paid server for tidy-cobra renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-20T21:03:00.000Z",
            is_read: !0
          },
          {
            id: "4e003e000000000000000000",
            title: "Storage share quiet-falcon expires tomorrow",
            message: 'The share "quiet-falcon" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-20T20:10:00.000Z",
            is_read: !0
          },
          {
            id: "4e003f000000000000000000",
            title: "Hoody news: daring-orca",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-20T19:17:00.000Z",
            is_read: !0
          },
          {
            id: "4e0040000000000000000000",
            title: "Computer vivid-marten stopped",
            message: "vivid-marten stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-20T18:24:00.000Z",
            is_read: !0
          },
          {
            id: "4e0041000000000000000000",
            title: "Payment received for kind-magpie",
            message: "Your payment for kind-magpie was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-20T17:31:00.000Z",
            is_read: !0
          },
          {
            id: "4e0042000000000000000000",
            title: "Server daring-sparrow rental ends in 3 days",
            message: "Your rental of daring-sparrow ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-20T16:38:00.000Z",
            is_read: !0
          },
          {
            id: "4e0043000000000000000000",
            title: "Computer deft-tapir is running",
            message: "deft-tapir finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-20T15:45:00.000Z",
            is_read: !0
          },
          {
            id: "4e0044000000000000000000",
            title: "Planned maintenance for crisp-fox",
            message: "The server for crisp-fox restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-20T14:52:00.000Z",
            is_read: !0
          },
          {
            id: "4e0045000000000000000000",
            title: "Renewal coming up for sunny-finch",
            message: "Your paid server for sunny-finch renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-20T13:59:00.000Z",
            is_read: !0
          }
        ],
        pagination: {
          total: 40,
          totalPages: 1
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/notifications?unread_only=true&limit=100&page=1",
      status: 200,
      body: {
        data: [
          {
            id: "4e0000000000000000000000",
            title: "Computer atlas stopped",
            message: "atlas stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-23T02:56:00.000Z",
            is_read: !1
          },
          {
            id: "4e0001000000000000000000",
            title: "Payment received for borealis",
            message: "Your payment for borealis was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-23T02:03:00.000Z",
            is_read: !1
          },
          {
            id: "4e0002000000000000000000",
            title: "Server cedar rental ends in 3 days",
            message: "Your rental of cedar ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-23T01:10:00.000Z",
            is_read: !1
          },
          {
            id: "4e0003000000000000000000",
            title: "Computer dune is running",
            message: "dune finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-23T00:17:00.000Z",
            is_read: !1
          },
          {
            id: "4e0004000000000000000000",
            title: "Planned maintenance for ember",
            message: "The server for ember restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-22T23:24:00.000Z",
            is_read: !1
          },
          {
            id: "4e0005000000000000000000",
            title: "Renewal coming up for fjord",
            message: "Your paid server for fjord renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-22T22:31:00.000Z",
            is_read: !1
          },
          {
            id: "4e0006000000000000000000",
            title: "Storage share granite expires tomorrow",
            message: 'The share "granite" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T21:38:00.000Z",
            is_read: !1
          },
          {
            id: "4e0007000000000000000000",
            title: "Hoody news: harbor",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-22T20:45:00.000Z",
            is_read: !1
          },
          {
            id: "4e0008000000000000000000",
            title: "Computer golden-gazelle stopped",
            message: "golden-gazelle stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T19:52:00.000Z",
            is_read: !1
          },
          {
            id: "4e0009000000000000000000",
            title: "Payment received for rapid-raven",
            message: "Your payment for rapid-raven was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-22T18:59:00.000Z",
            is_read: !1
          },
          {
            id: "4e000a000000000000000000",
            title: "Server proud-koala rental ends in 3 days",
            message: "Your rental of proud-koala ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-22T18:06:00.000Z",
            is_read: !1
          },
          {
            id: "4e000b000000000000000000",
            title: "Computer gentle-raven is running",
            message: "gentle-raven finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T17:13:00.000Z",
            is_read: !1
          },
          {
            id: "4e000c000000000000000000",
            title: "Planned maintenance for dandy-coyote",
            message: "The server for dandy-coyote restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-22T16:20:00.000Z",
            is_read: !1
          },
          {
            id: "4e000d000000000000000000",
            title: "Renewal coming up for witty-raven",
            message: "Your paid server for witty-raven renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-22T15:27:00.000Z",
            is_read: !1
          },
          {
            id: "4e000e000000000000000000",
            title: "Storage share cosmic-bison expires tomorrow",
            message: 'The share "cosmic-bison" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T14:34:00.000Z",
            is_read: !1
          },
          {
            id: "4e000f000000000000000000",
            title: "Hoody news: gentle-panda",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-22T13:41:00.000Z",
            is_read: !1
          },
          {
            id: "4e0010000000000000000000",
            title: "Computer quiet-ocelot stopped",
            message: "quiet-ocelot stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T12:48:00.000Z",
            is_read: !1
          },
          {
            id: "4e0011000000000000000000",
            title: "Payment received for brisk-jaguar",
            message: "Your payment for brisk-jaguar was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-22T11:55:00.000Z",
            is_read: !1
          },
          {
            id: "4e0012000000000000000000",
            title: "Server steady-squid rental ends in 3 days",
            message: "Your rental of steady-squid ends on Oct 26. Extend it from Market to keep your computers running.",
            severity: "WARNING",
            type: "BILLING",
            created_at: "2026-10-22T11:02:00.000Z",
            is_read: !1
          },
          {
            id: "4e0013000000000000000000",
            title: "Computer mighty-dolphin is running",
            message: "mighty-dolphin finished being created and is running.",
            severity: "SUCCESS",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T10:09:00.000Z",
            is_read: !1
          },
          {
            id: "4e0014000000000000000000",
            title: "Planned maintenance for snappy-squid",
            message: "The server for snappy-squid restarts between 02:00 and 02:30 UTC. Computers on it are unavailable for about ten minutes.",
            severity: "INFO",
            type: "MAINTENANCE",
            created_at: "2026-10-22T09:16:00.000Z",
            is_read: !1
          },
          {
            id: "4e0015000000000000000000",
            title: "Renewal coming up for gentle-yak",
            message: "Your paid server for gentle-yak renews in 5 days for $12.00.",
            severity: "INFO",
            type: "BILLING",
            created_at: "2026-10-22T08:23:00.000Z",
            is_read: !1
          },
          {
            id: "4e0016000000000000000000",
            title: "Storage share smart-wombat expires tomorrow",
            message: 'The share "smart-wombat" expires tomorrow.',
            severity: "WARNING",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T07:30:00.000Z",
            is_read: !1
          },
          {
            id: "4e0017000000000000000000",
            title: "Hoody news: swift-cheetah",
            message: "Notifications now explain **exactly** what Hoody sends and where you see it: https://hoody.com/notifications.",
            severity: "INFO",
            created_at: "2026-10-22T06:37:00.000Z",
            is_read: !1
          },
          {
            id: "4e0018000000000000000000",
            title: "Computer happy-finch stopped",
            message: "happy-finch stopped after running out of memory. Start it again from Computers, or open the logs to see what happened.",
            severity: "ERROR",
            type: "STATUS_UPDATE",
            created_at: "2026-10-22T05:44:00.000Z",
            is_read: !1
          },
          {
            id: "4e0019000000000000000000",
            title: "Payment received for agile-sparrow",
            message: "Your payment for agile-sparrow was received. Your wallet balance is now $34.50.",
            severity: "SUCCESS",
            type: "BILLING",
            created_at: "2026-10-22T04:51:00.000Z",
            is_read: !1
          }
        ],
        pagination: {
          total: 26,
          totalPages: 1
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/pools",
      status: 200,
      body: {
        data: []
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/projects/6a0000000000000000000001/stats",
      status: 200,
      body: {
        data: {
          stats: [
            {
              id: "c0a7150000000000000000a1",
              hoody_programs: {
                running_version: "20261224-101112",
                available_version: "20261228-124500",
                update_ready: !0
              },
              started_at: "2026-10-21T06:00:00.000Z",
              started_at_exact: !0,
              disk: {
                root: {
                  usage: 4300000000,
                  total: 40000000000
                }
              }
            },
            {
              id: "c0a7150000000000000000c3",
              hoody_programs: null,
              started_at: null,
              started_at_exact: !1
            },
            {
              id: "c0a7150000000000000000f6",
              hoody_programs: null,
              started_at: null,
              started_at_exact: !1
            }
          ]
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/projects/6a0000000000000000000002/stats",
      status: 200,
      body: {
        data: {
          stats: [
            {
              id: "c0a7150000000000000000b2",
              hoody_programs: {
                running_version: "20261228-124500",
                available_version: "20261228-124500",
                update_ready: !1
              },
              started_at: "2026-10-21T05:50:00.000Z",
              started_at_exact: !0
            },
            {
              id: "c0a7150000000000000000e5",
              hoody_programs: null,
              started_at: null,
              started_at_exact: !1
            },
            {
              id: "c0a715000000000000000107",
              hoody_programs: null,
              started_at: null,
              started_at_exact: !1
            }
          ]
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/projects/6a0000000000000000000003/stats",
      status: 200,
      body: {
        data: {
          stats: [
            {
              id: "c0a7150000000000000000d4",
              hoody_programs: null,
              started_at: null,
              started_at_exact: !1
            },
            {
              id: "c0a715000000000000000118",
              hoody_programs: null,
              started_at: null,
              started_at_exact: !1
            }
          ]
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/projects?limit=100",
      status: 200,
      body: {
        data: {
          projects: [
            {
              id: "6a0000000000000000000001",
              alias: "Home base",
              color: "#3B82F6",
              realm_ids: [
                "f1f1f1f1f1f1f1f1f1f1f1f1"
              ],
              is_default: !0,
              user_id: "64f0ada00000000000000001"
            },
            {
              id: "6a0000000000000000000002",
              alias: "Acme staging",
              color: "#10B981",
              realm_ids: [
                "f2f2f2f2f2f2f2f2f2f2f2f2"
              ],
              is_default: !1,
              user_id: "64f0ada00000000000000001"
            },
            {
              id: "6a0000000000000000000003",
              alias: "Experiments",
              color: "#F59E0B",
              realm_ids: [
                "f3f3f3f3f3f3f3f3f3f3f3f3"
              ],
              is_default: !1,
              user_id: "64f0ada00000000000000001"
            }
          ]
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/proxy/aliases?computer_id=c0a7150000000000000000a1",
      status: 200,
      body: {
        data: {
          aliases: [
            {
              id: "al-web",
              alias: "my-app-web",
              url: "https://my-app-web.custom-domain.example.test/",
              index: 3000,
              program: "http",
              created_at: "2026-10-20T10:00:00Z"
            },
            {
              id: "al-term",
              alias: "term-desk",
              url: "https://term-desk.custom-domain.example.test/",
              index: 3000,
              program: "terminal",
              created_at: "2026-10-20T10:00:00Z"
            },
            {
              id: "al-api",
              alias: "api-two",
              url: "https://api-two.custom-domain.example.test/v1",
              index: 8001,
              program: "https",
              created_at: "2026-10-20T10:00:00Z"
            },
            {
              id: "al-old",
              alias: "api-four",
              url: "https://api-four.custom-domain.example.test/",
              index: 8003,
              created_at: "2026-10-20T10:00:00Z"
            },
            {
              id: "al-sys",
              alias: "agent-door",
              url: "https://agent-door.custom-domain.example.test/",
              index: 15000,
              program: "http",
              created_at: "2026-10-20T10:00:00Z"
            }
          ]
        }
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/realms?include_usage=true",
      status: 200,
      body: {
        data: {
          realm_ids: [
            "f1f1f1f1f1f1f1f1f1f1f1f1",
            "f2f2f2f2f2f2f2f2f2f2f2f2",
            "f3f3f3f3f3f3f3f3f3f3f3f3"
          ],
          usage: {
            f1f1f1f1f1f1f1f1f1f1f1f1: {
              computers: 3
            },
            f2f2f2f2f2f2f2f2f2f2f2f2: {
              computers: 3
            },
            f3f3f3f3f3f3f3f3f3f3f3f3: {
              computers: 2
            }
          }
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/referrals/me",
      status: 200,
      body: {
        data: {
          eligible: !0,
          enrolled: !0,
          state: "active",
          enrolment_open: !0,
          level: "referrer",
          rate_percent: "5",
          creator_threshold_active_customers: 11,
          creator_rate_percent: "10",
          creator_customers: "fewer_than_3",
          codes: [
            {
              code: "k7m2q9xa",
              kind: "random",
              state: "active",
              link: "https://api.demo.invalid/auth/signup?ref=k7m2q9xa"
            },
            {
              code: "maya-builds",
              kind: "vanity",
              state: "active",
              link: "https://api.demo.invalid/auth/signup?ref=maya-builds"
            }
          ],
          vanity_codes_left: 2,
          counts: {
            signed_up: "7",
            paying: "fewer_than_3",
            active: "fewer_than_3"
          },
          credit: {
            pending: "8.00",
            available: "12.40",
            reversed: "0.00",
            owed: "0.00"
          },
          monthly: [
            {
              month: "2026-10",
              earned: "6.40",
              reversed: "0.00"
            },
            {
              month: "2026-09",
              earned: "9.00",
              reversed: "0.00"
            },
            {
              month: "2026-07",
              earned: "5.00",
              reversed: "0.00"
            }
          ],
          next_release_at: "2026-12-03T00:00:00.000Z"
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/reservations?limit=200&offset=0",
      status: 200,
      body: {
        statusCode: 200,
        data: [
          {
            id: "r01",
            state: "pending",
            days: 30,
            total_paid_cents: 17800,
            delivery_hours_quoted: 72,
            setup_time_minutes_quoted: 30,
            hold_days_quoted: 10,
            rental_cents: 15300,
            setup_fee_cents: 2500,
            server_id: null,
            rental_id: null,
            ready_by: "2026-11-14T09:00:00.000Z",
            created_at: "2026-11-09T09:00:00.000Z",
            offer_snapshot: {
              name: "Frankfurt XL",
              city: "Frankfurt",
              country: "DE",
              cpu_cores: 24,
              ram_gb: 256,
              disks: [
                {
                  capacity_gb: 3840,
                  count: 1
                }
              ]
            }
          },
          {
            id: "r02",
            state: "pending",
            days: 90,
            total_paid_cents: 84900,
            delivery_hours_quoted: 72,
            setup_time_minutes_quoted: 30,
            hold_days_quoted: 14,
            rental_cents: 82000,
            setup_fee_cents: 2900,
            server_id: null,
            rental_id: null,
            ready_by: "2026-11-09T09:00:00.000Z",
            created_at: "2026-11-02T09:00:00.000Z",
            offer_snapshot: {
              name: "Ashburn XL",
              city: "Ashburn",
              country: "US",
              cpu_cores: 32,
              ram_gb: 512,
              disks: [
                {
                  capacity_gb: 7680,
                  count: 1
                }
              ]
            }
          },
          {
            id: "r03",
            state: "fulfilled",
            days: 30,
            total_paid_cents: 8300,
            delivery_hours_quoted: 48,
            setup_time_minutes_quoted: 20,
            hold_days_quoted: 0,
            rental_cents: 6900,
            setup_fee_cents: 1400,
            server_id: "64b0c0ffee0000000000a003",
            rental_id: "64b0c0ffee0000000000b003",
            ready_by: "2026-11-06T09:00:00.000Z",
            created_at: "2026-11-03T09:00:00.000Z",
            offer_snapshot: {
              name: "Singapore XL",
              city: "Singapore",
              country: "SG",
              cpu_cores: 6,
              ram_gb: 64,
              disks: [
                {
                  capacity_gb: 1000,
                  count: 1
                }
              ]
            }
          },
          {
            id: "r04",
            state: "refunded",
            days: 90,
            total_paid_cents: 41900,
            delivery_hours_quoted: 72,
            setup_time_minutes_quoted: 30,
            hold_days_quoted: 14,
            rental_cents: 39000,
            setup_fee_cents: 2900,
            server_id: null,
            rental_id: null,
            ready_by: null,
            created_at: "2026-10-12T09:00:00.000Z",
            offer_snapshot: {
              name: "Frankfurt XL",
              city: "Frankfurt",
              country: "DE",
              cpu_cores: 24,
              ram_gb: 256,
              disks: [
                {
                  capacity_gb: 3840,
                  count: 1
                }
              ]
            }
          },
          {
            id: "r05",
            state: "fulfilled",
            days: null,
            server_id: null,
            rental_id: null,
            ready_by: null,
            created_at: "2026-09-12T09:00:00.000Z",
            offer_snapshot: {
              name: "Tokyo L",
              city: "Tokyo",
              country: "JP"
            }
          }
        ],
        total: 5
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/servers",
      status: 200,
      body: {
        data: [
          {
            server_id: "5e0000000000000000000012",
            server: {
              id: "5e0000000000000000000012",
              name: "n12",
              display_name: "Swift Otter",
              city: "Singapore",
              country: "SG",
              specs: {
                cpu_cores: 16,
                ram_gb: 64,
                disk_gb: 1000
              },
              is_vm: !1
            },
            is_free_tier: !1,
            remaining_days: 18,
            status: "active"
          },
          {
            server_id: "5e0000000000000000000007",
            server: {
              id: "5e0000000000000000000007",
              name: "fra-7",
              display_name: "Bright Lynx",
              city: "Frankfurt",
              country: "DE",
              specs: {
                cpu_cores: 4,
                ram_gb: 8,
                disk_gb: 80
              },
              is_vm: !0
            },
            is_free_tier: !1,
            remaining_days: 3,
            status: "active"
          },
          {
            server_id: "5e0000000000000000000003",
            server: {
              id: "5e0000000000000000000003",
              name: "ash-3",
              display_name: "Vivid Hawk",
              city: "Ashburn",
              country: "US",
              specs: {
                cpu_cores: 4,
                ram_gb: 8,
                disk_gb: 160
              },
              is_vm: !0
            },
            is_free_tier: !0,
            remaining_days: null,
            status: "active"
          }
        ]
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/subserver-subscriptions?limit=200&offset=0",
      status: 200,
      body: {
        data: [
          {
            id: "sub_n12",
            state: "active",
            plan: {
              title: "Large",
              price_cents_per_month: 3900,
              resources: {
                cpu_cores: 8,
                ram_gb: 32,
                disk_limit_gb: 320,
                disk_io_read_mib: 200,
                disk_io_write_mib: 200,
                network_limit_mbps: 500,
                max_computers: 8,
                snapshots_per_computer: 3,
                ai_multiplier: 4
              },
              max_proxy_aliases: 5,
              max_bot_urls: 10,
              ai_tier: "plus"
            },
            server_id: "5e0000000000000000000012",
            server_name: "n12",
            server_display_name: "Swift Otter",
            region: {
              region: "sg",
              country: "SG",
              city: "Singapore"
            },
            paid_through: "2026-12-10T09:00:00.000Z",
            auto_renew: !0
          },
          {
            id: "sub_fra7",
            state: "past_due",
            plan: {
              title: "Medium",
              price_cents_per_month: 1200,
              resources: {
                cpu_cores: 4,
                ram_gb: 8,
                disk_limit_gb: 80,
                disk_io_read_mib: 200,
                disk_io_write_mib: 200,
                network_limit_mbps: 500,
                max_computers: 8,
                snapshots_per_computer: 3,
                ai_multiplier: 4
              },
              max_proxy_aliases: 5,
              max_bot_urls: 10,
              ai_tier: "plus"
            },
            server_id: "5e0000000000000000000007",
            server_name: "fra-7",
            server_display_name: "Bright Lynx",
            region: {
              region: "de",
              country: "DE",
              city: "Frankfurt"
            },
            paid_through: "2026-10-20T09:00:00.000Z",
            auto_renew: !1
          }
        ],
        total: 2,
        limit: 50,
        offset: 0
      },
      at: "2026-10-23T09:00:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/support/tickets?limit=20",
      status: 200,
      body: {
        data: {
          tickets: [
            {
              id: "00000000000000006720a1b3",
              subject: "Computer will not start after resize",
              category: "computers",
              status: "waiting_user",
              terminal: !1,
              unread: !0,
              created_at: "2026-11-02T02:30:00.000Z",
              last_message_at: "2026-11-02T12:30:00.000Z",
              closed_at: null,
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b4",
              subject: "Invoice shows the wrong country",
              category: "billing",
              status: "open",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-02T01:00:00.000Z",
              last_message_at: "2026-11-02T11:30:00.000Z",
              closed_at: null,
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b6",
              subject: "Refund for the October charge",
              category: "billing",
              status: "closed",
              terminal: !1,
              unread: !0,
              created_at: "2026-11-01T22:00:00.000Z",
              last_message_at: "2026-11-02T09:30:00.000Z",
              closed_at: "2026-11-02T10:00:00.000Z",
              reopenable: !0
            },
            {
              id: "00000000000000006720a1b5",
              subject: "How do I add a domain?",
              category: "networking",
              status: "closed",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-01T23:30:00.000Z",
              last_message_at: "2026-11-02T10:30:00.000Z",
              closed_at: "2026-11-01T04:40:00.000Z",
              reopenable: !0
            },
            {
              id: "00000000000000006720a1b7",
              subject: "Old question about bots",
              category: "bots",
              status: "closed",
              terminal: !0,
              unread: !1,
              created_at: "2026-11-01T20:30:00.000Z",
              last_message_at: "2026-11-02T08:30:00.000Z",
              closed_at: "2026-09-01T02:00:00.000Z",
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b8",
              subject: "<b>bold</b> **subject**",
              category: "bug",
              status: "open",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-01T19:00:00.000Z",
              last_message_at: "2026-11-02T07:30:00.000Z",
              closed_at: null,
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b9",
              subject: "A ticket with many messages",
              category: "ai",
              status: "open",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-01T17:30:00.000Z",
              last_message_at: "2026-11-02T06:30:00.000Z",
              closed_at: null,
              reopenable: !1
            }
          ],
          next_cursor: null
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/support/tickets?limit=50",
      status: 200,
      body: {
        data: {
          tickets: [
            {
              id: "00000000000000006720a1b3",
              subject: "Computer will not start after resize",
              category: "computers",
              status: "waiting_user",
              terminal: !1,
              unread: !0,
              created_at: "2026-11-02T02:30:00.000Z",
              last_message_at: "2026-11-02T12:30:00.000Z",
              closed_at: null,
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b4",
              subject: "Invoice shows the wrong country",
              category: "billing",
              status: "open",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-02T01:00:00.000Z",
              last_message_at: "2026-11-02T11:30:00.000Z",
              closed_at: null,
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b6",
              subject: "Refund for the October charge",
              category: "billing",
              status: "closed",
              terminal: !1,
              unread: !0,
              created_at: "2026-11-01T22:00:00.000Z",
              last_message_at: "2026-11-02T09:30:00.000Z",
              closed_at: "2026-11-02T10:00:00.000Z",
              reopenable: !0
            },
            {
              id: "00000000000000006720a1b5",
              subject: "How do I add a domain?",
              category: "networking",
              status: "closed",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-01T23:30:00.000Z",
              last_message_at: "2026-11-02T10:30:00.000Z",
              closed_at: "2026-11-01T04:40:00.000Z",
              reopenable: !0
            },
            {
              id: "00000000000000006720a1b7",
              subject: "Old question about bots",
              category: "bots",
              status: "closed",
              terminal: !0,
              unread: !1,
              created_at: "2026-11-01T20:30:00.000Z",
              last_message_at: "2026-11-02T08:30:00.000Z",
              closed_at: "2026-09-01T02:00:00.000Z",
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b8",
              subject: "<b>bold</b> **subject**",
              category: "bug",
              status: "open",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-01T19:00:00.000Z",
              last_message_at: "2026-11-02T07:30:00.000Z",
              closed_at: null,
              reopenable: !1
            },
            {
              id: "00000000000000006720a1b9",
              subject: "A ticket with many messages",
              category: "ai",
              status: "open",
              terminal: !1,
              unread: !1,
              created_at: "2026-11-01T17:30:00.000Z",
              last_message_at: "2026-11-02T06:30:00.000Z",
              closed_at: null,
              reopenable: !1
            }
          ],
          next_cursor: null
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/users/auth/me",
      status: 200,
      body: {
        data: {
          id: "64f0ada00000000000000001",
          username: "ada",
          email: "ada@example.com",
          is_banned: !1
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/users/me/free-tier-status?eligibility=full",
      status: 200,
      body: {
        data: {
          claim_blocked_reason: "already_claimed"
        }
      }
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/vault/keys/hoody.realm-aliases",
      status: 200,
      body: {
        data: {
          value: '{"f1f1f1f1f1f1f1f1f1f1f1f1":"Personal","f2f2f2f2f2f2f2f2f2f2f2f2":"Acme client","f3f3f3f3f3f3f3f3f3f3f3f3":"Lab"}'
        }
      },
      etag: '"names-1"'
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/vault/keys/hoody.realm-aliases?if_missing=empty",
      status: 200,
      body: {
        data: {
          value: '{"f1f1f1f1f1f1f1f1f1f1f1f1":"Personal","f2f2f2f2f2f2f2f2f2f2f2f2":"Acme client","f3f3f3f3f3f3f3f3f3f3f3f3":"Lab"}'
        }
      },
      etag: '"names-1"'
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/vault/keys?realm_id=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        statusCode: 200,
        data: [
          {
            key: "github-token",
            realm_id: "f1f1f1f1f1f1f1f1f1f1f1f1",
            metadata: null,
            size_bytes: 32,
            created_at: "2026-10-20T09:15:00.000Z",
            updated_at: "2026-10-23T16:40:00.000Z"
          },
          {
            key: "db-password",
            realm_id: "f1f1f1f1f1f1f1f1f1f1f1f1",
            metadata: {
              encrypted: !0
            },
            size_bytes: 251,
            created_at: "2026-10-20T09:15:00.000Z",
            updated_at: "2026-10-23T16:40:00.000Z"
          },
          {
            key: "deploy.notes",
            realm_id: "f1f1f1f1f1f1f1f1f1f1f1f1",
            metadata: {
              owner: "ops"
            },
            size_bytes: 44,
            created_at: "2026-10-20T09:15:00.000Z",
            updated_at: "2026-10-23T16:40:00.000Z"
          }
        ]
      },
      at: "2026-10-23T16:40:00.000Z"
    },
    {
      leg: "hoody",
      method: "GET",
      url: "/vault/stats?realm_id=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        statusCode: 200,
        data: {
          total_keys: 3,
          total_size_bytes: 327,
          total_size_mb: 0.00031185150146484375,
          limit_mb: 50,
          used_percentage: 3.2,
          remaining_mb: 48.4
        }
      }
    }
  ]
};

// scripts/term/build/demo-client.ts
var Zs = Symbol.for("hoody.term.demoClient"), X = ct, ue = (e) => e.replace(/[?#].*$/s, ""), Ls = /* @__PURE__ */ new Set(["limit", "order", "sort", "json", "include_usage"]);
function ft(e) {
  let t = e.replace(/#.*$/s, "").split("?")[1] ?? "";
  return [...new URLSearchParams(t)].filter(([a, s]) => !Ls.has(a) && !(a === "page" && s === "1" || a === "offset" && s === "0")).map(([a, s]) => `${a}=${s}`).sort().join("&");
}
var Be = /* @__PURE__ */ new Map, Fe = /* @__PURE__ */ new Map;
for (let e of X.records) {
  let t = `${e.leg} ${e.method} `;
  if (!Be.has(t + e.url))
    Be.set(t + e.url, e);
  let a = `${t}${ue(e.url)} ${ft(e.url)}`;
  if (!Fe.has(a))
    Fe.set(a, e);
}
var q = (e, t) => Be.get(`${e} GET ${t}`) ?? Fe.get(`${e} GET ${ue(t)} ${ft(t)}`), Ps = (e) => e.replace(/([?&]realm=)all(?=&|#|$)/, `$1${X.context.realmId}`), mt = (e, t) => q(e, t) ?? (e === "fetch" ? q(e, Ps(t)) : void 0), W = (e, t) => {
  let a = e?.body?.data, s = t ? a?.[t] : a;
  return Array.isArray(s) ? s : [];
}, Ue = (e) => {
  let t = { ...e.server ?? {} };
  delete t.id;
  let a = J0(String(e.id));
  return { ...e, server: t, ...a ? { proxy_permissions_computer_state: a } : {} };
}, _t = (e) => ({ total: e.length, page: 1, limit: 100, totalPages: e.length > 0 ? 1 : 0 });
function js(e) {
  let t = ue(e), a = new URLSearchParams(e.replace(/#.*$/s, "").split("?")[1] ?? ""), s = [...a.keys()].filter((i) => i !== "page" && i !== "limit"), n = q("hoody", "/computers?limit=100"), o = (i, l) => ({ body: { statusCode: 200, message: "OK", data: i }, from: l }), r;
  if (n && (r = /^\/computers\/([0-9a-f]{24})$/.exec(t)) && s.every((i) => i === "runtime")) {
    let i = W(n, "computers").find((d) => d.id === r[1]);
    if (!i)
      return;
    let l = a.get("runtime") === "true" ? { runtime_info: i.status === "running" ? dt(String(i.id)) : null } : {};
    return o({ ...Ue(i), ...l }, n);
  }
  if (n && t === "/computers" && s.length === 1 && s[0] === "realm_id") {
    let i = W(n, "computers").filter((l) => Array.isArray(l.realm_ids) && l.realm_ids.includes(a.get("realm_id"))).map(Ue);
    return o({ computers: i, pagination: _t(i) }, n);
  }
  if (n && (r = /^\/projects\/([0-9a-f]{24})\/computers$/.exec(t)) && s.every((i) => i === "include_expired" || i === "include_deleting")) {
    if (!W(q("hoody", "/projects?limit=100"), "projects").some((l) => l.id === r[1]))
      return;
    let i = W(n, "computers").filter((l) => l.project_id === r[1]).map((l) => {
      let d = { ...Ue(l), server_expired: !1 };
      return delete d.ramdisk, d;
    });
    return o({ computers: i, pagination: _t(i) }, n);
  }
  if ((r = /^\/vault\/keys\/([^/]+)$/.exec(t)) && s.length === 1 && s[0] === "realm_id") {
    let i = q("hoody", `/vault/keys?realm_id=${a.get("realm_id")}`), l = decodeURIComponent(r[1]), d = W(i).find((c) => c.key === l), u = z0[l];
    return i && d && u !== void 0 ? o({ ...d, value: u }, i) : void 0;
  }
  return;
}
var Us = "realms.demo.invalid", Bs = /^https:\/\/([0-9a-f]{24})\.realms\.demo\.invalid\/api\/v1$/, Fs = (e) => e === void 0 ? null : Bs.exec(e)?.[1] ?? null;
function Gs(e, t, a) {
  let s = W(q("hoody", `/${t}?limit=100`), t).find((n) => n.id === a);
  return s === void 0 ? void 0 : Array.isArray(s.realm_ids) && s.realm_ids.includes(e);
}
function $s(e, t) {
  let a = new URLSearchParams(t.replace(/#.*$/s, "").split("?")[1] ?? ""), s = [["computers", a.get("computer_id")], ["projects", a.get("project_id")]], n = /^\/(computers|projects)\/([0-9a-f]{24})(?:\/|$)/.exec(ue(t));
  if (n)
    s.push([n[1], n[2]]);
  return s.some(([o, r]) => r !== null && Gs(e, o, r) === !1);
}
var Hs = { "/computers": "computers", "/projects": "projects", "/events": "events" };
function zs(e, t, a) {
  let s = Hs[ue(t)], n = a?.data, o = s && n && typeof n === "object" ? n[s] : void 0;
  if (!s || !Array.isArray(o))
    return a;
  let r = o.filter((d) => Array.isArray(d.realm_ids) && d.realm_ids.includes(e)), i = { ...n, [s]: r }, l = i.pagination;
  if (l && typeof l === "object")
    i.pagination = { ...l, total: r.length, ..."totalPages" in l ? { totalPages: r.length > 0 ? 1 : 0 } : {}, ..."has_more" in l ? { has_more: !1 } : {} };
  return { ...a, data: i };
}
var Ys = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/, Ks = /(_at|At|mtime|_time)$/, Ws = Date.parse(X.recordedAt), qs = 157680000000, Xs = (e, t) => Ks.test(e) && Number.isFinite(t) && Math.abs(t - Ws) <= qs;
function de(e, t, a = "") {
  if (typeof e === "string")
    return Ys.test(e) ? new Date(Date.parse(e) + t).toISOString() : e;
  if (typeof e === "number")
    return Xs(a, e) ? e + t : e;
  if (Array.isArray(e))
    return e.map((s) => de(s, t, a));
  if (e && typeof e === "object")
    return Object.fromEntries(Object.entries(e).map(([s, n]) => [s, de(n, t, s)]));
  return e;
}
var pt = () => ({ status: 0, notSent: !0, code: "DEMO_READ_ONLY" }), ht = Object.freeze({ profile: "demo", ...X.context });
function yt(e = Date.now) {
  let t = (a) => e() - Date.parse(a.at ?? X.recordedAt);
  return {
    [Zs]: !0,
    identity: { kind: "account", uid: X.account, sid: "demo" },
    realmApiDomain: Us,
    async request(a, s, n, o) {
      if (a !== "GET")
        throw pt();
      if (o?.beforeWire && !o.beforeWire())
        throw { status: 0, notSent: !0, stale: !0 };
      let r = Fs(o?.base);
      if (r !== null && $s(r, s))
        throw { status: 404, code: "NOT_FOUND" };
      let i = (u) => r === null ? u : zs(r, s, u), l = Y0(a, s, e());
      if (l)
        return o?.onEtag?.(null), i(l);
      let d = mt("hoody", s);
      if (!d) {
        let u = js(s);
        if (!u)
          throw { status: 404, code: "NOT_FOUND" };
        return o?.onEtag?.(null), i(de(u.body, t(u.from)));
      }
      if (d.status < 200 || d.status > 299)
        throw { status: d.status, code: d.body?.error ?? null, data: d.body };
      return o?.onEtag?.(d.etag ?? null), i(de(d.body, t(d)));
    },
    async fetch(a, s, n) {
      if ((s?.method ?? "GET").toUpperCase() !== "GET")
        throw pt();
      if (n?.beforeWire && !n.beforeWire())
        throw { status: 0, notSent: !0, stale: !0 };
      let o = ut(a, e());
      if (o)
        return new Response(o.type ? String(o.body) : JSON.stringify(o.body), { status: o.status, headers: { "content-type": o.type ?? "application/json" } });
      let r = mt("fetch", a);
      if (!r)
        return new Response('{"error":"NOT_FOUND"}', { status: 404, headers: { "content-type": "application/json" } });
      let i = r.status === 204 ? null : r.raw ? String(r.body) : JSON.stringify(de(r.body, t(r)));
      return new Response(i, { status: r.status, headers: { "content-type": r.type ?? "application/json" } });
    }
  };
}

// scripts/term/build/node-runtime.ts
class L extends Error {
  code;
  constructor(e, t) {
    super(`${e}: ${t}`);
    this.code = e;
    this.name = "HubNodeError";
  }
}
var bt = () => `${process.platform}-${process.arch}`;
function er(e, t, a = bt()) {
  let s = t[a];
  if (!s)
    throw new L("TERM_HUB_NODE_PLATFORM", `this package carries no terminal Hub library for ${a}`);
  if (process.platform !== "linux")
    throw new L("TERM_HUB_NODE_PLATFORM", `the terminal Hub library is opened through /proc, which ${process.platform} has not`);
  let n;
  try {
    n = M.openSync(Ge.join(e, s.file), M.constants.O_RDONLY | M.constants.O_NOFOLLOW | M.constants.O_NONBLOCK);
  } catch {
    throw new L("TERM_HUB_NODE_LIBRARY", `${s.file} cannot be opened (missing, or a link)`);
  }
  try {
    if (!M.fstatSync(n).isFile())
      throw new L("TERM_HUB_NODE_LIBRARY", `${s.file} is not a regular file`);
    let o = Vs.createHash("sha256"), r = Buffer.alloc(1048576);
    for (let i = 0;; ) {
      let l = M.readSync(n, r, 0, r.length, i);
      if (l === 0)
        break;
      o.update(r.subarray(0, l)), i += l;
    }
    if (o.digest("hex") !== s.sha256)
      throw new L("TERM_HUB_NODE_LIBRARY", `${s.file} is not the library this package was built with`);
  } catch (o) {
    throw M.closeSync(n), o;
  }
  return `/proc/self/fd/${n}`;
}
function tr(e, t) {
  let a;
  try {
    a = e.dlopen(t, {});
  } catch {
    throw new L("TERM_HUB_NODE_LIBRARY", `this machine cannot load the terminal Hub library for ${bt()}`);
  }
  try {
    e.dlclose(a.lib);
  } catch {}
}
function ar(e, t = {}) {
  let a = Xe(e);
  if (a === null)
    return null;
  let s = Ge.join(a, "node-compile"), n = t.uid ?? process.getuid?.() ?? -1;
  try {
    M.mkdirSync(s, { recursive: !0, mode: 448 });
    let o = M.lstatSync(s);
    if (!o.isDirectory() || n >= 0 && o.uid !== n || (o.mode & 511) !== 448)
      return null;
    return Ve(s, n, t.gid ?? process.getgid?.() ?? -1), s;
  } catch {
    return null;
  }
}
function vt(e, t, a = Js.homedir) {
  let s = null;
  return {
    launcher: async () => ({
      runInHubCache: async (o) => (_e(process.env), o()),
      hubMain: (o) => _0(o),
      openStore: async (o) => {
        let r;
        try {
          r = await ke();
        } catch {
          r = () => !1;
        }
        let i = o.client?.identity?.uid, l = o0({ home: a(), apiOrigin: o.apiOrigin, uid: typeof i === "string" ? i : "", tryLock: r }), d = {};
        try {
          d = d0(l.area);
        } catch {}
        return { store: l, resume: d, close: () => l.close() };
      },
      revokeBootKeysAtLogout: async (o) => {
        let r;
        try {
          r = await ke();
        } catch {
          r = () => !1;
        }
        return v0({ home: a(), apiOrigin: o.apiOrigin, uid: o.uid, tryLock: r, revoke: o.revoke });
      },
      installSystemLibrary: async () => {
        throw new L("TERM_HUB_NODE_PLATFORM", "the npm package installs no system library; the standalone hoody binary does (hoody hub --install-library)");
      }
    }),
    load: () => s ??= (async () => {
      let o = pe();
      if (!o)
        throw new L("TERM_HUB_NODE_FFI", `node:ffi is not available in Node ${process.versions.node} (needs Node 26 or later, not started with --no-experimental-ffi)`);
      let r = er(e, t);
      try {
        tr(o, r), _e(process.env), process.env.OPENTUI_LIB_PATH = r;
        let i = ar({ XDG_CACHE_HOME: process.env.XDG_CACHE_HOME, HOME: a() });
        if (i !== null)
          try {
            gt.enableCompileCache?.(i);
          } catch {}
        return await import(Qs(Ge.join(e, "hub-term.js")).href);
      } catch (i) {
        if (process.env.OPENTUI_LIB_PATH === r)
          delete process.env.OPENTUI_LIB_PATH;
        try {
          M.closeSync(Number(r.slice(14)));
        } catch {}
        throw i;
      }
    })(),
    demo: async () => ({ client: yt(), context: { ...ht } })
  };
}

// hub-node-entry.ts
var Jr = vt(import.meta.dirname, { "linux-x64": { file: "libopentui-linux-x64.so", sha256: "b164b5df46c73cc4c963261049c9321ad67d2fda132f403360db70ccca399bf1" }, "linux-arm64": { file: "libopentui-linux-arm64.so", sha256: "48a39b0c4a19d9297610ee21454130fe5d2869e5b582436febee1e75fd58cd49" } });
export {
  Jr as hub
};
