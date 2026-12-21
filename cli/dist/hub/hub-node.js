var y0 = (e, t, s) => () => {
  if (e)
    try {
      t = e(e = 0);
    } catch (r) {
      s = [r];
    }
  if (s)
    throw s[0];
  return t;
};

// scripts/term/build/hub-cache.ts
import V from "node:fs";
import g0 from "node:os";
import L from "node:path";
function qe(e) {
  let t = e.XDG_CACHE_HOME;
  if (t && L.isAbsolute(t))
    return L.join(t, "hoody", "hub");
  let s = e.HOME;
  if (s && L.isAbsolute(s) && s !== "/")
    return L.join(s, ".cache", "hoody", "hub");
  return null;
}
function b0() {
  let e = "";
  try {
    e = V.readFileSync("/proc/self/uid_map", "utf8").trim();
  } catch {
    return -1;
  }
  if (/^0\s+0\s+4294967295$/.test(e))
    return -1;
  try {
    return Number(V.readFileSync("/proc/sys/kernel/overflowuid", "utf8").trim());
  } catch {
    return -1;
  }
}
function v0(e, t = {}) {
  let s = t.user;
  if (s === void 0)
    try {
      s = g0.userInfo().username;
    } catch {
      return !1;
    }
  let r;
  try {
    r = V.readFileSync(t.groupFile ?? "/etc/group", "utf8");
  } catch {
    return !1;
  }
  for (let a of r.split(`
`)) {
    let [o, , n, i = ""] = a.split(":");
    if (n === void 0 || Number(n) !== e || n.trim() === "")
      continue;
    let d = i.split(",").map((u) => u.trim()).filter(Boolean);
    return o === s && d.every((u) => u === s);
  }
  return !1;
}
function ze(e, t, s, r = b0(), a = v0) {
  let o = r, n = /* @__PURE__ */ new Set, i = (l) => {
    for (let c = L.dirname(l);; c = L.dirname(c))
      if (n.add(c), c === L.dirname(c))
        break;
  };
  i(L.resolve(e));
  let d;
  try {
    d = V.realpathSync(e);
  } catch {
    throw new Z("TERM_HUB_CACHE_UNSAFE", "the cache directory cannot be resolved");
  }
  i(d);
  let u = "remove its group and other write permission, or set XDG_CACHE_HOME to a directory only you can change";
  for (let l of n) {
    let c;
    try {
      c = V.statSync(l);
    } catch {
      throw new Z("TERM_HUB_CACHE_UNSAFE", `${l} (above the cache directory) cannot be read`);
    }
    if (t >= 0 && c.uid !== 0 && c.uid !== t && (o < 0 || c.uid !== o))
      throw new Z("TERM_HUB_CACHE_UNSAFE", `${l} (above the cache directory) belongs to another user: set XDG_CACHE_HOME to a directory of your own`);
    if (c.mode & 512)
      continue;
    if (c.mode & 2)
      throw new Z("TERM_HUB_CACHE_UNSAFE", `${l} (above the cache directory) can be changed by other users: ${u}`);
    if (c.mode & 16 && (s < 0 || c.gid !== s || !a(c.gid)))
      throw new Z("TERM_HUB_CACHE_UNSAFE", `${l} (above the cache directory) can be changed by its group: ${u}`);
  }
}
function fe(e) {
  for (let t of k0)
    delete e[t];
}
function Xe(e) {
  fe(e);
  let t = e[We];
  if (t === void 0)
    return;
  if (e.BUN_TMPDIR === t)
    delete e.BUN_TMPDIR;
  delete e[We];
}
var We = "HOODY_HUB_CACHE", Z, k0;
var be = y0(() => {
  Z = class Z extends Error {
    code;
    constructor(e, t) {
      super(`${e}: ${t}`);
      this.code = e;
      this.name = "HubCacheError";
    }
  };
  k0 = ["OPENTUI_LIB_PATH", "OTUI_ASSET_ROOT"];
});

// scripts/term/build/node-runtime.ts
be();
import Pr from "node:crypto";
import M from "node:fs";
import * as p0 from "node:module";
import jr from "node:os";
import Fe from "node:path";
import { pathToFileURL as Ur } from "node:url";

// scripts/term/build/hub-main.ts
be();

// scripts/term/build/hub-store-open.ts
import A from "node:fs";
import U from "node:path";

// scripts/term/build/hub-store.ts
import et from "node:crypto";
import j from "node:fs";
import N from "node:path";

// scripts/term/build/node-ffi.ts
function w0(e, t) {
  let s = typeof e === "string" ? e : e instanceof Error ? e.message : "";
  return (typeof t[0] === "string" ? t[0] : t[0]?.type ?? (e instanceof Error ? e.name : void 0)) === "ExperimentalWarning" && /^FFI is an experimental feature/.test(s);
}
function pe() {
  let e = process.getBuiltinModule;
  if (typeof e !== "function")
    return null;
  let t = process.emitWarning;
  process.emitWarning = function(s, ...r) {
    if (w0(s, r))
      return;
    return t.call(process, s, ...r);
  };
  try {
    let s = e.call(process, "node:ffi");
    return s && typeof s.dlopen === "function" ? s : null;
  } catch {
    return null;
  } finally {
    process.emitWarning = t;
  }
}

// scripts/term/build/hub-store.ts
class w extends Error {
  code;
  file;
  constructor(e, t, s) {
    super(`${e}: ${t}`);
    this.code = e;
    this.file = s;
    this.name = "HubStoreError";
  }
}
var x0 = 262144, S0 = 8388608, T0 = 1048576, Ve = 448, Je = 384, A0 = (e, t) => et.createHash("sha256").update(`${e}\x00${t}`).digest("hex").slice(0, 32);
function _e(e, t, s) {
  if (!e || !N.isAbsolute(e) || e === "/")
    return null;
  return N.join(e, ".hoody", "hub", A0(t, s));
}
var E0 = (e) => et.createHash("sha256").update(e).digest("hex").slice(0, 16);
function ve(e) {
  let t = JSON.stringify({ v: 1, n: e.n, t: e.t, key: e.key, op: e.op, value: e.value });
  return `${t.slice(0, -1)},"sum":"${E0(t)}"}
`;
}
function R0(e) {
  let t;
  try {
    t = JSON.parse(e);
  } catch {
    return null;
  }
  if (!t || typeof t !== "object" || Array.isArray(t))
    return null;
  let s = t;
  if (Object.keys(s).join() !== "v,n,t,key,op,value,sum")
    return null;
  if (s.v !== 1 || !Number.isSafeInteger(s.n) || !Number.isSafeInteger(s.t) || typeof s.key !== "string" || s.op !== "set" && s.op !== "del" || typeof s.value !== "string")
    return null;
  let r = { v: 1, n: s.n, t: s.t, key: s.key, op: s.op, value: s.value };
  return ve(r) === e + `
` ? r : null;
}
var I = (e) => {
  throw new w("TERM_STORE_UNSAFE", e);
};
function O0(e, t, s, r) {
  if (!N.isAbsolute(t) || !N.isAbsolute(s) || N.resolve(t) !== t || N.resolve(s) !== s)
    I("the store path is not absolute");
  let a = N.relative(s, t);
  if (!a || a.startsWith("..") || N.isAbsolute(a))
    I("the store is not under the home directory");
  let o = [s];
  for (let n of a.split(N.sep))
    o.push(N.join(o[o.length - 1], n));
  o.forEach((n, i) => {
    let d = null;
    try {
      d = e.lstatSync(n);
    } catch {
      d = null;
    }
    if (!d) {
      if (i === 0)
        I("the home directory is missing");
      try {
        e.mkdirSync(n, { mode: Ve });
      } catch (u) {
        if (u.code !== "EEXIST")
          I("a store directory cannot be created");
      }
      ke(e, o[i - 1]), d = e.lstatSync(n);
    }
    if (!d.isDirectory())
      I("an ancestor of the store is not a real directory");
    if (d.uid !== r && d.uid !== 0)
      I("an ancestor of the store belongs to another user");
    if ((d.mode & 18) !== 0)
      I("an ancestor of the store can be written by others");
    if (i === o.length - 1 && (d.uid !== r || (d.mode & 511) !== Ve))
      I("the store directory is not private to this user");
  });
}
function ke(e, t) {
  let s = e.openSync(t, j.constants.O_RDONLY | j.constants.O_DIRECTORY | j.constants.O_NOFOLLOW);
  try {
    e.fsyncSync(s);
  } finally {
    e.closeSync(s);
  }
}
function G(e, t, s, r) {
  let a;
  try {
    a = e.openSync(t, s | j.constants.O_NOFOLLOW, Je);
  } catch (n) {
    let i = n.code;
    if (i === "ENOENT")
      throw n;
    return I(i === "EEXIST" ? "a temporary file of the store already exists" : "a store file cannot be opened as a plain file");
  }
  let o = e.fstatSync(a);
  if (!o.isFile() || o.nlink !== 1 || o.uid !== r || (o.mode & 511) !== Je)
    e.closeSync(a), I("a store file is not a private plain file of this user");
  return a;
}
function Qe(e, t, s) {
  let r = G(e, t, j.constants.O_RDONLY, s), a;
  try {
    a = e.readFileSync(r, "utf8");
  } finally {
    e.closeSync(r);
  }
  let o = /* @__PURE__ */ new Map, n = !1;
  try {
    let i = JSON.parse(a);
    if (i && i.v === 1 && i.keys && typeof i.keys === "object" && !Array.isArray(i.keys) && Object.keys(i).join() === "v,keys") {
      if (n = Object.values(i.keys).every((d) => typeof d === "string"), n)
        for (let [d, u] of Object.entries(i.keys))
          o.set(d, u);
    }
  } catch {
    n = !1;
  }
  if (!n)
    throw new w("TERM_STORE_CORRUPT", "the stored preferences cannot be read", "store.json");
  return o;
}
function he(e, t) {
  let s = { ...j, ...t.io }, r = t.uid ?? process.getuid?.() ?? -1, a = t.now ?? Date.now, o = t.pid ?? process.pid, n = j.constants, i = t.limits?.valueMax ?? x0, d = t.limits?.storeMax ?? S0, u = t.limits?.compactAt ?? T0;
  if (r < 0)
    I("this platform has no user ids");
  O0(s, e, t.home, r);
  let l = (f) => N.join(e, f), c = G(s, l("lock"), n.O_RDWR | n.O_CREAT, r), p = !t.tryLock(c), _ = /* @__PURE__ */ new Map;
  try {
    for (let [f, h] of Qe(s, l("store.json"), r))
      _.set(f, h);
  } catch (f) {
    if (f.code !== "ENOENT")
      throw s.closeSync(c), f;
  }
  let g = /* @__PURE__ */ new Map, T = 0, k = 0, F = !1, v = -1, Ze = !1;
  try {
    v = G(s, l("journal.jsonl"), p ? n.O_RDONLY : n.O_RDWR | n.O_APPEND, r);
  } catch (f) {
    if (f.code !== "ENOENT")
      throw s.closeSync(c), f;
    if (!p)
      v = G(s, l("journal.jsonl"), n.O_RDWR | n.O_APPEND | n.O_CREAT | n.O_EXCL, r), Ze = !0;
  }
  if (v >= 0)
    try {
      if (Ze)
        s.fsyncSync(v), ke(s, e);
      let f = s.readFileSync(v, "utf8"), h = f.lastIndexOf(`
`) + 1, b = f.slice(0, h);
      F = h < f.length;
      let x = !0;
      for (let R of b === "" ? [] : b.slice(0, -1).split(`
`)) {
        let S = R0(R);
        if (!S || !x && S.n !== T + 1 || S.n < 1)
          throw new w("TERM_STORE_CORRUPT", "the record of open changes cannot be read", "journal.jsonl");
        if (x = !1, T = S.n, S.op === "set")
          g.set(S.key, S.value);
        else
          g.delete(S.key);
      }
      if (k = Buffer.byteLength(b), F && !p)
        s.ftruncateSync(v, k), s.fsyncSync(v);
    } catch (f) {
      throw s.closeSync(v), s.closeSync(c), f;
    }
  let X = !1, ce = !1, me = () => {
    if (ce)
      throw new w("TERM_STORE_FAILED", "the store is closed");
    if (p)
      throw new w("TERM_STORE_READ_ONLY", "another Hub is open for this account");
    if (X)
      throw new w("TERM_STORE_FAILED", "an earlier write to the store failed");
  }, ge = (f) => {
    try {
      return f();
    } catch (h) {
      if (X = !0, h instanceof w)
        throw h;
      throw new w("TERM_STORE_FAILED", "a write to the store failed");
    }
  }, Ge = (f, h, b) => {
    if (Buffer.byteLength(h) > i)
      throw new w("TERM_STORE_TOO_LARGE", "a value is too large to keep");
    let x = b + Buffer.byteLength(f);
    for (let [R, S] of g)
      if (R !== f)
        x += Buffer.byteLength(R) + Buffer.byteLength(S);
    for (let [R, S] of _)
      if (R !== f)
        x += Buffer.byteLength(R) + Buffer.byteLength(S);
    if (x > d)
      throw new w("TERM_STORE_TOO_LARGE", "the store is full");
  }, He = (f, h) => {
    let b = l(`${f}.${o}.tmp`), x = G(s, b, n.O_WRONLY | n.O_CREAT | n.O_EXCL, r), R = Buffer.byteLength(h), S = !1;
    try {
      try {
        if (s.writeSync(x, h) !== R)
          throw new w("TERM_STORE_FAILED", "a write to the store was cut short");
        s.fsyncSync(x);
      } finally {
        s.closeSync(x);
      }
      s.renameSync(b, l(f)), S = !0;
    } finally {
      if (!S)
        try {
          s.unlinkSync(b);
        } catch {}
    }
    return ke(s, e), R;
  }, $e = () => {
    let f = T, h = [...g].map(([b, x]) => ve({ v: 1, n: ++f, t: a(), key: b, op: "set", value: x })).join("");
    k = He("journal.jsonl", h), T = f, s.closeSync(v), v = G(s, l("journal.jsonl"), n.O_RDWR | n.O_APPEND, r);
  }, Ye = (f, h, b) => {
    if (me(), h === "set")
      Ge(f, b, Buffer.byteLength(b));
    ge(() => {
      let x = ve({ v: 1, n: T + 1, t: a(), key: f, op: h, value: b }), R = s.writeSync(v, x);
      if (R !== Buffer.byteLength(x))
        throw new w("TERM_STORE_FAILED", "a write to the store was cut short");
      if (s.fsyncSync(v), T += 1, k += R, h === "set")
        g.set(f, b);
      else
        g.delete(f);
      if (k > u)
        try {
          $e();
        } catch {
          X = !0;
        }
    });
  }, Ke = (f) => {
    ge(() => {
      He("store.json", JSON.stringify({ v: 1, keys: Object.fromEntries(f) }));
    }), _.clear();
    for (let [h, b] of f)
      _.set(h, b);
  };
  return {
    readOnly: p ? "busy" : null,
    droppedTail: F,
    journalGet: (f) => g.get(f) ?? null,
    journalKeys: () => [...g.keys()],
    journalSet: (f, h) => {
      Ye(f, "set", h);
    },
    journalDel: (f) => {
      if (g.has(f))
        Ye(f, "del", "");
      else
        me();
    },
    get: (f) => _.get(f) ?? null,
    keys: () => [..._.keys()],
    set(f, h) {
      me(), Ge(f, h, Buffer.byteLength(h)), Ke(new Map(_).set(f, h));
    },
    del(f) {
      if (me(), !_.has(f))
        return;
      let h = new Map(_);
      h.delete(f), Ke(h);
    },
    failed: () => X,
    refresh() {
      if (!p || ce)
        return !1;
      let f;
      try {
        f = Qe(s, l("store.json"), r);
      } catch {
        return !1;
      }
      _.clear();
      for (let [h, b] of f)
        _.set(h, b);
      return !0;
    },
    close() {
      if (ce)
        return;
      try {
        if (!p && !X && v >= 0 && k > 0)
          ge($e);
      } catch {}
      if (ce = !0, v >= 0)
        try {
          s.closeSync(v);
        } catch {}
      try {
        s.closeSync(c);
      } catch {}
    }
  };
}
async function we() {
  let e = process.platform === "darwin" ? "libSystem.B.dylib" : "libc.so.6", t = 2, s = 4;
  if (typeof globalThis.Bun < "u") {
    let { dlopen: o } = await import("bun:ffi"), n = o(e, { flock: { args: ["i32", "i32"], returns: "i32" } });
    return (i) => n.symbols.flock(i, 6) === 0;
  }
  let r = pe();
  if (!r)
    throw Error("TERM_HUB_NODE_FFI: no node:ffi in this Node");
  let a = r.dlopen(e, { flock: { arguments: ["i32", "i32"], return: "i32" } }).functions.flock;
  return (o) => a(o, 6) === 0;
}

