export interface Category {
  id: string;
  name: string;
  color: string | null;
}

export interface Item {
  id: string;
  name: string;
  quantity: number;
  packed: boolean;
  broughtBack: boolean;
  category?: { id: string; name: string } | null;
}

export interface TemplateItem {
  id?: string;
  name: string;
  categoryId: string | null;
  quantity: number;
  perDay: boolean;
}

export interface Template {
  id: string;
  name: string;
  emoji: string;
  items: TemplateItem[];
}

export interface Participant {
  id: string;
  name: string | null;
  email: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  items: Item[];
  isOwner: boolean;
  owner: Participant;
  members: Participant[];
}

// Fields of an item that can be changed after creation; absent ones are left as they are.
export interface ItemPatch {
  name?: string;
  categoryId?: string | null;
  quantity?: number;
}
