export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
