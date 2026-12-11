'use client';
import { useEffect } from 'react';

export function Brand() {
  return (
    <span className="brand">
      <svg width="28" height="22" viewBox="0 0 28 22" aria-hidden="true">
        <path d="M8 0h6L6 22H0z" fill="#5DE1E6" /><path d="M16 0h6l-8 22H8z" fill="#5B7CFA" /><path d="M24 0h4l-8 22h-4z" fill="#8A6CFF" />
      </svg>
      <b>QWIK</b>
    </span>
  );
}

export function Header({ right }) {
  return (
    <header className="top">
      <a className="id" href="/" aria-label="Qwik home"><Brand /><span className="powered">Powered by The Spotlight</span></a>
      <div className="right">{right}</div>
    </header>
  );
}

export function Segments({ total, idx }) {
  if (total > 24) return <div className="bar" aria-hidden><i style={{ width: ((idx + 1) / total) * 100 + '%' }} /></div>;
  return <div className="segs" aria-hidden>{Array.from({ length: total }, (_, i) => <i key={i} className={i < idx ? 'done' : i === idx ? 'now' : ''} />)}</div>;
}

export function Badge({ tone = '', children }) {
  return <span className={'badge ' + tone}>{children}</span>;
}

export function Modal({ title, children, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="glass modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