// scripts/term/build/hub-store-open.ts
var N0 = 3, I0 = /^(store\.json|journal\.jsonl)\.unreadable-(\d+)$/, D0 = /^(store\.json|journal\.jsonl)\.\d+\.tmp$/, tt = (e) => {
  let t = A.openSync(e, A.constants.O_RDONLY | A.constants.O_DIRECTORY);
  try {
    A.fsyncSync(t);
  } finally {
    A.closeSync(t);
  }
};
function M0(e, t, s, r) {
  let a = A.constants, o = -1;
  try {
    if (o = A.openSync(U.join(e, "lock"), a.O_RDWR | a.O_NOFOLLOW), !s(o))
      return null;
    let n = A.readdirSync(e).map((u) => I0.exec(u)).filter((u) => !!u && u[1] === t).sort((u, l) => Number(u[2]) - Number(l[2])).map((u) => u[0]), i = Math.max(0, Math.floor(r()));
    while (A.existsSync(U.join(e, `${t}.unreadable-${i}`)))
      i += 1;
    let d = `${t}.unreadable-${i}`;
    A.renameSync(U.join(e, t), U.join(e, d));
    for (let u of n.slice(0, Math.max(0, n.length - (N0 - 1))))
      try {
        A.unlinkSync(U.join(e, u));
      } catch {}
    return tt(e), d;
  } catch {
    return null;
  } finally {
    if (o >= 0)
      try {
        A.closeSync(o);
      } catch {}
  }
}
function C0(e) {
  let t = !1;
  try {
    for (let s of A.readdirSync(e))
      if (D0.test(s))
        try {
          A.unlinkSync(U.join(e, s)), t = !0;
        } catch {}
    if (t)
      tt(e);
  } catch {}
}
function st(e) {
  let t = e.now ?? Date.now, s = t(), r = _e(e.home, e.apiOrigin, e.uid), a = (n, i = []) => ({ area: null, openedAt: s, notice: { reason: n, dir: r, files: i }, close() {} });
  if (!r || !e.home)
    return a("no-home");
  let o = [];
  for (let n = 0;n < 3; n++) {
    let i;
    try {
      i = he(r, { home: e.home, tryLock: e.tryLock, now: t, ...e.pid !== void 0 ? { pid: e.pid } : {}, ...e.io ? { io: e.io } : {} });
    } catch (u) {
      if (!(u instanceof w) || u.code !== "TERM_STORE_CORRUPT")
        return a(u instanceof w && u.code === "TERM_STORE_UNSAFE" ? "unsafe" : "failed");
      let l = u.file;
      if (!l || o.some((p) => p.file === l))
        return a("unreadable", l ? [{ file: l, keptAs: null }] : []);
      let c = M0(r, l, e.tryLock, t);
      if (c === null)
        return a("unreadable", [{ file: l, keptAs: null }]);
      o.push({ file: l, keptAs: c });
      continue;
    }
    if (i.readOnly === null)
      C0(r);
    let d = o.length ? { reason: "reset", dir: r, files: o, ...i.readOnly === "busy" ? { busy: !0 } : {} } : i.readOnly === "busy" ? { reason: "busy", dir: r, files: [] } : null;
    return { area: i, openedAt: s, notice: d, close: () => {
      i.close();
    } };
  }
  return a("unreadable");
}
var L0 = { "store.json": "preferences", "journal.jsonl": "the list of changes still open" };
function Se(e) {
  if (!e)
    return null;
  switch (e.reason) {
    case "no-home":
      return "hoody hub: no home directory was found, so nothing is kept between runs and changes are off.";
    case "unsafe":
      return `hoody hub: the saved Hub data in ${e.dir ?? "your home directory"} is not private to you (owner or permissions), so it is not used. Nothing is kept between runs and changes are off.`;
    case "failed":
      return `hoody hub: the saved Hub data in ${e.dir ?? "your home directory"} could not be opened (a disk error, or the disk is full), so it is not used. Nothing is kept between runs and changes are off.`;
    case "busy":
      return "hoody hub: another Hub is open for this account, so changes are off in this one.";
    case "unreadable":
      return `hoody hub: the saved Hub data in ${e.dir ?? "your home directory"} could not be read${e.files.length ? ` (${e.files.map((t) => t.file).join(", ")})` : ""} and was left as it is. Nothing is kept between runs and changes are off. Close any other Hub and start again.`;
    case "reset": {
      let t = e.files.map((o) => L0[o.file]).join(" and "), s = e.files.map((o) => U.join(e.dir ?? "", o.keptAs ?? o.file)).join(", "), r = e.files.some((o) => o.file === "journal.jsonl") ? " A change that was still open when the Hub last closed is no longer listed: check it yourself." : "", a = e.busy ? " Another Hub is open for this account, so changes are off in this one." : "";
      return `hoody hub: the saved ${t} could not be read and started again empty. The old file is kept as ${s}.${r}${a}`;
    }
  }
}
var P0 = {
  "no-home": "Nothing is kept between runs",
  unsafe: "Saved Hub data is not used",
  unreadable: "Saved Hub data could not be read",
  failed: "Saved Hub data could not be opened",
  reset: "Saved Hub data started again empty",
  busy: "Another Hub is open"
};
function rt(e) {
  let t = Se(e);
  if (!e || t === null)
    return null;
  let s = t.replace(/^hoody hub: /, "");
  return { title: P0[e.reason], body: s.charAt(0).toUpperCase() + s.slice(1) };
}
var xe = "term.resume", j0 = /^[a-z][a-z0-9-]{0,31}$/, U0 = /^(?:all|[0-9a-f]{24})$/, at = (e) => {
  if (!e || typeof e !== "object" || Array.isArray(e))
    return {};
  let t = e;
  return { ...typeof t.page === "string" && j0.test(t.page) ? { page: t.page } : {}, ...typeof t.realmId === "string" && U0.test(t.realmId) ? { realmId: t.realmId } : {} };
};
function nt(e) {
  if (!e)
    return {};
  try {
    return at(JSON.parse(e.get(xe) ?? "null"));
  } catch {
    return {};
  }
}
function ot(e, t) {
  if (!e || e.readOnly !== null || e.failed())
    return !1;
  let s = JSON.stringify(at(t));
  try {
    if (e.get(xe) !== s)
      e.set(xe, s);
    return !0;
  } catch {
    return !1;
  }
}

// scripts/term/build/hub-main.ts
function B0(e) {
  return { area: e.area, openedAt: e.openedAt, notice: rt(e.notice) };
}
function F0(e, t, s) {
  if (t.ok !== !0)
    return !1;
  let r = Z0(t, s);
  try {
    return ot(e.area, { ...t.lastView?.page ? { page: t.lastView.page } : {}, realmId: r });
  } catch {
    return !1;
  }
}
function Z0(e, t) {
  let s = e.lastView?.realm;
  return typeof s === "string" && (s === "all" || /^[0-9a-f]{24}$/.test(s)) ? s : t;
}
function G0(e) {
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
function it(e, t) {
  let s = process, r = e.map((o) => [o, s.listeners(o)]);
  for (let [o, n] of r)
    for (let i of n)
      s.off(o, i);
  for (let o of e)
    s.on(o, t);
  let a = !0;
  return () => {
    if (!a)
      return;
    a = !1;
    for (let o of e)
      s.off(o, t);
    for (let [o, n] of r)
      for (let i of n)
        s.on(o, i);
  };
}
var H0 = ["uncaughtException", "unhandledRejection"];
function $0(e) {
  return it(H0, () => {
    try {
      e();
    } catch {}
  });
}
var dt = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 };
function Y0(e) {
  let t = Object.keys(dt).map((s) => it([s], () => {
    try {
      e(s);
    } catch {}
  }));
  return () => {
    for (let s of t)
      s();
  };
}
function K0(e, t) {
  if (!t && e.reason === "expired")
    return { code: 2, line: "hoody hub: your sign-in has expired. Run `hoody login`, then `hoody hub` again." };
  return null;
}
function W0(e, t) {
  let s = !0, r = (a) => {
    if (s && (typeof a === "string" ? a.includes("\x03") : a.includes(3)))
      t();
  };
  return e.on("data", r), { drawn: () => {
    s = !1;
  }, off: () => {
    s = !1, e.off("data", r);
  } };
}
async function lt(e) {
  let { stdin: t, stdout: s } = process;
  if (!t.isTTY || !s.isTTY)
    return process.stderr.write(`hoody hub: needs an interactive terminal (TERM_HUB_NO_TTY)
`), 2;
  let r = G0(process.env), a = e.demo ? void 0 : e.store, o = a ? Se(a.notice) : null;
  if (o)
    process.stderr.write(o + `
`);
  let n = new AbortController, i = !1, d = null, u = $0(() => {
    i = !0, n.abort();
  }), l;
  try {
    l = await e.load();
  } catch (g) {
    throw u(), g;
  }
  Xe(process.env);
  let c = null, p = Y0((g) => {
    c ??= g, n.abort();
  });
  t.setRawMode(!0);
  let _ = W0(t, () => {
    c ??= "SIGINT", n.abort();
  });
  try {
    let g = await (e.demo ? l.mountDemoHub.bind(l) : l.mountTerminalHub.bind(l))({
      client: await e.client(),
      context: e.context,
      ...e.route ? { route: e.route } : {},
      ...a ? { store: B0(a) } : {},
      io: {
        cells: { write: (k) => {
          _.drawn(), s.write(k);
        } },
        input: { onData: (k) => {
          let F = (v) => k(v.toString("utf8"));
          return t.on("data", F), () => {
            t.off("data", F);
          };
        } },
        size: () => ({ cols: s.columns ?? 80, rows: s.rows ?? 24 }),
        onResize: (k) => (s.on("resize", k), () => {
          s.off("resize", k);
        }),
        colourTier: r
      },
      onSetDefault: e.onSetDefault ?? (async () => {}),
      ...e.webOrigin ? { webOrigin: e.webOrigin } : {},
      signal: n.signal
    });
    if (i) {
      if (g.ok !== !1)
        d = "hoody hub: stopped after an error (TERM_HUB_UNCAUGHT)";
      return g.exitCode || 1;
    }
    if (a)
      F0(a, g, e.context.realmId);
    if (c !== null)
      return 128 + dt[c];
    let T = K0(g, e.demo === !0);
    if (T)
      return d = T.line, T.code;
    return g.exitCode;
  } catch {
    return process.stderr.write(`hoody hub: could not start (TERM_HUB_MOUNT_REFUSED)
`), 1;
  } finally {
    if (_.off(), p(), u(), t.isTTY)
      try {
        t.setRawMode(!1);
      } catch {}
    if (d)
      process.stderr.write(d + `
`);
    if (t.pause(), a)
      try {
        a.close();
      } catch {}
    if (o)
      process.stderr.write(o + `
`);
  }
}

// scripts/term/build/hub-store-logout.ts
import Q0 from "node:fs";

// src/term/env/secret-shaped.ts
var Te = /(?:\bhdy_[A-Za-z0-9_-]{8,}|\bhbk_[A-Za-z0-9_-]{8,}|\bBearer\s+\S{8,}|\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{16,})/;

// src/term/app/boot-keys.ts
var Ae = "term.boot_keys", ct = 8, q0 = /^[A-Za-z0-9_-]{1,64}$/, z0 = "hub.v3.changes", X0 = "attempt\x02", V0 = "term.direct.boot-token-mint:", Ee = (e) => !!e && typeof e === "object" && !Array.isArray(e), J0 = /^hoody-agent auto term [a-z0-9]{10}$/, mt = (e) => Ee(e) && Object.keys(e).every((t) => ["id", "alias", "expires_at", "at"].includes(t)) && typeof e.id === "string" && q0.test(e.id) && typeof e.alias === "string" && J0.test(e.alias) && typeof e.expires_at === "string" && e.expires_at.length <= 40 && Number.isFinite(Date.parse(e.expires_at)) && typeof e.at === "number" && Number.isFinite(e.at) && e.at >= 0;
function Re(e) {
  let t;
  try {
    t = e.get(Ae);
  } catch {
    return null;
  }
  if (t === null)
    return [];
  if (Te.test(t))
    return null;
  let s;
  try {
    s = JSON.parse(t);
  } catch {
    return null;
  }
  return Array.isArray(s) && s.length <= ct && s.every(mt) ? [...s].sort((r, a) => r.at - a.at) : null;
}
function ut(e, t) {
  if (e.readOnly !== null || e.failed() || t.length > ct || !t.every(mt))
    return !1;
  let s = JSON.stringify(t);
  if (Te.test(s))
    return !1;
  try {
    e.set(Ae, s);
  } catch {
    return !1;
  }
  let r;
  try {
    r = e.get(Ae);
  } catch {
    return !1;
  }
  return r === s;
}
function ft(e) {
  let t;
  try {
    t = e.journalGet(z0);
  } catch {
    return 1;
  }
  if (t === null)
    return 0;
  let s;
  try {
    s = JSON.parse(t);
  } catch {
    return 1;
  }
  if (!Array.isArray(s))
    return 1;
  return s.filter((r) => Ee(r) && typeof r.id === "string" && r.id.startsWith(X0) && Ee(r.meta) && typeof r.meta.base === "string" && r.meta.base.startsWith(V0)).length;
}
async function pt(e, t, s, r, a = Date.now) {
  if (e !== "rw")
    return { revoked: 0, left: null, ok: !1 };
  let o = Re(t);
  if (o === null)
    return { revoked: 0, left: null, ok: !1 };
  let n = o.filter((d) => Date.parse(d.expires_at) > a());
  if (n.length !== o.length) {
    if (!ut(t, n))
      return { revoked: 0, left: o.length, ok: !1 };
    o = n;
  }
  let i = 0;
  while (o.length > Math.max(0, r)) {
    let d = o[0], u;
    try {
      u = await s(d.id);
    } catch {
      u = "failed";
    }
    if (u !== "gone")
      return { revoked: i, left: o.length, ok: !1 };
    let l = o.slice(1);
    if (!ut(t, l))
      return { revoked: i + 1, left: o.length, ok: !1 };
    o = l, i++;
  }
  return { revoked: i, left: o.length, ok: !0 };
}

// scripts/term/build/hub-store-logout.ts
var B = (e, t = 0, s = 0, r = 0) => ({ state: e, revoked: t, left: s, open: r });
async function _t(e) {
  let t = e.uid ? _e(e.home, e.apiOrigin, e.uid) : null;
  if (!t || !e.home)
    return B("none");
  try {
    Q0.lstatSync(t);
  } catch (r) {
    return B(r.code === "ENOENT" ? "none" : "unreadable");
  }
  let s;
  try {
    s = he(t, { home: e.home, tryLock: e.tryLock, ...e.now ? { now: e.now } : {}, ...e.io ? { io: e.io } : {} });
  } catch {
    return B("unreadable");
  }
  try {
    if (s.readOnly !== null)
      return B("busy", 0, Re(s)?.length ?? 0);
    let r = ft(s), a = await pt("rw", s, e.revoke, 0, e.now);
    if (a.left === null)
      return B("unreadable", 0, 0, r);
    return B(a.ok && a.left === 0 && r === 0 ? "done" : "kept", a.revoked, a.left, r);
  } catch {
    return B("unreadable");
  } finally {
    try {
      s.close();
    } catch {}
  }
}

