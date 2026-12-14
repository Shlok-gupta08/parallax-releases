import { plans, priceLabel } from './plans.js';

const cards = document.querySelector('#plans');
const checkout = cards.dataset.checkout;
document.querySelector('#price').innerHTML = priceLabel(plans[0]);
for (const plan of plans) {
  const card = document.createElement(checkout ? 'a' : 'div');
  card.className = 'plan';
  if (checkout) card.href = checkout + '?macs=' + plan.id;
  const caption = checkout ? 'Review plan →' : 'One-time license';
  card.innerHTML = `${plan.label}<b>${priceLabel(plan)}</b><span>${caption}</span>`;
  cards.append(card);
}
