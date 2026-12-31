import type React from 'react';

/** Setas, Home e End andam pelas abas de uma barra e levam o foco junto. */
export function andarComTeclado<T extends { id: string }>(event: React.KeyboardEvent<HTMLElement>, itens: readonly T[], atualId: string, onTrocar: (id: T['id']) => void) {
  const atual = itens.findIndex((i) => i.id === atualId);
  const ultimo = itens.length - 1;
  const destino = {
    ArrowRight: atual === ultimo ? 0 : atual + 1,
    ArrowLeft: atual === 0 ? ultimo : atual - 1,
    Home: 0,
    End: ultimo,
  }[event.key];
  if (destino === undefined) return;
  event.preventDefault();
  onTrocar(itens[destino].id);
  event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')[destino]?.focus();
}
