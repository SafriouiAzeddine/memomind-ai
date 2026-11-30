export interface Note {
  id: string;
  title: string;
  content: string;

  folder?: string;
  category: string;
  tags: string[];

  isFavorite: boolean;

  createdAt: number;
  updatedAt: number;
}
