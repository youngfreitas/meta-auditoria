import { Marca } from '../ui/Marca';
import { Menu } from 'lucide-react';
import { IconButton } from '../ui';

interface HeaderProps {
  /** Abre a gaveta do menu lateral. */
  onAbrirMenu: () => void;
  menuAberto: boolean;
}

/** Barra exibida só em telas estreitas; a partir de 1024px o menu fica fixo. */
export function Header({ onAbrirMenu, menuAberto }: HeaderProps) {
  return (
    <header className="ma-mobilebar">
      <Marca />
      <IconButton icon={Menu} label="Abrir menu" aria-expanded={menuAberto} aria-controls="menu-principal" onClick={onAbrirMenu} />
    </header>
  );
}
