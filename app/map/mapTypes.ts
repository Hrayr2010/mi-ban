export type PlaceCategory = "buy" | "stamp" | "sticker" | "point" | "favorites";
export type MapPlace = {
  id: number;
  title: string;
  region: string;
  category: PlaceCategory;
  coordinates: [number, number];
  description: string;
  badge: string;
};
