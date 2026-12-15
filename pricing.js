import { detectRegionalCatalog, priceLabel, regionalPricing } from './plans.js';

const cards = document.querySelector('#plans');
const checkout = cards.dataset.checkout;
const heroPrice = document.querySelector('#price');

function renderCatalog(catalog) {
  const activePlans = catalog.plans;
  if (heroPrice) heroPrice.innerHTML = priceLabel(activePlans[0]);
  cards.innerHTML = '';
  for (const plan of activePlans) {
    const card = document.createElement(checkout ? 'a' : 'div');
    card.className = 'plan';
    if (checkout) card.href = checkout + '?macs=' + plan.id;
    const caption = checkout ? 'Review plan →' : 'One-time license';
    card.innerHTML = `${plan.label}<b>${priceLabel(plan)}</b><span>${caption}</span>`;
    cards.append(card);
  }
  // Keep FAQ upgrade cost in sync with detected regional pricing.
  for (const el of document.querySelectorAll('#faq details')) {
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && /upgrading from one Mac to three costs /i.test(node.textContent || '')) {
        node.textContent = node.textContent.replace(
          /costs (?:\$5|₹\d+)\./,
          `costs ${catalog.upgrade}.`,
        );
      }
    }
  }
}

renderCatalog(regionalPricing.USD);

(async () => {
  const detected = await detectRegionalCatalog();
  if (detected.currency !== 'USD') {
    renderCatalog(detected);
  }
})();
