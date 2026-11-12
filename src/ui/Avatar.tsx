function initials(name: string) {
  const p = String(name || '?').trim().split(/\s+/);
  return ((p[0] || '')[0] || '').toUpperCase() + (p.length > 1 ? (p[p.length - 1][0] || '').toUpperCase() : '');
}

export function Avatar({ name, src, size = 36 }: { name: string; src?: string; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (src) return <img className="ma-avatar" src={src} alt={name || ''} style={style} />;
  return <span className="ma-avatar" style={style} aria-label={name} role="img">{initials(name)}</span>;
}
