import site from '../data/site.json';

export { site };

export const waLink = (msg: string = site.whatsappMessage) =>
  `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(msg)}`;

export const telLink = `tel:${site.phoneHref}`;

export const fullAddress = `${site.address.street}, ${site.address.city}, ${site.address.region} ${site.address.postalCode}`;

export const absUrl = (path: string) => new URL(path, site.url).toString();

export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

export const sameAs = () =>
  Object.values(site.social).filter((v): v is string => typeof v === 'string' && v.length > 0);

/** Organisation-level FinancialService schema used site-wide. */
export function orgSchema(areaServed: string[] = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FinancialService',
    '@id': `${site.url}/#org`,
    name: site.name,
    url: site.url,
    logo: absUrl('/images/logo.svg'),
    image: absUrl('/images/og-default.png'),
    telephone: site.phone,
    ...(site.email ? { email: site.email } : {}),
    address: {
      '@type': 'PostalAddress',
      streetAddress: site.address.street,
      addressLocality: site.address.city,
      addressRegion: site.address.region,
      postalCode: site.address.postalCode,
      addressCountry: site.address.country,
    },
    geo: { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng },
    openingHours: site.hours,
    priceRange: 'Free consultation',
    areaServed: areaServed.length
      ? areaServed.map((name) => ({ '@type': 'City', name }))
      : [{ '@type': 'State', name: 'Gujarat' }, { '@type': 'State', name: 'Maharashtra' }],
    sameAs: sameAs(),
  };
}

export function faqSchema(faqs: { q: string; a: string }[]) {
  if (!faqs.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

export function breadcrumbSchema(items: { name: string; href: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absUrl(it.href),
    })),
  };
}
