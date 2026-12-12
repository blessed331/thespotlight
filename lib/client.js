'use client';
import { useEffect, useRef, useState } from 'react';

export async function api(action, body = {}) {
  const r = await fetch('/api/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status });
  return j;
}

// Polls the game state. `off` holds the server-minus-device clock offset.
export function usePoll(body, ms = 1000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const off = useRef(0);
  const kick = useRef(() => {});
  const key = JSON.stringify(body);
  useEffect(() => {
    let dead = false, busy = false, timer;
    const tick = async () => {
      if (busy || dead) return;
      busy = true;
      try {
        const t0 = Date.now();
        const d = await api('state', JSON.parse(key));
        off.current = d.now - (t0 + Date.now()) / 2;
        if (!dead) { setData(d); setError(null); }
      } catch (e) { if (!dead) setError(e); }
      busy = false;
      if (!dead) timer = setTimeout(tick, ms);
    };
    kick.current = () => { clearTimeout(timer); tick(); };
    tick();
    return () => { dead = true; clearTimeout(timer); };
  }, [key, ms]);
  return { data, error, off, refresh: () => kick.current() };
}

// Server-synced "now", ticking every 100ms.
export function useNow(off) {
  const [, setN] = useState(0);
  useEffect(() => { const i = setInterval(() => setN((x) => x + 1), 100); return () => clearInterval(i); }, []);
  return Date.now() + off.current;
}

export function fmtTime(ms) {
  const m = Math.floor((ms || 0) / 60000), s = (((ms || 0) % 60000) / 1000).toFixed(1);
  return m ? `${m}m ${s}s` : `${s}s`;
}

// Redirects to the host sign-in page when nobody is signed in.
export function useHost(router) {
  const [host, setHost] = useState(undefined);
  useEffect(() => {
    api('me').then((r) => (r.host ? setHost(r.host) : router.replace('/host/login'))).catch(() => router.replace('/host/login'));
  }, [router]);
  return host;
}

export function fmtCountdown(ms) {
  let s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  const p = (n) => String(n).padStart(2, '0');
  return d ? `${d}d ${p(h)}:${p(m)}:${p(s)}` : `${p(h)}:${p(m)}:${p(s)}`;
}

export function ord(n) {
  const v = n % 100, t = n % 10;
  return n + (v >= 11 && v <= 13 ? 'th' : t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th');
}
