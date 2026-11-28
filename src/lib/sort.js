/** Sort a list by price, or by the featured order. */
export function sortList(list, sort, price, featured = []) {
  const copy = [...list];
  if (sort === 'price-asc') return copy.sort((a, b) => price(a) - price(b));
  if (sort === 'price-desc') return copy.sort((a, b) => price(b) - price(a));
  const rank = (x) => {
    const i = featured.indexOf(x.id);
    return i === -1 ? 99 : i;
  };
  return copy.sort((a, b) => rank(a) - rank(b));
}
