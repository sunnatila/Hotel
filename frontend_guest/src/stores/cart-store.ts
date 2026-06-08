import { create } from "zustand";

export interface CartLine {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  notes: string;
  /** stay_id the cart belongs to — used to auto-wipe on stay change. */
  ownerStayId: string | null;
  add: (item: { id: string; name: string; price: number }) => void;
  remove: (id: string) => void;
  setQty: (id: string, qty: number) => void;
  setNotes: (notes: string) => void;
  clear: () => void;
  /** Tag the cart with the current stay. If the stay changes, the cart
   *  is dropped so a previous guest's selection never reaches the new
   *  guest's invoice. */
  syncOwner: (stayId: string | null) => void;
  totalItems: () => number;
  subtotal: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  lines: [],
  notes: "",
  ownerStayId: null,
  add: (item) =>
    set((s) => {
      const existing = s.lines.find((l) => l.id === item.id);
      if (existing) {
        return {
          lines: s.lines.map((l) =>
            l.id === item.id ? { ...l, quantity: l.quantity + 1 } : l,
          ),
        };
      }
      return { lines: [...s.lines, { ...item, quantity: 1 }] };
    }),
  remove: (id) => set((s) => ({ lines: s.lines.filter((l) => l.id !== id) })),
  setQty: (id, qty) =>
    set((s) => ({
      lines:
        qty <= 0
          ? s.lines.filter((l) => l.id !== id)
          : s.lines.map((l) => (l.id === id ? { ...l, quantity: qty } : l)),
    })),
  setNotes: (notes) => set({ notes }),
  clear: () => set({ lines: [], notes: "" }),
  syncOwner: (stayId) =>
    set((s) =>
      s.ownerStayId === stayId
        ? s
        : { lines: [], notes: "", ownerStayId: stayId },
    ),
  totalItems: () => get().lines.reduce((n, l) => n + l.quantity, 0),
  subtotal: () => get().lines.reduce((s, l) => s + l.price * l.quantity, 0),
}));
