export const kinds = { sale: 'Buy & sell', rental: 'Rentals', free: 'Free' };
export const categories = {
  Books: 'book-open',
  Cycles: 'bike',
  Calculators: 'calculator',
  Electronics: 'laptop',
  Cameras: 'camera',
  Sports: 'volleyball',
  Audio: 'headphones',
  Furniture: 'armchair',
  Other: 'package',
};
export const conditions = ['New', 'Like new', 'Good', 'Fair', 'Needs repair'];
export const states = {
  open: 'Available',
  reserved: 'Reserved',
  rented: 'On rent',
  returning: 'Return pending',
  sold: 'Sold',
  given: 'Given away',
  returned: 'Returned',
  withdrawn: 'Withdrawn',
};
export function price(kind, amount) {
  return kind === 'free'
    ? 'Free'
    : '₹' + amount.toLocaleString('en-IN') + (kind === 'rental' ? ' / day' : '');
}
export function matchesWish(w, l) {
  if (
    (w.category && w.category !== l.category) ||
    (w.kind && w.kind !== l.kind) ||
    (w.maxPrice && l.price > w.maxPrice)
  )
    return false;
  const text = [l.title, l.description, l.category].join(' ').toLowerCase();
  return w.keywords
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
