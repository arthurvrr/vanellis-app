import {
  MAX_LINES,
  MAX_QUANTITY,
  lineKey,
  readSavedCart,
  type CartLine,
  type Selection,
} from '@vanellis/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { marca } from '../marca/marca';

// Carrinho guardado no navegador (RF04). Guarda só produto, escolhas e quantidade:
// nome, preço e foto vêm sempre do catálogo atual. Dados do cliente nunca entram aqui (RN02).
// A chave leva o id da marca, que não muda depois de no ar: assim não esvazia carrinhos (RN94).
const STORAGE_KEY = `${marca.id}:carrinho:v1`;

function load(): CartLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    // Nada do que vem do navegador é confiado: item malformado sai, o resto fica (G34).
    return readSavedCart(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

function save(lines: CartLine[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Navegador sem armazenamento (aba anônima, cota cheia): o carrinho vale só nesta visita.
  }
}

export type AddResult = 'added' | 'merged' | 'full';

interface CartContextValue {
  lines: CartLine[];
  add: (productId: number, selection: Selection, quantity: number) => AddResult;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(load);

  useEffect(() => save(lines), [lines]);

  // Mantém abas abertas ao mesmo tempo com o mesmo carrinho.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setLines(load());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const add = useCallback<CartContextValue['add']>(
    (productId, selection, quantity) => {
      const key = lineKey(productId, selection);
      const existing = lines.find((l) => l.key === key);
      if (!existing && lines.length >= MAX_LINES) return 'full';
      setLines((prev) =>
        prev.some((l) => l.key === key)
          ? prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + quantity) } : l))
          : [...prev, { key, productId, selection, quantity }],
      );
      return existing ? 'merged' : 'added';
    },
    [lines],
  );

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, quantity } : l)));
  }, []);

  const remove = useCallback((key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo(() => ({ lines, add, setQuantity, remove, clear }), [lines, add, setQuantity, remove, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart fora do CartProvider');
  return ctx;
}
