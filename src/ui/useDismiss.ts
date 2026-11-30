import { useEffect, useRef, useState } from 'react';

/** Estado de um menu suspenso: fecha com Esc (devolvendo o foco) e com clique fora. */
export function useDismiss<T extends HTMLElement = HTMLDivElement>() {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setAberto(false);
      ref.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    };
    const el = ref.current;
    document.addEventListener('pointerdown', fora);
    el?.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora); el?.removeEventListener('keydown', esc); };
  }, [aberto]);
  return { aberto, setAberto, ref };
}