// scripts/term/build/demo-answers.ts
var m = (e) => new Date(e).toISOString();
var ae = [
  { id: "7a0000000000000000000001", family: "7f0000000000000000000001", title: "Small", label: "Server slice", cents: 600, cpu: 2, ram: 4, disk: 40, computers: 5, snaps: 3, net: 500, aliases: 10, bots: 25, shares: 5, tier: "plus", mult: 2, about: "A first server of your own.", features: ["2 CPU cores", "4 GB memory", "40 GB disk"] },
  { id: "7a0000000000000000000002", family: "7f0000000000000000000002", title: "Medium", label: "Server slice", cents: 1200, cpu: 4, ram: 8, disk: 80, computers: 10, snaps: 5, net: 1000, aliases: 25, bots: 50, shares: 5, tier: "plus", mult: 3, about: "Room for a few busy computers.", features: ["4 CPU cores", "8 GB memory", "80 GB disk"] },
  { id: "7a0000000000000000000003", family: "7f0000000000000000000003", title: "Large", label: "Server slice", cents: 3900, cpu: 8, ram: 32, disk: 320, computers: 25, snaps: 10, net: 1000, aliases: 50, bots: 100, shares: 25, tier: "pro", mult: 5, about: "For teams and heavy workloads.", features: ["8 CPU cores", "32 GB memory", "320 GB disk"] }
], It = (e) => ({ cpu_cores: e.cpu, ram_gb: e.ram, disk_limit_gb: e.disk, disk_io_read_mib: 400, disk_io_write_mib: 200, network_limit_mbps: e.net, max_computers: e.computers, snapshots_per_computer: e.snaps, ai_multiplier: e.mult }), ht = () => ({
  requested_locale: "en",
  plans: ae.map((e, t) => ({
    id: e.id,
    family_id: e.family,
    type: "slice",
    sort_order: t + 1,
    price_cents_per_month: e.cents,
    hold_days: 7,
    resources: It(e),
    max_proxy_aliases: e.aliases,
    max_bot_urls: e.bots,
    max_storage_shares: e.shares,
    ai_tier: e.tier,
    text: { title: e.title, description: e.about, type_label: e.label, features: e.features },
    text_locales: { title: "en", description: "en", type_label: "en", features: "en" }
  }))
}), yt = (e) => ({ family_id: e.family, title: e.title, type_label: e.label, price_cents_per_month: e.cents, hold_days: 7, resources: It(e), max_proxy_aliases: e.aliases, max_bot_urls: e.bots, max_storage_shares: e.shares, ai_tier: e.tier }), es = (e) => [
  { id: "7b0000000000000000000012", plan_id: ae[2].id, state: "active", server_id: "5e0000000000000000000012", server_name: "n12", anchor_day: 10, auto_renew: !0, paid_through: m(e + 1555200000), active_operation_id: null, delete_at: null, created_at: m(e - 6220800000), updated_at: m(e - 1036800000), plan: yt(ae[2]) },
  { id: "7b0000000000000000000007", plan_id: ae[1].id, state: "active", server_id: "5e0000000000000000000007", server_name: "fra-7", anchor_day: 3, auto_renew: !0, paid_through: m(e + 777600000), active_operation_id: null, delete_at: null, created_at: m(e - 4406400000), updated_at: m(e - 1814400000), plan: yt(ae[1]) }
], Oe = (e, t, s, r, a) => ({
  cpu: { model: e, cores: t, threads: t * 2, score: null, score_type: null },
  ram: { capacity_gb: s, type: "ECC DDR4", speed_mhz: 3200 },
  disks: { config: r.map(([o, n]) => ({ count: o, capacity_gb: n, type: "NVMe", interface: "NVMe", model: "Enterprise NVMe" })), total_gb: r.reduce((o, [n, i]) => o + n * i, 0), summary: r.map(([o, n]) => `${o} x ${n} GB NVMe`).join(" + ") },
  network: { bandwidth_mbps: a, bandwidth_formatted: a >= 1000 ? `${a / 1000} Gbps` : `${a} Mbps`, traffic_tb: null, traffic_unlimited: !0 },
  additional: { ipv4_count: 1, ipv6_enabled: !0 }
}), ts = (e) => Object.fromEntries(Object.entries(e).map(([t, s]) => [t, { price: s, hold_days: 1, total_first_payment: s }])), Ne = (e) => ({ prices: e, setup_fee: "0.00", setup_fee_cents: 0, price_tiers: ts(e) }), ss = () => [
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
    pricing: Ne({ "30": "79.00", "90": "225.15", "365": "853.20" }),
    specs: Oe("AMD EPYC 7313P", 16, 64, [[2, 960]], 1000)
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
    pricing: Ne({ "30": "129.00", "90": "367.65", "365": "1393.20" }),
    specs: Oe("AMD EPYC 7443P", 24, 128, [[2, 1920]], 1000)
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
    pricing: Ne({ "30": "89.00", "90": "253.65", "365": "961.20" }),
    specs: Oe("Intel Xeon E-2388G", 8, 64, [[2, 960]], 1000)
  }
], gt = (e, t, s) => ({
  id: t,
  current: s.current === !0,
  active: !0,
  method: s.method,
  client: s.client,
  client_name: s.name,
  user_agent: s.agent,
  created_at: m(e - s.madeDays * 86400000),
  created_ip: s.ip,
  created_country: s.country,
  last_refreshed_at: m(e - s.seenMin * 60000),
  last_ip: s.ip,
  last_country: s.country,
  expires_at: m(e + 2592000000),
  ended_at: null,
  end_reason: null,
  ended_by_session_id: null,
  ended_by_current: !1,
  auth_tokens_created: { count: 0, tokens: [] }
}), rs = (e) => [
  { id: "8c0000000000000000000001", event: "login", outcome: "success", ip_address: "203.0.113.24", country: "SG", client: "Hoody CLI", created_at: m(e - 720000) },
  { id: "8c0000000000000000000002", event: "login", outcome: "success", ip_address: "203.0.113.24", country: "SG", client: "Firefox on Linux", created_at: m(e - 172800000) },
  { id: "8c0000000000000000000003", event: "two_factor_enabled", outcome: "success", ip_address: "203.0.113.24", country: "SG", client: "Firefox on Linux", created_at: m(e - 3456000000) },
  { id: "8c0000000000000000000004", event: "password_changed", outcome: "success", ip_address: "198.51.100.7", country: "DE", client: "Safari on macOS", created_at: m(e - 8294400000) }
], J = (e, t) => ({ status: "ok", percent_used: e, resets_at: m(t + 86400000 - t % 86400000) }), ye = (e, t, s, r, a) => ({
  id: `8e00000000000000000000${t.toString(16).padStart(2, "0")}`,
  event_type: s,
  resource_type: "computer",
  resource_id: "c0a7150000000000000000a1",
  user_id: "64f0ada00000000000000001",
  payload: a,
  realm_ids: ["f1f1f1f1f1f1f1f1f1f1f1f1"],
  created_at: m(e - r * 60000),
  event: s,
  eventId: `8e00000000000000000000${t.toString(16).padStart(2, "0")}`,
  timestamp: m(e - r * 60000),
  data: a,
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
}), as = (e) => [
  ye(e, 1, "computer.snapshot.created", 95, { id: "c0a7150000000000000000a1", name: "atlas", snapshot: "before-upgrade" }),
  ye(e, 2, "computer.running", 420, { id: "c0a7150000000000000000a1", name: "atlas", status: "running" }),
  ye(e, 3, "computer.stopped", 422, { id: "c0a7150000000000000000a1", name: "atlas", status: "stopped" }),
  ye(e, 4, "computer.ssh_key.added", 4320, { id: "c0a7150000000000000000a1", name: "atlas" })
], y = (e, t, s) => ({ path: e, match: new RegExp("^" + e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), data: t, ...s ? { extra: s } : {} }), H = (e, t, s) => ({ path: e, match: new RegExp("^" + e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(":id", "[0-9a-f]{24}") + "$"), data: s, sample: t }), Dt = (e) => new URLSearchParams(e.replace(/#.*$/s, "").split("?")[1] ?? ""), Mt = [
  { n: 1, subject: "My computer is slow since this morning", category: "computers", status: "waiting_user", unread: !0, thread: [
    ["you", 300, `Since about 08:00 UTC atlas takes a long time to open files, and the terminal lags.
Nothing changed on my side.`],
    ["support", 50, `Thanks for the details. A disk on its host was busy with a check, which finished an hour ago.
Could you try again and tell us whether it is back to normal?`]
  ] },
  { n: 2, subject: "How do I put my own domain on a program?", category: "networking", status: "open", unread: !1, thread: [
    ["you", 1560, "I would like shop.example.com to open the web program on atlas. Where do I set that up?"]
  ] },
  { n: 3, subject: "Can one Bot answer in two Telegram groups?", category: "bots", status: "closed", unread: !1, closedMin: 7170, thread: [
    ["you", 8640, "Can one Bot answer in two Telegram groups, or do I need a second Bot?"],
    ["support", 8545, "One Bot can answer in both. Add it to the second group, then let the group in from the Bot's Chat apps tab."],
    ["you", 7180, "That worked, thank you!"]
  ] }
], Me = (e) => `6d1c${e.toString(16).padStart(20, "0")}`, ns = (e, t) => `6d1d${(e * 256 + t).toString(16).padStart(20, "0")}`, Ct = (e, t) => {
  let s = e.thread[0], r = e.thread[e.thread.length - 1];
  return {
    id: Me(e.n),
    subject: e.subject,
    category: e.category,
    status: e.status,
    terminal: !1,
    unread: e.unread,
    created_at: m(t - s[1] * 60000),
    last_message_at: m(t - r[1] * 60000),
    closed_at: e.closedMin === void 0 ? null : m(t - e.closedMin * 60000),
    reopenable: e.status === "closed"
  };
};
function os(e, t) {
  let s = Dt(t), r = s.get("status"), a = Number(s.get("limit") ?? 20);
  return { tickets: Mt.filter((n) => !r || n.status === r).map((n) => Ct(n, e)).slice(0, Number.isInteger(a) && a > 0 ? a : 20), next_cursor: null };
}
function is(e, t) {
  let s = t.replace(/[?#].*$/s, "").split("/")[3], r = Mt.find((n) => Me(n.n) === s);
  if (!r)
    return;
  let a = Number(Dt(t).get("before_seq") ?? 1 / 0), o = r.thread.map(([n, i, d], u) => ({ id: ns(r.n, u + 1), seq: u + 1, from: n, body: d, created_at: m(e - i * 60000) })).filter((n) => n.seq < a).reverse();
  return { ticket: Ct(r, e), messages: o, has_older: !1 };
}
var ne = "6a0000000000000000000002", De = "6a0000000000000000000003", Lt = ["6a0000000000000000000001", ne, De], ie = (e, t) => e.replace(/[?#].*$/s, "").split("/")[t] ?? "", bt = "64f0ada00000000000000002";
function ds(e, t) {
  let s = ie(t, 2);
  if (!Lt.includes(s))
    return;
  let r = s === ne ? [{ id: "9a0000000000000000000002", project_id: s, user_id: bt, permission_level: "edit", created_at: m(e - 777600000), updated_at: m(e - 777600000), user: { id: bt, username: "grace", alias: "Grace" } }] : [];
  return { permissions: r, pagination: { total: r.length, page: 1, limit: 100, totalPages: r.length ? 1 : 0 } };
}
var vt = "hub-ip-203-0-113-0-24";
function ls(e, t) {
  let s = ie(t, 2);
  if (!Lt.includes(s))
    return;
  return s === "6a0000000000000000000001" ? { project: s, groups: {}, permissions: {}, default: "allow", enable_proxy: !0, schema_version: 2, file_version: 0, etag: "file:v0" } : { project: s, groups: { [vt]: { type: "ip", range: "203.0.113.0/24" } }, permissions: { [vt]: { "*": !0, logs: !0 } }, default: "deny", enable_proxy: !0, schema_version: 2, file_version: 2, etag: "file:v2" };
}
function us(e, t) {
  let s = ie(t, 2), r = s === "5e0000000000000000000012" ? "n12" : s === "5e0000000000000000000007" ? "fra-7" : s === "5e0000000000000000000003" ? "ash-3" : null;
  return r ? { commands: [], server_info: { id: s, name: r, is_ready: !0, rental_status: "rented" } } : void 0;
}
var D = (e) => Math.round(e * 1073741824), Q = (e, t) => Math.round(e / t * 1000) / 10;
function cs(e, t) {
  let s = ie(t, 2), r = { ts: m(e - 4000), cache_age_ms: 4000, stale: !1 };
  if (s === "5e0000000000000000000012")
    return {
      scope: "server",
      ...r,
      uptime_s: 2257200,
      cores: 16,
      load: { 1: 0.82, 5: 0.74, 15: 0.69 },
      cpu: { busy_pct: 9.5 },
      mem: { used_bytes: D(21.3), total_bytes: D(64), pct: Q(21.3, 64) },
      swap: { used_bytes: 0, total_bytes: D(4) },
      storage: { used_bytes: D(312), total_bytes: D(1000), pct: Q(312, 1000) }
    };
  let a = (o, n, i, d, u, l, c) => ({
    scope: "subserver",
    ...r,
    health: "ok",
    cpu: { usage_cores: n, usage_pct: Q(n, o), limit_cores: o },
    mem: { used_bytes: D(d), limit_bytes: D(i), pct: Q(d, i) },
    disk: { used_bytes: D(l), limit_bytes: D(u), pct: Q(l, u) },
    pids: { current: c, max: 8192 },
    io: { read_bytes: D(l / 8), write_bytes: D(l / 20) }
  });
  if (s === "5e0000000000000000000007")
    return a(4, 0.6, 8, 2.4, 80, 22, 412);
  if (s === "5e0000000000000000000003")
    return a(4, 0.3, 8, 2.1, 160, 18, 96);
  return;
}
var ms = [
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
], fs = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", Pt = (e) => ms.map(([t, s, r, a, o], n) => ({
  id: `8f00000000000000000000${(n + 1).toString(16).padStart(2, "0")}`,
  user_id: "64f0ada00000000000000001",
  realm_id: null,
  method: s,
  path: r,
  status_code: a,
  ip_address: "203.0.113.24",
  user_agent: o === "cli" ? "hoody-cli" : fs,
  created_at: m(e - t * 60000)
})), jt = [
  [95, "Snapshot of atlas is ready", "The snapshot before-upgrade of atlas is ready. You can restore it from the computer's Snapshots tab.", "SUCCESS", "STATUS_UPDATE"],
  [300, "Computer ember did not start", "ember on fra-7 did not start. Open its logs to see why, then start it again from Computers.", "ERROR", "STATUS_UPDATE"],
  [420, "Computer atlas is running", "atlas started again on n12.", "SUCCESS", "STATUS_UPDATE"],
  [422, "Computer atlas stopped", "atlas was stopped from the Hub.", "INFO", "STATUS_UPDATE"],
  [1200, "Maintenance on fra-7 finished", "fra-7 restarted for maintenance. Its computers were back within ten minutes.", "INFO", "MAINTENANCE"],
  [2880, "Computer harbor is running", "harbor finished being created and is running on ash-3.", "SUCCESS", "STATUS_UPDATE"],
  [4320, "SSH key added to atlas", "A new SSH key can now sign in to atlas.", "INFO", "STATUS_UPDATE"],
  [8640, "Computer fjord paused", "fjord was paused. Resume it from Computers when you need it again.", "INFO", "STATUS_UPDATE"]
], Ut = (e) => `4e0d${(e + 1).toString(16).padStart(20, "0")}`, Bt = (e) => jt.map(([t, s, r, a, o], n) => ({
  id: Ut(n),
  title: s,
  message: r,
  severity: a,
  type: o,
  is_public: !1,
  is_global: !1,
  expires_at: null,
  created_at: m(e - t * 60000),
  updated_at: m(e - Math.max(0, t - 10) * 60000),
  is_read: !0,
  read_at: m(e - Math.max(0, t - 10) * 60000)
})), ps = (e) => ({ unread_count: 0, is_capped: !1, unread_cap: 99, latest_id: Ut(0), latest_created_at: m(e - jt[0][0] * 60000), poll_interval_seconds: 300 }), _s = ["k7m2q9xa", "maya-builds"], hs = ["hoody", "admin", "support", "referral", "staff"], ys = ["team", "help"], gs = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b" }, kt = (e) => {
  let t = (r) => r.replace(/[0-9]+$/, ""), s = (r) => r.replace(/[0-9]/g, (a) => gs[a] ?? a);
  return [e, t(e), s(e), t(s(e)), s(t(e)), t(s(t(e)))].filter((r) => r !== "");
}, bs = (e) => {
  let t = kt(e.replace(/-/g, ""));
  return t.some((s) => hs.some((r) => s.includes(r))) || [...t, ...e.split("-").flatMap(kt)].some((s) => ys.includes(s));
};
function vs(e, t) {
  let s = (new URLSearchParams(t.replace(/#.*$/s, "").split("?")[1] ?? "").get("code") ?? "").trim().toLowerCase();
  if (s.length < 4 || s.length > 20 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s))
    return { code: null, valid: !1, available: !1, reason: "REFERRAL_CODE_INVALID" };
  if (bs(s))
    return { code: s, valid: !1, available: !1, reason: "REFERRAL_CODE_RESERVED" };
  let r = _s.includes(s);
  return { code: s, valid: !0, available: !r, reason: r ? "REFERRAL_CODE_TAKEN" : null };
}
var Ft = {
  "github-token": "demo-sample-value-not-a-real-key",
  "deploy.notes": "Deploy from main after review, never Friday.",
  "db-password": '{"_enc":1,"alg":"AES-GCM-256","kdf":"PBKDF2","hash":"SHA-512","iter":600000,"salt":"MaETHXNJifSFMrhX/xguFRP7+jIIPRmBudS+B20my0I=","iv":"VN7p5GGkMMSovKOU","ct":"ypq2fSKUlfJr9FngxnsU1Pa6kOf0CT3+rRlP7O1YgoeOW/iGt6Q=","impl":"webcrypto","rng":"webcrypto"}'
}, ks = Object.freeze([
  y("/wallet/balances", () => ({ general_balance: "42.50", referral_credit: "12.40", referral_credit_owed: "0.00", ai_limit: "10.00", ai_usage: "3.18", ai_remaining: "6.82", ai_reserved: "0.00", ai_usage_status: "live" })),
  y("/wallet/payment-availability", () => ({ card: { enabled: !0, min_usd: 5, max_usd: 2000 }, crypto: { enabled: !0, min_usd: 10, max_usd: 5000 }, ai_credit_fee_bps: 0 })),
  y("/wallet/github-bonus", () => ({ enabled: !1, repo: "", amount_usd: "0.00", github_linked: !1, github_username: null, claimed: !1, identity_claimed_elsewhere: !1, claim: null, hold: null })),
  y("/subserver-plans", ht),
  y("/meta/subserver-plans", ht),
  y("/subserver-subscriptions", es, { total: 2, limit: 50, offset: 0 }),
  y("/servers/available", ss),
  y("/offers", () => []),
  y("/rentals", () => []),
  y("/reservations", () => [], { total: 0, limit: 200, offset: 0 }),
  y("/pools", () => []),
  y("/users/me/free-tier-status", () => ({ free_eligible: !0, free_ineligibility_reason: null, free_server_waiting: !1, claim_check: null, gate_enabled: !1, unlocked: !0, has_free_server: !0, can_claim: !1, claim_blocked_reason: "already_claimed", signup_code_failed: !1, hold: null })),
  y("/users/me/free-ai-usage", (e) => ({ servers: [{ server: { id: "5e0000000000000000000003", name: "ash-3" }, status: "ok", as_of: m(e - 120000), lanes: { chat: J(34, e), decisions: J(12, e), search: J(8, e), speech: J(0, e), transcription: J(0, e) } }], truncated: !1 })),
  y("/users/auth/me", (e) => ({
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
  y("/users/auth/2fa/status", (e) => ({ enabled: !0, verified: !0, enabled_at: m(e - 3456000000), backup_codes_remaining: 8, require_for_tokens: !1 })),
  y("/users/auth/sessions", (e) => ({ sessions: [
    gt(e, "8a0000000000000000000001", { current: !0, method: "device", client: "cli", name: "Hoody CLI", agent: "hoody-cli", country: "SG", ip: "203.0.113.24", madeDays: 0, seenMin: 1 }),
    gt(e, "8a0000000000000000000002", { method: "two_factor", client: "web", name: "Firefox on Linux", agent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", country: "SG", ip: "203.0.113.24", madeDays: 2, seenMin: 190 })
  ], next_cursor: null })),
  y("/users/me/security-history", rs, { metadata: { total: 4, page: 1, limit: 100, pages: 1 } }),
  y("/ip", (e) => ({ ip: "203.0.113.24", user_agent: "hoody-cli", headers: {}, referer: "", timestamp: m(e), is_logged: !1, protocol: "https", ip_info: null })),
  y("/bot-urls", () => ({ bot_urls: [], next_cursor: null })),
  y("/bot-urls/suggest-label", () => ({ label: "amber-falcon-river-k7m2q", url: "https://amber-falcon-river-k7m2q.bots.demo.invalid" })),
  y("/events", as, void 0),
  y("/support/tickets", os),
  H("/support/tickets/:id", `/support/tickets/${Me(1)}`, is),
  y("/abuse-notices", () => [], { pagination: { page: 1, limit: 100, total: 0, has_more: !1 } }),
  H("/projects/:id/permissions", "/projects/6a0000000000000000000001/permissions", ds),
  H("/projects/:id/proxy/permissions", "/projects/6a0000000000000000000001/proxy/permissions", ls),
  H("/servers/:id/available-commands", "/servers/5e0000000000000000000012/available-commands", us),
  H("/rentals/:id/runtime", "/rentals/5e0000000000000000000012/runtime", cs),
  H("/computers/:id/proxy/permissions", "/computers/c0a7150000000000000000a1/proxy/permissions", As),
  y("/users/auth/activity", Pt),
  y("/notifications", Bt),
  y("/notifications/summary", ps),
  y("/referrals/me/codes/check", vs)
]), ws = [
  { spec: "hoody-ai/hoody-free", display_name: "Hoody Free" },
  { spec: "hoody-ai/hoody-fast", display_name: "Hoody Fast" }
], xs = ["computer_binding", "gate_envelope", "session_state", "turn_idempotency"];
function Ss(e) {
  switch (e) {
    case "/version":
      return {
        version: "1.0.0",
        api_version: "1",
        supported: ["1"],
        available: ["1"],
        pinned_realm: null,
        session_protocol_version: 3,
        capabilities: xs.map((t) => ({ name: t, supported: !0, available: !0 }))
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
      return { models: ws };
    case "/agents":
      return { items: [{ name: "bot", model: "" }, { name: "general", model: "hoody-ai/hoody-free", is_configured_default: !0 }, { name: "researcher", model: "hoody-ai/hoody-fast" }] };
    default:
      return;
  }
}
function Zt(e, t, s) {
  if (e !== "GET")
    return null;
  let r = t.replace(/[?#].*$/s, ""), a = new URLSearchParams(t.replace(/#.*$/s, "").split("?")[1] ?? ""), o = (d, u) => {
    let l = a.get(d);
    return l !== null && l !== u;
  };
  if (r === "/proxy/aliases" && o("computer_id", "c0a7150000000000000000a1"))
    return { statusCode: 200, message: "OK", data: { aliases: [] } };
  if (r === "/vault/keys" && o("realm_id", "f1f1f1f1f1f1f1f1f1f1f1f1"))
    return { statusCode: 200, message: "OK", data: [] };
  if (r === "/vault/keys" && !a.has("realm_id"))
    return { statusCode: 200, message: "OK", data: [{ key: "hoody.realm-aliases", realm_id: "", metadata: null, size_bytes: 113, created_at: m(s - 3456000000), updated_at: m(s - 720000) }] };
  if (r === "/vault/stats" && !a.has("realm_id"))
    return { statusCode: 200, message: "OK", data: { total_keys: 1, total_size_bytes: 113, total_size_mb: 0.00010776519775390625, limit_mb: 50, used_percentage: 0, remaining_mb: 50 } };
  if (r === "/vault/stats" && o("realm_id", "f1f1f1f1f1f1f1f1f1f1f1f1"))
    return { statusCode: 200, message: "OK", data: { total_keys: 0, total_size_bytes: 0, total_size_mb: 0, limit_mb: 50, used_percentage: 0, remaining_mb: 50 } };
  let n = ks.find((d) => d.match.test(r));
  if (!n)
    return null;
  if (n.path === "/events") {
    let d = Date.parse(a.get("start_date") ?? ""), u = Date.parse(a.get("end_date") ?? ""), c = (o("computer_id", "c0a7150000000000000000a1") ? [] : n.data(s, t)).filter((p) => {
      let _ = Date.parse(p.created_at);
      return !(_ < d) && !(_ > u);
    });
    return { statusCode: 200, message: "OK", data: { events: c, pagination: { total: c.length, limit: 200, offset: 0, has_more: !1, next_cursor: null, latest_cursor: null } } };
  }
  if (n.path === "/users/auth/activity") {
    let d = Date.parse(a.get("start_date") ?? ""), u = Date.parse(a.get("end_date") ?? ""), l = Number(a.get("min_status")) || 0, c = (a.get("method") ?? "").toUpperCase(), p = Number(a.get("limit")) || 50, _ = Pt(s).filter((T) => {
      let k = Date.parse(T.created_at);
      return !(k < d) && !(k > u) && T.status_code >= l && (!c || T.method === c);
    });
    return { statusCode: 200, message: "OK", ...{ metadata: { total: _.length, page: 1, limit: p, pages: 1 } }, data: (Number(a.get("page")) || 1) > 1 ? [] : _.slice(0, p) };
  }
  if (n.path === "/notifications") {
    let d = Number(a.get("limit")) || 20, u = Number(a.get("page")) || 1, l = Bt(s).filter((p) => a.get("unread_only") === "true" ? !p.is_read : a.get("read_only") === "true" ? p.is_read : !0);
    return { statusCode: 200, message: "OK", ...{ pagination: { total: l.length, page: u, limit: d, totalPages: Math.ceil(l.length / d), next_cursor: null } }, data: l.slice((u - 1) * d, u * d) };
  }
  let i = n.data(s, t);
  if (i === void 0)
    return null;
  return { statusCode: 200, message: "OK", ...n.extra ?? {}, data: i };
}
var Ts = /^([0-9a-f]{24})-([0-9a-f]{24})-([a-z]+)-(\d+)\.[a-z0-9-]+\.demo\.invalid$/, wt = "f2f2f2f2f2f2f2f2f2f2f2f2", de = "c0a7150000000000000000b2", K = "c0a715000000000000000107", Gt = "c0a715000000000000000118", Ht = "c0a7150000000000000000c3", $t = "c0a7150000000000000000d4", Yt = "c0a7150000000000000000e5", Kt = "c0a7150000000000000000f6", fa = {
  ["c0a7150000000000000000a1"]: "atlas",
  [de]: "borealis",
  [Ht]: "cedar",
  [$t]: "dune",
  [Yt]: "ember",
  [Kt]: "fjord",
  [K]: "granite",
  [Gt]: "harbor"
}, Wt = {
  ["c0a7150000000000000000a1"]: { project: "6a0000000000000000000001", version: 3, deny: !0, ranges: ["198.51.100.0/24", "203.0.113.0/24"] },
  [de]: { project: ne, version: 2, ranges: ["192.0.2.0/24"] },
  [Ht]: { project: "6a0000000000000000000001", version: 0 },
  [$t]: { project: De, version: 1, deny: !0, mine: "203.0.113.24" },
  [Yt]: { project: ne, version: 1, proxyOff: !0 },
  [Kt]: { project: "6a0000000000000000000001", version: 0 },
  [K]: { project: ne, version: 2, deny: !0, ranges: ["203.0.113.0/24"] },
  [Gt]: { project: De, version: 1, deny: !0, ranges: ["198.51.100.0/24"] }
}, qt = (e) => {
  let t = Wt[e];
  return t === void 0 ? void 0 : t.version > 0 ? "applied" : "missing";
};
function As(e, t) {
  let s = ie(t, 2), r = Wt[s];
  if (!r)
    return;
  let a = {}, o = {}, n = (i, d) => {
    a[i] = { type: "ip", range: d }, o[i] = { "*": !0, logs: !0 };
  };
  if (r.mine)
    n("hub-my-ip", `${r.mine}/32`);
  for (let i of r.ranges ?? [])
    n(`hub-ip-${i.replace(/[./]/g, "-")}`, i);
  return {
    project: r.project,
    computer: s,
    groups: a,
    permissions: o,
    default: r.deny ? "deny" : "inherit",
    ...r.proxyOff ? { enable_proxy: !1 } : {},
    hooks: {},
    schema_version: 2,
    file_version: r.version,
    etag: `file:v${r.version}`
  };
}
var zt = [
  { computer: "c0a7150000000000000000a1", id: "support-desk", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d01", realm: "f1f1f1f1f1f1f1f1f1f1f1f1", role: "Answers support mail", session: "s-support-desk", running: !0, atLimit: !1, lastMin: 4, madeDays: 34, instructions: "Answer support mail politely and briefly. Tag anything about refunds for me." },
  { computer: "c0a7150000000000000000a1", id: "release-notes", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d02", realm: "f1f1f1f1f1f1f1f1f1f1f1f1", role: "Drafts release notes", session: "s-release-notes", running: !1, atLimit: !1, lastMin: 1560, madeDays: 21, instructions: "Each week, draft release notes from the merged changes and save them in notes/." },
  { computer: de, id: "inbox-triage", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d03", realm: wt, role: "Sorts the shared inbox", session: "s-inbox-triage", running: !0, atLimit: !1, lastMin: 12, madeDays: 12, instructions: "Sort the shared inbox into sales, support and other, and flag anything urgent." },
  { computer: K, id: "order-watch", uid: "0193a1f0-7c11-4a52-9c1e-5b1a2f3c4d04", realm: wt, role: "Watches new orders", session: "s-order-watch", running: !1, atLimit: !0, lastMin: 4320, madeDays: 9, instructions: "Watch new orders and tell me when one is paid but not shipped within a day." }
], Xt = (e, t) => ({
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
}), Es = (e, t) => ({
  ...Xt(e, t),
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
}), Rs = {
  "support-desk": [
    ["user", 180, "Answer the new support mail and tag anything about refunds for me."],
    ["bot", 176, 'Done: 6 messages answered. 2 are tagged "refund" for you to look at.'],
    ["user", 30, "Thanks. Keep the replies short, three sentences at most."],
    ["bot", 4, "Understood. Every reply stays at three sentences or fewer."]
  ],
  "release-notes": [
    ["user", 1566, "Draft the release notes for this week."],
    ["bot", 1560, "The draft is in notes/release-1.4.md: 3 new features and 2 fixes, each with one line."]
  ],
  "inbox-triage": [
    ["user", 120, "Sort what came in this morning."],
    ["bot", 117, "14 messages sorted: 5 sales, 7 support, 2 other. One support message is marked urgent."],
    ["bot", 12, "3 new messages sorted into support."]
  ],
  "order-watch": [
    ["bot", 4360, "Order 1042 is paid and was shipped the same day."],
    ["bot", 4320, "Order 1043 is paid but not shipped after a day. I have reached my limit of actions and wait for you."]
  ]
}, Os = (e, t) => ({
  items: (Rs[e.id] ?? []).map(([s, r, a], o) => ({ seq: o + 1, role: s, text: a, at: m(t - r * 60000) })),
  has_more: !1
}), Ns = {
  settings: {},
  effective: { lang: { value: "en", source: "default" }, max_channels: { value: 4, source: "default" }, rate_bot_per_day: { value: 200, source: "default" }, channels_paused: { value: !1, source: "default" } }
};
function Is(e, t, s, r) {
  let a = /^\/bots\/([a-z0-9-]+)(\/[a-z-]+)?$/.exec(t), o = a ? zt.find((n) => n.computer === e && n.id === a[1] && (s === null || s === "all" || s === n.realm)) : void 0;
  if (!a || !o)
    return;
  switch (a[2]) {
    case void 0:
      return Es(o, r);
    case "/log":
      return Os(o, r);
    case "/archive":
      return { items: [], has_more: !1 };
    case "/delegates":
      return { items: [], meta: { total: 0 } };
    case "/channels":
      return { items: [] };
    case "/channel-settings":
      return Ns;
    default:
      return;
  }
}
var xt = {
  ["c0a7150000000000000000a1"]: [["Weekly plan", "Work", 12], ["Deploy checklist", "Work", 95], ["Reading list", "Personal", 420], ["Meeting notes: storefront review", "Work", 1560], ["Trip ideas", "Personal", 5760, !1], ["Backup schedule", "Projects", 12960]],
  [de]: [["Staging release notes", "Work", 40], ["Customer feedback", "Work", 300], ["Launch timeline", "Projects", 4320]],
  [K]: [["Order export format", "Work", 180], ["Weekly report outline", "Work", 2880]]
}, St = (e) => `0a1b2c3d4e5f6a7b8c9d${e.toString(16).padStart(4, "0")}`, Ds = (e) => `0b${e.slice(2)}`;
function Ms(e, t, s) {
  let r = Ds(e);
  if (t === "/capabilities")
    return { service: "hoody-notes", version: "1", features: ["recent"] };
  if (t === "/me")
    return { userId: "64f0ada00000000000000001", notebookId: r, role: "owner" };
  if (t !== `/notebooks/${r}/recent`)
    return;
  let a = Object.keys(xt).indexOf(e) + 1;
  return {
    notebookId: r,
    partial: !1,
    create: { parentId: St(a * 256), sectionName: "Work" },
    items: (xt[e] ?? []).map(([o, n, i, d], u) => ({ nodeId: St(a * 256 + u + 1), name: o, sectionName: n, changedAt: m(s - i * 60000), hasBody: d !== !1 }))
  };
}
var Cs = [
  { computer: "c0a7150000000000000000a1", id: "5c7e0a10-3b1d-4f6a-9d21-0c5b7a9e1f01", name: "Nightly backup", cron: "0 2 * * *", human: "Every day at 02:00", command: "restic backup ~/projects", enabled: !0, lastMin: 420, exit: 0, everyMin: 1440 },
  { computer: K, id: "5c7e0a10-3b1d-4f6a-9d21-0c5b7a9e1f02", name: "Weekly sales report", cron: "0 8 * * 1", human: "Every Monday at 08:00", command: "python3 reports/weekly.py", enabled: !0, lastMin: 4320, exit: 1, everyMin: 10080 },
  { computer: de, id: "5c7e0a10-3b1d-4f6a-9d21-0c5b7a9e1f03", name: "Renew certificates", cron: "30 4 1 * *", human: "On day 1 of every month at 04:30", command: "certbot renew", enabled: !1, lastMin: 31680, exit: 0, everyMin: 43200 }
], Ls = ["entries_all", "next_runs", "history_persisted"], Tt = (e) => e.lastMin + 43200;
function Ps(e, t, s, r) {
  if (t === "/health")
    return { status: "ok" };
  if (t === "/info")
    return { service: "hoody-cron", features: Ls, utc_offset_seconds: 0 };
  let a = Cs.filter((i) => i.computer === e), o = (i, d = 0) => {
    let u = r - (i.lastMin + d * i.everyMin) * 60000;
    return { run_id: d === 0 ? `r-${i.id.slice(-4)}` : `r-${i.id.slice(-4)}-${d}`, entry_id: i.id, user: "user", status: "finished", started_at: m(u), finished_at: m(u + 42000), exit_code: d === 0 ? i.exit : 0 };
  };
  if (t === "/runs")
    return { runs: a.filter((d) => s.get("entry_id") === null || s.get("entry_id") === d.id).flatMap((d) => Array.from({ length: 20 }, (u, l) => l).filter((u) => d.lastMin + u * d.everyMin < Tt(d)).map((u) => o(d, u))).sort((d, u) => Date.parse(u.started_at) - Date.parse(d.started_at)).slice(0, Math.min(Math.max(Math.floor(Number(s.get("limit") ?? 100)) || 100, 1), 500)) };
  let n = /^\/users\/user\/entries\/([0-9a-f-]{36})$/.exec(t);
  if (n) {
    let i = a.find((u) => u.id === n[1]);
    if (!i)
      return;
    let d = m(r - Tt(i) * 60000);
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
      created_at: d,
      updated_at: d,
      revision_seen_at: d,
      run_reports: !0,
      tz_override: !1,
      next_runs: i.enabled ? [m(r - i.lastMin * 60000 + i.everyMin * 60000)] : null,
      last_run: o(i)
    };
  }
  if (t !== "/entries")
    return;
  return {
    total: a.length,
    job_lines: 0,
    unreadable_users: [],
    entries: a.map((i) => ({
      type: "managed",
      user: "user",
      id: i.id,
      name: i.name,
      command: i.command,
      schedule: i.cron,
      schedule_human: i.human,
      enabled: i.enabled,
      next_runs: i.enabled ? [m(r - i.lastMin * 60000 + i.everyMin * 60000)] : [],
      last_run: o(i)
    }))
  };
}
var Vt = [
  { computer: "c0a7150000000000000000a1", file: "deploy-site.ts", label: "Deploy site", about: "Builds the site and puts it online." },
  { computer: "c0a7150000000000000000a1", file: "rotate-logs.ts", label: "Rotate logs", about: "Archives old logs." },
  { computer: K, file: "stock-check.ts", label: "Stock check", about: "Counts what is left in the shop." }
], Ce = {
  "deploy-site.ts": [[48, "POST", 200, 11840], [135, "POST", 200, 12310], [330, "POST", 200, 10920], [545, "POST", 200, 13400], [1120, "POST", 200, 11250], [1330, "POST", 200, 12060]],
  "rotate-logs.ts": [[390, "POST", 200, 340]],
  "stock-check.ts": Array.from({ length: 24 }, (e, t) => t === 9 || t === 10 ? [10 + t * 57, "GET", 500, 180 + t, "Error: shop answered 503"] : [10 + t * 57, "GET", 200, 380 + t * 37 % 90])
}, ee = 3600000, Jt = (e) => e >= 500 ? "failed" : e === 401 || e === 403 ? "turned_away" : "ok", Le = (e) => `/${e.file.replace(/\.ts$/, "")}`, Qt = (e, t) => (Ce[e.file] ?? []).map(([s, r, a, o, n], i, d) => ({
  executionId: `exec-${e.file.replace(/\.ts$/, "")}-${d.length - i}`,
  receivedAt: m(t - s * 60000),
  method: r,
  path: Le(e),
  status: a,
  durationMs: o,
  outcome: Jt(a),
  ...n ? { error: n } : {}
})), At = (e, t) => e.length === 0 ? null : e[Math.ceil(t / 100 * e.length) - 1], Et = (e) => {
  let t = e.map((s) => s[3]).sort((s, r) => s - r);
  return { calls: e.length, failed: e.filter((s) => Jt(s[2]) === "failed").length, p50Ms: At(t, 50), p95Ms: At(t, 95) };
};
function js(e, t, s) {
  let r = Math.floor(s / ee) * ee - 23 * ee, a = (Ce[e.file] ?? []).filter((n) => s - n[0] * 60000 >= r), o = Array.from({ length: 24 }, (n, i) => {
    let d = r + i * ee;
    return { start: m(d), ...Et(a.filter((u) => s - u[0] * 60000 >= d && s - u[0] * 60000 < d + ee)) };
  });
  return { scriptPath: t, hours: o, totals: Et(a), coverage: { complete: !0, sampled: a.length } };
}
function Us(e, t, s, r) {
  let a = Date.parse(s.get("since") ?? ""), o = Date.parse(s.get("until") ?? ""), n = Qt(e, r), i = n.filter((c) => (s.get("status") !== "failed" || c.outcome === "failed") && !(Date.parse(c.receivedAt) < a) && !(Date.parse(c.receivedAt) > o)), d = s.get("before");
  if (d) {
    let c = i.findIndex((p) => p.executionId === d);
    i = c < 0 ? [] : i.slice(c + 1);
  }
  let u = Math.min(Math.max(Math.floor(Number(s.get("limit") ?? 50)) || 50, 1), 500), l = i.slice(0, u);
  return { scriptPath: t, resolvedPath: `default/1/${e.file}`, executions: l, next: i.length > u ? l[l.length - 1].executionId : null, coverage: { since: n[n.length - 1]?.receivedAt ?? null, logging: "on" } };
}
var Bs = ["revisions", "history", "env", "executions", "tests", "publishable"], Fs = {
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
  "stock-check.ts": { rev: "b85d2f1c6e07a493", madeDays: 20, savedDays: 3, text: [
    "// @label Stock check",
    "// @description Counts what is left in the shop.",
    'const SHOP = "https://shop.example.com/api/products";',
    "",
    "export default async function () {",
    '  const res = await fetch(SHOP, { headers: { authorization: "Bearer " + process.env.SHOP_API_KEY } });',
    '  if (!res.ok) throw new Error("shop answered " + res.status);',
    "  const products: Array<{ name: string; left: number }> = await res.json();",
    "  const low = products.filter((p) => p.left < 5).map((p) => p.name);",
    "  return Response.json({ left: products.reduce((n, p) => n + p.left, 0), low });",
    "}",
    ""
  ].join(`
`) }
}, P = (e, t, s, r, a = null, o = null, n = {}) => ({ key: e, directive: `@${e}`, category: t, type: s, description: r, defaults: { when_omitted: null, runtime: a, sdk_import: o }, ...n }), Ie = [
  P("enabled", "execution", "boolean", "Enable or disable script execution.", !0),
  P("token", "auth", "string|string[]", "Shared secret token for endpoint authentication. Repeatable: a request carrying any listed token passes.", null, null, { repeatable: !0 }),
  P("mode", "execution", "enum", "Execution model for the script.", "serverless", "serverless", { enum_values: ["worker", "serverless"] }),
  P("timeout", "execution", "integer", "Script timeout. A bare number is milliseconds; a unit suffix is honoured (90s, 5m). 0 disables it.", 3600000, 30000, { range: { min: 0, max: 2147483647 } }),
  P("log-level", "logging", "enum", "Logging verbosity.", "standard", "standard", { enum_values: ["none", "minimal", "standard", "full", "debug"] }),
  P("description", "metadata", "string", "Human-readable description for the script."),
  P("label", "metadata", "string", "Short label used for classification/filtering."),
  P("schedule", "execution", "string", "Cron expression (minute hour day month weekday) that also runs the script on a schedule.")
], Zs = {
  schema_version: "1.0.0",
  total_fields: Ie.length,
  parse_window_lines: 30,
  unknown_keys_behavior: "ignored-by-serializer",
  defaults_context: {
    when_omitted: "Value represented when directive is absent from parsed magic comments.",
    runtime: "Effective runtime value applied by hoody-exec when directive is omitted.",
    sdk_import: "Default value written into generated proxy scripts during SDK import."
  },
  categories: Object.fromEntries(["execution", "logging", "cors", "ai", "metadata", "auth", "remote"].map((e) => [e, Ie.filter((t) => t.category === e).map((t) => t.key)])),
  fields: Ie
};
function Rt(e, t) {
  let s = { version: 1, revision: [...e.rev].reverse().join(""), savedAt: m(t - e.madeDays * 86400000), text: e.text.split(`
`).filter((r) => !r.startsWith("// @description ")).join(`
`) };
  if (e.madeDays === e.savedDays)
    return [{ ...s, revision: e.rev, text: e.text }];
  return [{ version: 2, revision: e.rev, savedAt: m(t - e.savedDays * 86400000), text: e.text }, { ...s, replacedBy: e.rev }];
}
function Gs(e, t, s, r) {
  let a = Vt.filter((l) => l.computer === e), o = (l) => `default/1/${l.file}`;
  if (t === "/health")
    return { status: "ok", now: m(r), features: Bs };
  if (t === "/scripts/list")
    return { scripts: a.map((l) => ({ path: o(l), type: "file", magicComments: { label: l.label, description: l.about } })) };
  if (t === "/monitor/scripts-summary")
    return { scripts: a.map((l) => {
      let c = Qt(l, r);
      return { scriptPath: o(l), calls: c.length, failed: c.filter((p) => p.outcome === "failed").length, lastOutcome: c[0]?.outcome ?? null };
    }) };
  if (t === "/scripts/history/deleted")
    return { entries: [] };
  if (t === "/schedules/list")
    return { schedules: [] };
  if (t === "/magic-comments/schema")
    return Zs;
  let n = s.get("path") ?? s.get("scriptPath"), i = n === null ? void 0 : a.find((l) => n === o(l) || n === l.file), d = i ? Fs[i.file] : void 0;
  if (!i || !d || n === null)
    return;
  let u = { label: i.label, description: i.about, tokens: [] };
  if (t === "/scripts/read")
    return {
      path: n,
      resolvedPath: o(i),
      content: d.text,
      magicComments: u,
      revision: d.rev,
      metadata: { size: d.text.length, created: m(r - d.madeDays * 86400000), modified: m(r - d.savedDays * 86400000), isDirectory: !1, extension: ".ts" }
    };
  if (t === "/magic-comments/read")
    return { path: n, resolvedPath: o(i), comments: u, warnings: [], revision: d.rev };
  if (t === "/monitor/script-usage")
    return js(i, n, r);
  if (t === "/logs/executions")
    return Us(i, n, s, r);
  if (t === "/scripts/history")
    return { versions: Rt(d, r).map((l) => ({ version: l.version, revision: l.revision, savedAt: l.savedAt, ...l.replacedBy ? { replacedBy: l.replacedBy } : {} })) };
  if (t === "/scripts/history/read") {
    let l = Rt(d, r).find((c) => String(c.version) === s.get("version"));
    return l ? { path: n, resolvedPath: o(i), content: l.text, magicComments: { label: i.label, ...l.text.includes("// @description ") ? { description: i.about } : {}, tokens: [] }, revision: l.revision } : void 0;
  }
  if (t === "/env/keys") {
    let l = [...new Set([...d.text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((c) => c[1]))];
    return {
      files: [
        { scope: "script", rel: `default/1/${i.file.replace(/\.ts$/, ".env")}`, exists: l.length > 0, revision: l.length > 0 ? d.rev.slice(0, 8) : null, keys: l.map((c) => ({ name: c })) },
        { scope: "folder", rel: "default/1/.env", exists: !1, revision: null, keys: [] },
        { scope: "computer", exists: !1, revision: null, keys: [] }
      ],
      effective: l.map((c) => ({ name: c, from: "script" }))
    };
  }
  if (t === "/tests/list")
    return i.file === "stock-check.ts" ? { revision: d.rev.slice(8), cases: [{ id: "c1", name: "answers with what is left", method: "GET", route: Le(i), expect: { status: 200, contains: '"left"' } }] } : { revision: null, cases: [] };
  return;
}
var Hs = {
  ["c0a7150000000000000000a1"]: [
    [52, 3000, "GET", "/", 200, 6, "203.0.113.24"],
    [51, 3000, "GET", "/style.css", 200, 2, "203.0.113.24"],
    [44, 8000, "GET", "/health", 200, 2, "198.51.100.7"],
    [27, 3000, "GET", "/wp-login.php", 404, 2, "203.0.113.200"],
    [12, 8000, "GET", "/orders", 200, 21, "198.51.100.7"],
    [9, 3000, "GET", "/", 200, 5, "203.0.113.81"],
    [3, 3000, "GET", "/index.html", 200, 3, "203.0.113.81"]
  ]
}, $s = { "deploy-site.ts": "198.51.100.23", "rotate-logs.ts": "198.51.100.23", "stock-check.ts": "203.0.113.140" }, Ys = ["filters2", "beforeId", "buckets", "retention"], e0 = { hours: 168, maxRows: 50000, maxBytes: 104857600 };
function Ks(e, t) {
  let s = [1, 2, 3, 4].map((r) => (Math.imul(t * 7919 + r * 104729 + Number.parseInt(e.slice(-4), 16), 2654435761) >>> 0).toString(16).padStart(8, "0")).join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-8${s.slice(17, 20)}-${s.slice(20, 32)}`;
}
function t0(e, t) {
  return [
    ...(Hs[e] ?? []).map(([r, a, o, n, i, d, u]) => ({ tsMs: t - r * 60000, serviceName: "http", serviceIndex: a, method: o, url: n, status: i, durationMs: d, clientIp: u })),
    ...Vt.filter((r) => r.computer === e).flatMap((r) => (Ce[r.file] ?? []).map(([a, o, n, i]) => ({ tsMs: t - a * 60000, serviceName: "exec", serviceIndex: 1, method: o, url: Le(r), status: n, durationMs: i + 4, clientIp: $s[r.file] ?? "198.51.100.23" })))
  ].sort((r, a) => r.tsMs - a.tsMs).map((r, a) => ({
    id: a + 1,
    tsIso: m(r.tsMs),
    kind: "request",
    level: r.status >= 500 ? "error" : r.status >= 400 ? "warn" : "info",
    source: "edge",
    computerId: e,
    traceId: Ks(e, a + 1),
    ...r
  }));
}
function s0(e, t) {
  let s = (d) => t.get(d) === null || t.get(d) === "" ? null : Number(t.get(d)), r = (d) => t.get(d) === null || t.get(d) === "" ? null : t.get(d), a = s("sinceMs"), o = s("untilMs"), n = s("minStatus"), i = s("status");
  if (a !== null && e.tsMs < a)
    return !1;
  if (o !== null && e.tsMs > o)
    return !1;
  if (r("source") !== null && e.source !== r("source"))
    return !1;
  if (r("kind") !== null && e.kind !== r("kind"))
    return !1;
  if (r("serviceName") !== null && e.serviceName !== r("serviceName"))
    return !1;
  if (r("excludeService") !== null && e.serviceName === r("excludeService"))
    return !1;
  if (r("level") !== null && !r("level").split(",").includes(e.level))
    return !1;
  if (n !== null && !(e.status >= n))
    return !1;
  if (r("path") !== null && !e.url.toLowerCase().includes(r("path").toLowerCase()))
    return !1;
  if (i !== null && e.status !== i)
    return !1;
  if (r("traceId") !== null && e.traceId !== r("traceId").toLowerCase())
    return !1;
  if (r("method") !== null && e.method !== r("method"))
    return !1;
  if (r("botUrl") !== null)
    return !1;
  return !0;
}
function Ws(e, t, s) {
  let r = t0(e, s), a = r.filter((l) => s0(l, t)), o = Math.min(Math.max(Math.floor(Number(t.get("limit") ?? 100)) || 100, 1), 1000), n = t.get("afterId"), i = t.get("beforeId"), d = n !== null ? a.filter((l) => l.id > Number(n)).slice(0, o) : i !== null ? a.filter((l) => l.id < Number(i)).reverse().slice(0, o) : a.slice().reverse().slice(0, o), u = r[0];
  return {
    entries: d,
    total: a.length,
    limit: o,
    offset: 0,
    bodiesOmitted: !0,
    newestId: r.length > 0 ? r[r.length - 1].id : null,
    retained: u ? { oldestId: u.id, oldestTsMs: u.tsMs } : null,
    retention: { ...e0 }
  };
}
function qs(e, t, s) {
  let r = t0(e, s).filter((p) => s0(p, t)), a = Math.max(1, Number(t.get("bucketMs") || 60000)), o = Number(t.get("sinceMs") || (r[0] ? r[0].tsMs : 0)), n = t.get("untilMs") ? Number(t.get("untilMs")) : r.length > 0 ? r[r.length - 1].tsMs : o, i = Math.max(0, Math.min(500, Math.floor((n - o) / a))) + 1, d = (p, _) => {
    p[_] = (p[_] ?? 0) + 1;
  }, u = {}, l = {}, c = Array.from({ length: i }, (p, _) => ({ startMs: o + _ * a, byLevel: {}, byStatusClass: {} }));
  for (let p of r) {
    let _ = `${Math.floor(p.status / 100)}xx`;
    d(u, p.level), d(l, _);
    let g = c[Math.max(0, Math.floor((p.tsMs - o) / a))];
    if (g)
      d(g.byLevel, p.level), d(g.byStatusClass, _);
  }
  return { features: Ys, total: r.length, byLevel: u, byStatusClass: l, buckets: c, retention: { ...e0 } };
}
var zs = "ELF\x02\x01\x01\x00", Xs = {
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
}, Vs = {
  "/": { dirs: ["home", "srv", "tmp"] },
  "/home": { dirs: ["ada"] },
  "/home/ada": { dirs: [], files: [["todo.txt", 118]] },
  "/srv": { dirs: [] },
  "/tmp": { dirs: [] }
}, Pe = {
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
  "todo.txt": `- Renew the shop certificate
- Check the weekly sales report
- Answer the storefront review notes
`,
  "release-1.4.md": `# Release 1.4

## New
- Search in the shop
- Gift cards
- Order export

## Fixed
- Prices on the cart page
- Slow checkout on phones
`,
  "README.md": `# Projects

site/ is the shop's web site. Run deploy.sh to put it online.
`,
  "config.yaml": `name: shop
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
<head><title>Shop</title><link rel="stylesheet" href="style.css"></head>
<body><h1>Welcome to the shop</h1></body>
</html>
`,
  "style.css": `body { font-family: sans-serif; margin: 2rem; }
h1 { color: #2a6; }
`,
  "package.json": `{
  "name": "shop",
  "version": "1.4.0",
  "scripts": { "start": "node server.js" }
}
`,
  "server.js": `const http = require("node:http");
const port = 3000;
http.createServer((req, res) => {
  res.end("Shop API is running");
}).listen(port);
`,
  syslog: `atlas systemd[1]: Started Daily backup.
atlas systemd[1]: Finished Daily backup.
atlas cron[412]: (user) CMD (restic backup ~/projects)
`
}, Js = (e) => Pe[e] === void 0 || e.endsWith(".sh");
function Qs(e, t, s) {
  let r = e === "c0a7150000000000000000a1" ? Xs : Vs, a = (d) => (r[d]?.dirs.length ?? 0) + (r[d]?.files?.length ?? 0), o = (d, u) => [
    ...u.dirs.map((l, c) => ({ name: l, dir: !0, size: a(d === "/" ? `/${l}` : `${d}/${l}`), at: s - (c + 2) * 86400000 })),
    ...(u.files ?? []).map(([l, c], p) => ({ name: l, dir: !1, size: c, at: s - (p + 1) * 3 * 3600000 }))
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
      paths: o("/", r["/"]).map((d) => ({ path_type: d.dir ? "Dir" : "File", name: d.name, mtime: d.at, size: d.size }))
    } };
  if (!t.pathname.startsWith("/api/v1/files/"))
    return;
  let n = "/" + t.pathname.slice(14).split("/").filter(Boolean).map(decodeURIComponent).join("/"), i = [...t.searchParams.keys()];
  if (i.length === 0) {
    let d = r[n];
    if (!d)
      return;
    let u = o(n, d).map((l) => ({ name: l.name, is_dir: l.dir, size: l.dir ? 0 : l.size, modified: Math.floor(l.at / 1000), type: l.dir ? "dir" : "file", mode: l.dir || Js(l.name) ? "755" : "644" }));
    return { body: { path: n, count: u.length, skipped: [], entries: u } };
  }
  if (i.length === 1 && i[0] === "q") {
    let d = (t.searchParams.get("q") ?? "").toLowerCase();
    if (!r[n] || n === "/" || !d)
      return;
    let u = [], l = (c) => {
      for (let p of o(c, r[c])) {
        let _ = `${c}/${p.name}`;
        if (p.name.toLowerCase().includes(d))
          u.push({ name: _, is_dir: p.dir, size: p.dir ? 0 : p.size, modified: Math.floor(p.at / 1000) });
        if (p.dir && r[_])
          l(_);
      }
    };
    return l(n), { body: { path: n, count: u.length, entries: u } };
  }
  if (i.length === 1 && i[0] === "lines") {
    let d = n.slice(n.lastIndexOf("/") + 1);
    if (!r[n.slice(0, n.lastIndexOf("/")) || "/"]?.files?.some(([l]) => l === d))
      return;
    return { body: Pe[d] ?? zs, type: "text/plain; charset=utf-8" };
  }
  return;
}
var r0 = { table_present: !1, chain: null, rules: [] }, er = { success: !0, configured: null, rev: null, effective: null, live: r0, firewall: "none", problems: [] }, tr = {
  success: !0,
  configured: { process: { max_memory: "512M", max_pids: 256, private_tmp: !0 } },
  rev: "5d2e8a41c7b0",
  effective: { bwrap_argv: [], scope_argv: ["<process-limit runner>", "<limits: max_memory 512M, max_pids 256>", "<program argv>"] },
  live: r0,
  firewall: "none",
  problems: []
}, sr = ["1"], rr = { status: "ok", sandbox: { bwrap: !0, nft: !0, systemd_run: !0, landlock_abi: 6, bwrap_version: "0.12.0", bwrap_tmpfs_size: !0, firewall: "ok" } }, ar = [
  { id: 1, name: "web", command: "node /srv/app/server.js", boot: !0, autorestart: !0 },
  { id: 2, name: "api", command: "node /srv/app/api.js", ports: [8000, 8003] },
  { id: 3, name: "worker", command: "python3 worker/main.py", boot: !0, autorestart: !0 },
  { id: 4, name: "nightly-sync", command: "sh bin/nightly-sync.sh", autorestart: !1 },
  { id: 5, name: "backup", command: "restic backup projects", autorestart: !1 },
  { id: 6, name: "docs-preview", command: "node docs/preview.js", autorestart: !1 },
  { id: 7, name: "report-builder", command: "node reports/build.js" },
  { id: 8, name: "legacy-cron", command: "sh bin/old-cron.sh", enabled: !1 },
  { id: 9, name: "image-resizer", command: "node jobs/resize-images.js" }
], Ot = [[100, "hoody-agent"], [101, "hoody-terminal"], [102, "hoody-cron"], [103, "hoody-run"], [104, "hoody-notes"], [105, "hoody-display"], [106, "hoody-files"], [107, "hoody-daemon"], [108, "hoody-tunnel"], [120, "hoody-exec"]].map(([e, t]) => ({ id: e, name: t, command: `/hoody/plugins/${t}/${t}`, boot: !0, autorestart: !0 })), oe = (e) => e === "c0a7150000000000000000a1" ? [...ar, ...Ot] : Ot, nr = (e) => ({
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
}), or = {
  web: { stdout: [[4440, "web listening on port 3000"], [52, "GET / 200 4ms"], [51, "GET /style.css 200 1ms"], [27, "GET /wp-login.php 404 1ms"], [9, "GET / 200 3ms"], [3, "GET /index.html 200 2ms"]] },
  api: { stdout: [[60, "api listening on port 8000"], [44, "GET /health 200 1ms"], [12, "GET /orders 200 18ms"]] },
  worker: { stderr: [[16, "Traceback (most recent call last):"], [16, '  File "worker/main.py", line 3, in <module>'], [16, "    import redis"], [15, "ModuleNotFoundError: No module named 'redis'"]] },
  "nightly-sync": { stdout: [[121, "nightly-sync: starting"]], stderr: [[120, "nightly-sync: folder /mnt/share/projects not found"], [120, "nightly-sync: nothing copied (exit 2)"]] },
  backup: { stdout: [[505, "open repository"], [501, "Files: 12 new, 41 changed, 2210 unmodified"], [500, "snapshot 5d07c3b2 saved"]] },
  "docs-preview": { stdout: [[1500, "docs preview on port 4000"], [1440, "docs preview stopped"]] }
};
function ir(e, t, s, r) {
  let a = oe(e).find((d) => String(d.id) === t);
  if (!a)
    return;
  let o = s.get("type") === "stderr" ? "stderr" : "stdout", n = Math.min(Math.max(Math.floor(Number(s.get("lines") ?? 100)) || 0, 0), 1e4), i = n === 0 ? [] : (or[a.name]?.[o] ?? []).map(([d, u]) => `${m(r - d * 60000)} ${u}`).slice(-n);
  return { success: !0, error: null, logs: i.length > 0 ? i.join(`
`) + `
` : "", type: o, lines: i.length, log_file: `/hoody/storage/hoody-daemon/logs/${a.name}/${o}.log` };
}
var a0 = 432000, te = (e, t, s, r = {}) => ({ final: !0, exit_code: s, ended_at: e - t * 60000, ...r });
function dr(e) {
  return {
    1: { status: "running", autorestart: "always", instances: [{ port: 3000, status: "running", pid: 7000, uptime_s: 266400 }] },
    2: { status: "running", autorestart: "unexpected", instances: [{ port: 8000, status: "running", pid: 12000, uptime_s: 3600 }, { port: 8001, status: "running", pid: 12001, uptime_s: 3600 }, { port: 8002, status: "stopped" }] },
    3: { status: "fatal", autorestart: "always", instances: [{ port: 0, status: "fatal" }], last_result: te(e, 15, 1, { failure: "launch_failed" }) },
    4: { status: "exited", autorestart: "never", last_result: te(e, 120, 2), instances: [{ status: "exited", last_result: te(e, 120, 2) }] },
    5: { status: "exited", autorestart: "never", last_result: te(e, 500, 0), instances: [{ status: "exited", last_result: te(e, 500, 0) }] },
    6: { status: "stopped", autorestart: "never", instances: [{ status: "stopped" }], last_result: { ended_at: e - 86400000, exit_code: 0 } },
    7: { status: "stopped", lazy_load: !0, instances: [] },
    8: { status: "stopped", instances: [] },
    9: { status: "stopped", instances: [] }
  };
}
function lr(e, t) {
  let s = e === "c0a7150000000000000000a1" ? dr(t) : {};
  return { programs: oe(e).map((a) => {
    let o = { id: a.id, name: a.name, states_known: !0, hoody_kit: a.id >= 100, ...a.boot ? { boot: !0 } : {}, ...a.enabled === !1 ? { enabled: !1 } : {}, ...a.ports ? { port_range: { start: a.ports[0], end: a.ports[1] } } : {} };
    if (a.id < 100)
      return { ...o, ...s[a.id] };
    if (a.name === "hoody-tunnel" && e !== "c0a7150000000000000000a1")
      return { ...o, status: "stopped", lazy_load: !0, autorestart: "always", instances: [] };
    return { ...o, status: "running", autorestart: "always", instances: [{ port: 15000 + (a.id - 100), status: "running", pid: 19000 + (a.id - 100), uptime_s: a0 }] };
  }), temporary: e === "c0a7150000000000000000a1" ? [{ temporary_id: "quick_1760000000_1", name: "http-server", status: "running", expires_at: t + 2400000 }] : [], features: ["restart", "boot_switch"] };
}
var ur = "sess-4f7a2c91", Y = { expose: 5173, pull: 5432 };
function cr(e, t, s) {
  let r = e === "c0a7150000000000000000a1", a = ur;
  switch (t) {
    case "/health":
      return { status: "ok", started: m(s - a0 * 1000) };
    case "/tunnels":
      return { sessions: r ? [{ sessionId: a, peerAddr: "203.0.113.24:51234", protocol: "v2", activeStreams: 2, exposeBindings: [{ bindId: 1, computerPort: Y.expose }], pullBindings: [{ bindId: 2, computerPort: Y.pull, bindAddr: "127.0.0.1" }] }] : [], orphanedSessions: 0 };
    case "/sessions":
      return { sessions: r ? [{ sessionId: a, maxStreams: 1024 }] : [] };
    case "/bindings":
      return { bindings: r ? [{ sessionId: a, bindId: 1, port: Y.expose, mode: "expose" }, { sessionId: a, bindId: 2, port: Y.pull, mode: "pull", bindAddr: "127.0.0.1" }] : [] };
    default:
      return;
  }
}
function n0(e) {
  let t = (i, d, u, l, c, p = "0.0.0.0", _ = "user") => ({ protocol: "tcp", port: i, ip: p, pid: d, user: _, program: u, path: l, args: c }), s = oe(e).filter((i) => i.id >= 100 && (i.name !== "hoody-tunnel" || e === "c0a7150000000000000000a1")).map((i) => t(15000 + (i.id - 100), 19000 + (i.id - 100), i.name, i.command, i.command, "127.0.0.1", "root")), r = "/hoody/plugins/hoody-tunnel/hoody-tunnel", a = "/usr/bin/node", o = e !== "c0a7150000000000000000a1" ? [] : [
    t(3000, 7000, "node", "/usr/bin/node", "node /srv/app/server.js"),
    t(8000, 12000, "node", "/usr/bin/node", "node /srv/app/api.js --port 8000"),
    t(8001, 12001, "node", "/usr/bin/node", "node /srv/app/api.js --port 8001"),
    t(Y.expose, 19008, "hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "0.0.0.0", "root"),
    t(Y.pull, 19008, "hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "/hoody/plugins/hoody-tunnel/hoody-tunnel", "127.0.0.1", "root")
  ];
  return { network_services: [t(22, 410, "sshd", "/usr/sbin/sshd", "/usr/sbin/sshd -D", "0.0.0.0", "root"), ...o, ...s].sort((i, d) => i.port - d.port), terminals: [], displays: [] };
}
function mr(e, t, s, r) {
  if (t === "/health")
    return rr;
  if (t === "/programs/overview")
    return lr(e, r);
  if (t === "/programs")
    return { programs: oe(e).map(nr) };
  let a = /^\/programs\/(\d+)\/logs$/.exec(t);
  if (a)
    return ir(e, a[1], s, r);
  let o = /^\/programs\/(\d+)\/sandbox$/.exec(t);
  if (!o || !oe(e).some((n) => String(n.id) === o[1]))
    return;
  return sr.includes(o[1]) ? tr : er;
}
var O = (e) => ({ kind: "text", text: e }), se = (e, t, s) => ({ kind: "tool_use", tool_id: e, tool_name: t, input: s }), re = (e, t, s = !1) => ({ kind: "tool_result", tool_id: e, output: t, is_error: s }), fr = "Deploy the shop to the staging site and send me its address.", pr = [
  { id: "s-today", cwd: "/home/ada/projects/shop", agoMin: 2, messages: [
    ["user", [O("Fix the failing checkout tests")]],
    ["assistant", [O("I will run the checkout tests first."), se("tu-1", "bash", { command: "npm test -- checkout" })]],
    ["user", [re("tu-1", `Tests: 2 failed, 12 passed, 14 total
  x total rounds the tax once
  x discount and tax together`, !0)]],
    ["assistant", [
      O("Both failures round the tax on every line instead of once on the total. I changed that and ran the tests again."),
      se("tu-2", "edit_file", { path: "src/cart/total.ts", old_string: "lines.reduce((sum, l) => sum + round(l.price * TAX), 0)", new_string: "round(lines.reduce((sum, l) => sum + l.price, 0) * TAX)" }),
      se("tu-3", "bash", { command: "npm test -- checkout" })
    ]],
    ["user", [re("tu-2", "Edited src/cart/total.ts"), re("tu-3", "Tests: 14 passed, 14 total")]],
    ["assistant", [O("All 14 checkout tests pass now. The tax is rounded once, on the order total (src/cart/total.ts).")]]
  ] },
  { id: "s-claude", cwd: "/home/ada", agoMin: 180, acp: !0, messages: [
    ["user", [O("Review the release notes")]],
    ["assistant", [se("tu-1", "read_file", { path: "notes/release-1.4.md" })]],
    ["user", [re("tu-1", Pe["release-1.4.md"])]],
    ["assistant", [O('The notes are clear and short. Two suggestions: add the release date under the title, and say what changed for slow checkout on phones (for example "checkout loads twice as fast").')]]
  ] },
  { id: "s-wait", name: "Deploy the staging site", cwd: "/home/ada/projects/shop", agoMin: 57600, gate: !0, messages: [
    ["user", [O(fr)]],
    ["assistant", [O("I will build the shop first, then deploy it."), se("tu-1", "bash", { command: "npm run build" })]],
    ["user", [re("tu-1", "Build finished in 41 s.")]],
    ["assistant", [O("The build passed. Deploying to staging needs your OK.")]]
  ] },
  { id: "s-delegate", cwd: "/home/ada", agoMin: 1560, fromBot: !0, messages: [
    ["user", [O("Answer the support ticket")]],
    ["assistant", [O('I answered the customer: their order 1042 left the warehouse today, and the tracking link follows by mail. I tagged the ticket "shipping".')]]
  ] },
  { id: "s-old", cwd: "/home/ada", agoMin: 43200, messages: [
    ["user", [O("Plan the backup job")]],
    ["assistant", [O(`A plan for the backup:
1. Back up ~/projects with restic every night at 02:00.
2. Keep 7 daily and 4 weekly snapshots.
3. Check the backup each Sunday and tell you if it fails.`)]]
  ] }
], _r = (e) => e.messages[0][1][0].text;
function hr(e) {
  let t = e.messages.flatMap(([s, r], a) => a > 0 && s === "user" && r.some((o) => o.kind === "text") ? [a - 1] : []);
  if (!e.gate)
    t.push(e.messages.length - 1);
  return t;
}
function yr(e, t, s) {
  let r = m(s - e.agoMin * 60000), a = {
    id: e.id,
    ...e.name ? { name: e.name } : {},
    first_message: _r(e),
    realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
    model: "hoody-ai/hoody-free",
    cwd: e.cwd,
    state: "idle",
    ...e.gate ? { pending_gate: !0 } : {},
    ...e.acp ? { backend_kind: "acp" } : {},
    ...e.fromBot ? { origin: { kind: "bot", bot_uid: "uid-support-desk", bot_id: "support-desk", realm: "f1f1f1f1f1f1f1f1f1f1f1f1", ref: `work-${e.id}` } } : {},
    started_at: r,
    last_request_at: r
  }, o = hr(e), n = o.length + (e.gate ? 1 : 0);
  switch (t) {
    case "":
      return { session: a };
    case "/turns":
      return { session_id: e.id, turns: Array.from({ length: n }, (i, d) => ({ turn_id: `turn-demo-${n - d}`, state: e.gate && d === 0 ? "dispatched" : "completed", accepted_at: r, dispatched_at: r })) };
    case "/transcript":
      return {
        session_id: e.id,
        live: !0,
        realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
        name: e.name ?? "",
        model: a.model,
        cwd: e.cwd,
        after_turn: 0,
        turns_total: o.length,
        turns_returned: o.length,
        turn_boundaries: o,
        started_at: r,
        last_request_at: r,
        messages: e.messages.map(([i, d]) => ({ role: i, blocks: d }))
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
          pending_gate: { type: "confirm", gate_id: 1, generation: 1, tool_name: "bash", gate_cause: "static_stakes", risk: "write", human_only: !1, lease_required: !1, params: { command: "npm run deploy -- --target staging" }, detail: "Deploys the shop to the staging site." },
          pending_gate_ref: { id: "g1-0", generation: 1, type: "confirm", tool_name: "bash", gate_cause: "static_stakes", risk: "write", human_only: !1 }
        } : {}
      };
    default:
      return;
  }
}
function gr(e, t, s) {
  let r = /^\/api\/v1\/agent\/sessions\/(s-[a-z]+)((?:\/[a-z]+)?)$/.exec(e), a = r ? pr.find((o) => o.id === r[1]) : void 0;
  return a && (t === null || t === "f1f1f1f1f1f1f1f1f1f1f1f1" || t === "all") ? yr(a, r[2], s) : void 0;
}
var Nt = {
  "/api/v1/agent/sessions": { items: [], meta: { total: 0, page: 1, limit: 50 } },
  "/api/v1/agent/gates": { items: [], meta: { total: 0, page: 1, limit: 100, omitted: 0 } },
  "/api/v1/agent/sessions/cwds": { cwds: [] },
  "/api/v1/agent/changes": { scope: "scope-empty", tokens: { sessions: "c0:s0", gates: "c0:g0" } },
  "/api/v1/agent/pause": { paused: !1, since_ms: 0, gen: 1 }
};
function o0(e, t) {
  let s;
  try {
    s = new URL(e);
  } catch {
    return null;
  }
  let r = Ts.exec(s.hostname);
  if (!r)
    return null;
  let [, , a, o] = r;
  if (o === "agent" && s.pathname === "/api/v1/agent/bots") {
    let n = s.searchParams.get("realm") ?? "all", i = zt.filter((d) => d.computer === a && (n === "all" || d.realm === n)).map((d) => Xt(d, t));
    return { status: 200, body: { items: i, meta: { total: i.length } } };
  }
  if (o === "agent" && s.pathname.startsWith("/api/v1/agent/bots/")) {
    let n = Is(a, s.pathname.slice(13), s.searchParams.get("realm"), t);
    return n === void 0 ? null : { status: 200, body: n };
  }
  if (o === "files") {
    let n = Qs(a, s, t);
    return n === void 0 ? null : { status: 200, ...n };
  }
  if (o === "daemon" && s.pathname.startsWith("/api/v1/daemon/")) {
    let n = mr(a, s.pathname.slice(14), s.searchParams, t);
    return n === void 0 ? null : { status: 200, body: n };
  }
  if (o === "tunnel" && s.pathname.startsWith("/api/v1/tunnel/")) {
    let n = cr(a, s.pathname.slice(14), t);
    return n === void 0 ? null : { status: 200, body: n };
  }
  if (o === "cron" && s.pathname.startsWith("/api/v1/cron/")) {
    let n = Ps(a, s.pathname.slice(12), s.searchParams, t);
    return n === void 0 ? null : { status: 200, body: n };
  }
  if (o === "exec" && s.pathname.startsWith("/api/v1/exec/")) {
    let n = Gs(a, s.pathname.slice(12), s.searchParams, t);
    return n === void 0 ? null : { status: 200, body: n };
  }
  if (o === "agent" && a === "c0a7150000000000000000a1") {
    let n = gr(s.pathname, s.searchParams.get("realm"), t);
    if (n !== void 0)
      return { status: 200, body: n };
  }
  if (o === "agent" && a !== "c0a7150000000000000000a1" && Nt[s.pathname] !== void 0)
    return { status: 200, body: Nt[s.pathname] };
  if (o === "agent" && s.pathname.startsWith("/api/v1/agent/")) {
    let n = Ss(s.pathname.slice(13));
    if (n !== void 0)
      return { status: 200, body: n };
  }
  if (o === "agent" && s.pathname === "/api/v1/agent/script-instances")
    return { status: 200, body: { instances: [] } };
  if (o === "curl" && s.pathname === "/api/v1/curl/schedule")
    return { status: 200, body: { items: [] } };
  if (o === "agent" && s.pathname === "/api/v1/agent/loops")
    return { status: 200, body: { items: [] } };
  if (o === "logs" && s.pathname === "/_logs")
    return { status: 200, body: Ws(a, s.searchParams, t) };
  if (o === "logs" && s.pathname === "/_logs/stats")
    return { status: 200, body: qs(a, s.searchParams, t) };
  if (o === "notes" && s.pathname.startsWith("/api/v1/notes/")) {
    let n = Ms(a, s.pathname.slice(13), t);
    return n === void 0 ? null : { status: 200, body: n };
  }
  return null;
}

// scripts/term/build/fake-empty.ts
var E = (e, t = "OK") => ({ statusCode: 200, message: t, data: e });
var _a = Object.freeze([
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
  { path: "/users/me/free-tier-status", match: /^\/users\/me\/free-tier-status$/, body: E({ free_eligible: !1, free_ineligibility_reason: "not_available", gate_enabled: !1, unlocked: !1, has_free_server: !1, can_claim: !1, claim_blocked_reason: "not_available", signup_code_failed: !1, hold: null, free_server_waiting: !1, claim_check: null }, "Free-tier status retrieved") },
  { path: "/auth/tokens", match: /^\/auth\/tokens$/, body: E([]) },
  { path: "/auth/tokens/templates", match: /^\/auth\/tokens\/templates$/, body: E([]) }
]);
// scripts/term/build/demo-world.gen.json
var i0 = {
  note: "GENERATED by scripts/term/demo-record.ts from the fixture world. Do not edit: record again.",
  source: "ff23fdfc44033c7e4655f6df1a643325b01508ca41e981ce2c575704e5d1bb0f",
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
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown"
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
      url: "https://6a0000000000000000000001-c0a7150000000000000000a1-agent-1.n12.demo.invalid/api/v1/agent/bots?limit=20&page=1&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown"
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
          "/home/ada/projects/shop",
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
          cwd: "/home/ada/projects/shop",
          id: "s-wait",
          name: "Deploy the staging site",
          first_message: "deploy",
          last_request_at: "2026-10-02T09:00:00.000Z",
          state: "idle",
          pending_gate: !0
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
            cwd: "/home/ada/projects/shop",
            id: "s-today",
            first_message: `Fix the failing checkout tests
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
            cwd: "/home/ada/projects/shop",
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
      url: "https://6a0000000000000000000002-c0a7150000000000000000b2-agent-1.fra-7.demo.invalid/api/v1/agent/bots?limit=100&realm=f1f1f1f1f1f1f1f1f1f1f1f1",
      status: 200,
      body: {
        items: [
          {
            id: "support-desk",
            uid: "uid-support-desk",
            name: "support-desk",
            realm: "f1f1f1f1f1f1f1f1f1f1f1f1",
            session_id: "s-botown"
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
            session_id: "s-botown"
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
            session_id: "s-botown"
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
                  download_invoices: !0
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
                  download_invoices: !0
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
                  download_invoices: !0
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
                  download_invoices: !0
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
                  download_invoices: !0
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
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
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
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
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
              ramdisk: !1,
              computer_image: "debian/13",
              comment: "Storefront staging",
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
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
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
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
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
              created_at: "2026-10-23T08:57:00.000Z"
            },
            {
              id: "c0a7150000000000000000e5",
              name: "ember",
              status: "failed",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000007",
              server_name: "fra-7",
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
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
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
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
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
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
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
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
      },
      at: "2026-10-23T09:00:00.000Z"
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
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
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
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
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
              ramdisk: !1,
              computer_image: "debian/13",
              comment: "Storefront staging",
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
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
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
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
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
              created_at: "2026-10-23T08:57:00.000Z"
            },
            {
              id: "c0a7150000000000000000e5",
              name: "ember",
              status: "failed",
              project_id: "6a0000000000000000000002",
              server_id: "5e0000000000000000000007",
              server_name: "fra-7",
              server: {
                id: "5e0000000000000000000007",
                name: "fra-7",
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
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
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
              server: {
                id: "5e0000000000000000000012",
                name: "n12",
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
              server: {
                id: "5e0000000000000000000003",
                name: "ash-3",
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
      },
      at: "2026-10-23T09:00:00.000Z"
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
              address: "orders@hoodymail.test",
              display_name: "Orders",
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
              address: "orders@hoodymail.test",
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
              subject: "Receipt for your order",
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
              subject: "Receipt for your order",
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
              subject: "Receipt for your order",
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
              subject: "Receipt for your order",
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
              subject: "Receipt for your order",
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
              subject: "Receipt for your order",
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
              address: "orders@hoodymail.test",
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
            message: "bold-moose stopped after running out of memory on ash-3. Start it again from Computers, or open the logs to see what happened.",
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
            message: "gentle-ferret finished being created and is running on ash-3.",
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
            message: "tidy-ibis stopped after running out of memory on fra-7. Start it again from Computers, or open the logs to see what happened.",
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
            message: "proud-stork finished being created and is running on fra-7.",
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
            message: "noble-koala stopped after running out of memory on n12. Start it again from Computers, or open the logs to see what happened.",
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
            message: "bold-sparrow finished being created and is running on n12.",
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
            message: "glad-newt stopped after running out of memory on ash-3. Start it again from Computers, or open the logs to see what happened.",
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
            message: "golden-parrot finished being created and is running on ash-3.",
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
            message: "vivid-marten stopped after running out of memory on fra-7. Start it again from Computers, or open the logs to see what happened.",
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
            message: "deft-tapir finished being created and is running on fra-7.",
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
            message: "atlas stopped after running out of memory on n12. Start it again from Computers, or open the logs to see what happened.",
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
            message: "dune finished being created and is running on n12.",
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
            message: "golden-gazelle stopped after running out of memory on ash-3. Start it again from Computers, or open the logs to see what happened.",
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
            message: "gentle-raven finished being created and is running on ash-3.",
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
            message: "quiet-ocelot stopped after running out of memory on fra-7. Start it again from Computers, or open the logs to see what happened.",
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
            message: "mighty-dolphin finished being created and is running on fra-7.",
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
            message: "happy-finch stopped after running out of memory on n12. Start it again from Computers, or open the logs to see what happened.",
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
              alias: "Acme storefront",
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
              alias: "shop-front",
              url: "https://shop-front.custom-domain.example.test/",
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
            rental_cents: 14900,
            setup_fee_cents: 2900,
            server_id: null,
            rental_id: null,
            ready_by: "2026-11-09T09:00:00.000Z",
            created_at: "2026-11-02T09:00:00.000Z",
            offer_snapshot: {
              name: "Ashburn XL",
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
            rental_cents: 14900,
            setup_fee_cents: 2900,
            server_id: null,
            rental_id: null,
            ready_by: null,
            created_at: "2026-10-12T09:00:00.000Z",
            offer_snapshot: {
              name: "Frankfurt XL",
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
              name: "Tokyo L"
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
var vr = Symbol.for("hoody.term.demoClient"), z = i0, ue = (e) => e.replace(/[?#].*$/s, ""), kr = /* @__PURE__ */ new Set(["limit", "order", "sort", "json", "include_usage"]);
function c0(e) {
  let t = e.replace(/#.*$/s, "").split("?")[1] ?? "";
  return [...new URLSearchParams(t)].filter(([s, r]) => !kr.has(s) && !(s === "page" && r === "1" || s === "offset" && r === "0")).map(([s, r]) => `${s}=${r}`).sort().join("&");
}
var Ue = /* @__PURE__ */ new Map, Be = /* @__PURE__ */ new Map;
for (let e of z.records) {
  let t = `${e.leg} ${e.method} `;
  if (!Ue.has(t + e.url))
    Ue.set(t + e.url, e);
  let s = `${t}${ue(e.url)} ${c0(e.url)}`;
  if (!Be.has(s))
    Be.set(s, e);
}
var q = (e, t) => Ue.get(`${e} GET ${t}`) ?? Be.get(`${e} GET ${ue(t)} ${c0(t)}`), wr = (e) => e.replace(/([?&]realm=)all(?=&|#|$)/, `$1${z.context.realmId}`), d0 = (e, t) => q(e, t) ?? (e === "fetch" ? q(e, wr(t)) : void 0), W = (e, t) => {
  let s = e?.body?.data, r = t ? s?.[t] : s;
  return Array.isArray(r) ? r : [];
}, je = (e) => {
  let t = { ...e.server ?? {} };
  delete t.id;
  let s = qt(String(e.id));
  return { ...e, server: t, ...s ? { proxy_permissions_computer_state: s } : {} };
}, l0 = (e) => ({ total: e.length, page: 1, limit: 100, totalPages: e.length > 0 ? 1 : 0 });
function xr(e) {
  let t = ue(e), s = new URLSearchParams(e.replace(/#.*$/s, "").split("?")[1] ?? ""), r = [...s.keys()].filter((i) => i !== "page" && i !== "limit"), a = q("hoody", "/computers?limit=100"), o = (i, d) => ({ body: { statusCode: 200, message: "OK", data: i }, from: d }), n;
  if (a && (n = /^\/computers\/([0-9a-f]{24})$/.exec(t)) && r.every((i) => i === "runtime")) {
    let i = W(a, "computers").find((u) => u.id === n[1]);
    if (!i)
      return;
    let d = s.get("runtime") === "true" ? { runtime_info: i.status === "running" ? n0(String(i.id)) : null } : {};
    return o({ ...je(i), ...d }, a);
  }
  if (a && t === "/computers" && r.length === 1 && r[0] === "realm_id") {
    let i = W(a, "computers").filter((d) => Array.isArray(d.realm_ids) && d.realm_ids.includes(s.get("realm_id"))).map(je);
    return o({ computers: i, pagination: l0(i) }, a);
  }
  if (a && (n = /^\/projects\/([0-9a-f]{24})\/computers$/.exec(t)) && r.every((i) => i === "include_expired" || i === "include_deleting")) {
    if (!W(q("hoody", "/projects?limit=100"), "projects").some((d) => d.id === n[1]))
      return;
    let i = W(a, "computers").filter((d) => d.project_id === n[1]).map((d) => {
      let u = { ...je(d), server_expired: !1 };
      return delete u.ramdisk, u;
    });
    return o({ computers: i, pagination: l0(i) }, a);
  }
  if ((n = /^\/vault\/keys\/([^/]+)$/.exec(t)) && r.length === 1 && r[0] === "realm_id") {
    let i = q("hoody", `/vault/keys?realm_id=${s.get("realm_id")}`), d = decodeURIComponent(n[1]), u = W(i).find((c) => c.key === d), l = Ft[d];
    return i && u && l !== void 0 ? o({ ...u, value: l }, i) : void 0;
  }
  return;
}
var Sr = "realms.demo.invalid", Tr = /^https:\/\/([0-9a-f]{24})\.realms\.demo\.invalid\/api\/v1$/, Ar = (e) => e === void 0 ? null : Tr.exec(e)?.[1] ?? null;
function Er(e, t, s) {
  let r = W(q("hoody", `/${t}?limit=100`), t).find((a) => a.id === s);
  return r === void 0 ? void 0 : Array.isArray(r.realm_ids) && r.realm_ids.includes(e);
}
function Rr(e, t) {
  let s = new URLSearchParams(t.replace(/#.*$/s, "").split("?")[1] ?? ""), r = [["computers", s.get("computer_id")], ["projects", s.get("project_id")]], a = /^\/(computers|projects)\/([0-9a-f]{24})(?:\/|$)/.exec(ue(t));
  if (a)
    r.push([a[1], a[2]]);
  return r.some(([o, n]) => n !== null && Er(e, o, n) === !1);
}
var Or = { "/computers": "computers", "/projects": "projects", "/events": "events" };
function Nr(e, t, s) {
  let r = Or[ue(t)], a = s?.data, o = r && a && typeof a === "object" ? a[r] : void 0;
  if (!r || !Array.isArray(o))
    return s;
  let n = o.filter((u) => Array.isArray(u.realm_ids) && u.realm_ids.includes(e)), i = { ...a, [r]: n }, d = i.pagination;
  if (d && typeof d === "object")
    i.pagination = { ...d, total: n.length, ..."totalPages" in d ? { totalPages: n.length > 0 ? 1 : 0 } : {}, ..."has_more" in d ? { has_more: !1 } : {} };
  return { ...s, data: i };
}
var Ir = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/, Dr = /(_at|At|mtime|_time)$/, Mr = Date.parse(z.recordedAt), Cr = 157680000000, Lr = (e, t) => Dr.test(e) && Number.isFinite(t) && Math.abs(t - Mr) <= Cr;
function le(e, t, s = "") {
  if (typeof e === "string")
    return Ir.test(e) ? new Date(Date.parse(e) + t).toISOString() : e;
  if (typeof e === "number")
    return Lr(s, e) ? e + t : e;
  if (Array.isArray(e))
    return e.map((r) => le(r, t, s));
  if (e && typeof e === "object")
    return Object.fromEntries(Object.entries(e).map(([r, a]) => [r, le(a, t, r)]));
  return e;
}
var u0 = () => ({ status: 0, notSent: !0, code: "DEMO_READ_ONLY" }), m0 = Object.freeze({ profile: "demo", ...z.context });
function f0(e = Date.now) {
  let t = (s) => e() - Date.parse(s.at ?? z.recordedAt);
  return {
    [vr]: !0,
    identity: { kind: "account", uid: z.account, sid: "demo" },
    realmApiDomain: Sr,
    async request(s, r, a, o) {
      if (s !== "GET")
        throw u0();
      if (o?.beforeWire && !o.beforeWire())
        throw { status: 0, notSent: !0, stale: !0 };
      let n = Ar(o?.base);
      if (n !== null && Rr(n, r))
        throw { status: 404, code: "NOT_FOUND" };
      let i = (l) => n === null ? l : Nr(n, r, l), d = Zt(s, r, e());
      if (d)
        return o?.onEtag?.(null), i(d);
      let u = d0("hoody", r);
      if (!u) {
        let l = xr(r);
        if (!l)
          throw { status: 404, code: "NOT_FOUND" };
        return o?.onEtag?.(null), i(le(l.body, t(l.from)));
      }
      if (u.status < 200 || u.status > 299)
        throw { status: u.status, code: u.body?.error ?? null, data: u.body };
      return o?.onEtag?.(u.etag ?? null), i(le(u.body, t(u)));
    },
    async fetch(s, r, a) {
      if ((r?.method ?? "GET").toUpperCase() !== "GET")
        throw u0();
      if (a?.beforeWire && !a.beforeWire())
        throw { status: 0, notSent: !0, stale: !0 };
      let o = o0(s, e());
      if (o)
        return new Response(o.type ? String(o.body) : JSON.stringify(o.body), { status: o.status, headers: { "content-type": o.type ?? "application/json" } });
      let n = d0("fetch", s);
      if (!n)
        return new Response('{"error":"NOT_FOUND"}', { status: 404, headers: { "content-type": "application/json" } });
      let i = n.status === 204 ? null : n.raw ? String(n.body) : JSON.stringify(le(n.body, t(n)));
      return new Response(i, { status: n.status, headers: { "content-type": n.type ?? "application/json" } });
    }
  };
}

// scripts/term/build/node-runtime.ts
class C extends Error {
  code;
  constructor(e, t) {
    super(`${e}: ${t}`);
    this.code = e;
    this.name = "HubNodeError";
  }
}
var _0 = () => `${process.platform}-${process.arch}`;
function Br(e, t, s = _0()) {
  let r = t[s];
  if (!r)
    throw new C("TERM_HUB_NODE_PLATFORM", `this package carries no terminal Hub library for ${s}`);
  if (process.platform !== "linux")
    throw new C("TERM_HUB_NODE_PLATFORM", `the terminal Hub library is opened through /proc, which ${process.platform} has not`);
  let a;
  try {
    a = M.openSync(Fe.join(e, r.file), M.constants.O_RDONLY | M.constants.O_NOFOLLOW | M.constants.O_NONBLOCK);
  } catch {
    throw new C("TERM_HUB_NODE_LIBRARY", `${r.file} cannot be opened (missing, or a link)`);
  }
  try {
    if (!M.fstatSync(a).isFile())
      throw new C("TERM_HUB_NODE_LIBRARY", `${r.file} is not a regular file`);
    let o = Pr.createHash("sha256"), n = Buffer.alloc(1048576);
    for (let i = 0;; ) {
      let d = M.readSync(a, n, 0, n.length, i);
      if (d === 0)
        break;
      o.update(n.subarray(0, d)), i += d;
    }
    if (o.digest("hex") !== r.sha256)
      throw new C("TERM_HUB_NODE_LIBRARY", `${r.file} is not the library this package was built with`);
  } catch (o) {
    throw M.closeSync(a), o;
  }
  return `/proc/self/fd/${a}`;
}
function Fr(e, t) {
  let s;
  try {
    s = e.dlopen(t, {});
  } catch {
    throw new C("TERM_HUB_NODE_LIBRARY", `this machine cannot load the terminal Hub library for ${_0()}`);
  }
  try {
    e.dlclose(s.lib);
  } catch {}
}
function Zr(e, t = {}) {
  let s = qe(e);
  if (s === null)
    return null;
  let r = Fe.join(s, "node-compile"), a = t.uid ?? process.getuid?.() ?? -1;
  try {
    M.mkdirSync(r, { recursive: !0, mode: 448 });
    let o = M.lstatSync(r);
    if (!o.isDirectory() || a >= 0 && o.uid !== a || (o.mode & 511) !== 448)
      return null;
    return ze(r, a, t.gid ?? process.getgid?.() ?? -1), r;
  } catch {
    return null;
  }
}
function h0(e, t, s = jr.homedir) {
  let r = null;
  return {
    launcher: async () => ({
      runInHubCache: async (o) => (fe(process.env), o()),
      hubMain: (o) => lt(o),
      openStore: async (o) => {
        let n;
        try {
          n = await we();
        } catch {
          n = () => !1;
        }
        let i = o.client?.identity?.uid, d = st({ home: s(), apiOrigin: o.apiOrigin, uid: typeof i === "string" ? i : "", tryLock: n }), u = {};
        try {
          u = nt(d.area);
        } catch {}
        return { store: d, resume: u, close: () => d.close() };
      },
      revokeBootKeysAtLogout: async (o) => {
        let n;
        try {
          n = await we();
        } catch {
          n = () => !1;
        }
        return _t({ home: s(), apiOrigin: o.apiOrigin, uid: o.uid, tryLock: n, revoke: o.revoke });
      },
      installSystemLibrary: async () => {
        throw new C("TERM_HUB_NODE_PLATFORM", "the npm package installs no system library; the standalone hoody binary does (hoody hub --install-library)");
      }
    }),
    load: () => r ??= (async () => {
      let o = pe();
      if (!o)
        throw new C("TERM_HUB_NODE_FFI", `node:ffi is not available in Node ${process.versions.node} (needs Node 26 or later, not started with --no-experimental-ffi)`);
      let n = Br(e, t);
      try {
        Fr(o, n), fe(process.env), process.env.OPENTUI_LIB_PATH = n;
        let i = Zr({ XDG_CACHE_HOME: process.env.XDG_CACHE_HOME, HOME: s() });
        if (i !== null)
          try {
            p0.enableCompileCache?.(i);
          } catch {}
        return await import(Ur(Fe.join(e, "hub-term.js")).href);
      } catch (i) {
        if (process.env.OPENTUI_LIB_PATH === n)
          delete process.env.OPENTUI_LIB_PATH;
        try {
          M.closeSync(Number(n.slice(14)));
        } catch {}
        throw i;
      }
    })(),
    demo: async () => ({ client: f0(), context: { ...m0 } })
  };
}

// hub-node-entry.ts
var ja = h0(import.meta.dirname, { "linux-x64": { file: "libopentui-linux-x64.so", sha256: "b164b5df46c73cc4c963261049c9321ad67d2fda132f403360db70ccca399bf1" }, "linux-arm64": { file: "libopentui-linux-arm64.so", sha256: "48a39b0c4a19d9297610ee21454130fe5d2869e5b582436febee1e75fd58cd49" } });
export {
  ja as hub
};
