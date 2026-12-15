export const plans = [
  { id: '1', label: '1 Mac', regular: '$9.99', price: '$4.99' },
  { id: '3', label: '3 Macs', regular: '$19.99', price: '$9.99' },
];

export const regionalPricing = {
  USD: {
    currency: 'USD',
    symbol: '$',
    plans: [
      { id: '1', label: '1 Mac', regular: '$9.99', price: '$4.99' },
      { id: '3', label: '3 Macs', regular: '$19.99', price: '$9.99' },
    ],
    upgrade: '$5',
    upgradeExact: '$5.00',
    saveSingle: '$4.99',
    methodsHint: 'One-time payment via Razorpay. License links directly to your account.',
  },
  INR: {
    currency: 'INR',
    symbol: '₹',
    plans: [
      { id: '1', label: '1 Mac', regular: '₹499', price: '₹299' },
      { id: '3', label: '3 Macs', regular: '₹999', price: '₹599' },
    ],
    upgrade: '₹300',
    upgradeExact: '₹300',
    saveSingle: '₹299',
    methodsHint: 'Pay once via UPI, Netbanking, Cards or Wallets on Razorpay. License links directly to your account.',
  },
};

export function catalogFromServerPricing(serverPricing) {
  if (!serverPricing || typeof serverPricing !== 'object') return null;
  const currency = String(serverPricing.currency || '').toUpperCase() === 'INR' ? 'INR' : 'USD';
  const base = regionalPricing[currency];
  return {
    currency,
    symbol: serverPricing.symbol || base.symbol,
    plans: [
      {
        id: '1',
        label: '1 Mac',
        regular: serverPricing.singleRegular || base.plans[0].regular,
        price: serverPricing.single || base.plans[0].price,
      },
      {
        id: '3',
        label: '3 Macs',
        regular: serverPricing.proRegular || base.plans[1].regular,
        price: serverPricing.pro || base.plans[1].price,
      },
    ],
    upgrade: serverPricing.upgrade || base.upgrade,
    upgradeExact: serverPricing.upgradeExact || serverPricing.upgrade || base.upgradeExact,
    saveSingle: serverPricing.saveSingle || serverPricing.single || base.saveSingle,
    methodsHint: base.methodsHint,
  };
}

export async function detectRegionalCatalog({ endpoint, apiKey } = {}) {
  // 1. Prefer authoritative server pricing endpoint when provided by checkout pages.
  if (endpoint && apiKey) {
    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { apikey: apiKey },
      });
      if (res.ok) {
        const data = await res.json();
        const cat = catalogFromServerPricing(data?.pricing);
        if (cat) return cat;
      }
    } catch {
      // Fall through to Cloudflare edge trace below.
    }
  }

  // 2. Same-origin Cloudflare Pages edge trace (zero-latency, zero external API).
  if (typeof fetch === 'function' && typeof location === 'object' && location.protocol === 'https:') {
    try {
      const res = await fetch('/cdn-cgi/trace', { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        const match = text.match(/^loc=([A-Z]{2})$/m);
        if (match && match[1] === 'IN') {
          return regionalPricing.INR;
        }
      }
    } catch {
      // Non-Cloudflare host or offline.
    }
  }

  return regionalPricing.USD;
}

export function priceLabel({ regular, price }) {
  return `<s aria-label="Regular price ${regular}">${regular}</s> ${price}`;
}
