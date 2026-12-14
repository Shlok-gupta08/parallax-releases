export const plans = [
  { id: '1', label: '1 Mac', regular: '$9.99', price: '$4.99' },
  { id: '3', label: '3 Macs', regular: '$19.99', price: '$9.99' },
];

export function priceLabel({ regular, price }) {
  return `<s aria-label="Regular price ${regular}">${regular}</s> ${price}`;
}
