/* turbo-core.js — حافظهٔ محاسباتی؛ باید قبل از app.js لود شود */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || C.__turbo) return;
C.__turbo = true;

let VER = 1, seq = 0;
const ids = new WeakMap();
let cache = new Map();

const idOf = o => {
  if (!o || typeof o !== 'object') return 0;
  let v = ids.get(o);
  if (v === undefined) { v = ++seq; ids.set(o, v); }
  return v;
};

const KEY = {
  stats: a => idOf(a[0]) + ':' + a[1],
  subjectAvgFor: a => idOf(a[0]) + ':' + a[1] + ':' + a[2],
  subjectSeries: a => idOf(a[0]) + ':' + a[1] + ':' + a[2],
  subjectAvg: a => idOf(a[0]) + ':' + a[1],
  aiStudent: a => idOf(a[0]) + ':' + a[1],
  aiClass: a => idOf(a[0]),
  groupStats: a => idOf(a[0]) + ':' + (a[1] && a[1].id),
  groupRanks: a => idOf(a[0]),
  smartScore: a => idOf(a[0]) + ':' + a[1],
  bestOf: a => idOf(a[0]) + ':' + (a[1] || []).join(','),
  leaderPts: a => idOf(a[0]) + ':' + a[1],
  myRoles: a => idOf(a[0]) + ':' + a[1],
  leaderGids: a => idOf(a[0]) + ':' + a[1],
  judgePerf: a => idOf(a[0]) + ':' + a[1],
  reporterPerf: a => idOf(a[0]) + ':' + a[1],
  audit: a => idOf(a[0]),
  pollCounts: a => idOf(a[0]),
  levelFor: a => idOf(a[0]) + ':' + String(a[1]),
  levelIdxOfScore: a => idOf(a[0]) + ':' + a[1]
};

Object.keys(KEY).forEach(name => {
  const raw = C[name];
  if (typeof raw !== 'function') return;
  const kf = KEY[name];
  const wrapped = function () {
    const k = name + '#' + VER + '#' + kf(arguments);
    const hit = cache.get(k);
    if (hit !== undefined) return hit;
    const v = raw.apply(this, arguments);
    cache.set(k, v);
    return v;
  };
  wrapped.__raw = raw;
  C[name] = wrapped;
});

const rawClone = C.clone;
C.clone = function (o) {
  if (o == null || typeof o !== 'object') return o;
  try { if (typeof structuredClone === 'function') return structuredClone(o); } catch (e) {}
  return rawClone ? rawClone(o) : JSON.parse(JSON.stringify(o));
};

C.__touch = () => { VER++; if (cache.size > 6000) cache.clear(); };
C.__ver = () => VER;
})();
