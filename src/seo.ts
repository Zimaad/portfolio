import { projects } from './data/projects';
import { services } from './data/services';
import { GITHUB_URL, LINKEDIN_URL, SITE_URL, STUDIO_URL } from './data/site';

export interface PageSeo {
  path: string;
  title: string;
  description: string;
  /** Leave out of the sitemap and tell search engines not to list it. */
  noindex?: boolean;
  jsonLd: object[];
}

const PERSON_ID = `${SITE_URL}/#person`;
const absolute = (path: string) => (path === '/' ? `${SITE_URL}/` : SITE_URL + path);

const person = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'Zimaad Azhari',
  url: `${SITE_URL}/`,
  jobTitle: ['Website Designer', 'Software Developer', 'Startup Co-founder'],
  description: 'Freelance website designer and software developer in Mumbai, and co-founder of Zimx Solutions LLP.',
  address: { '@type': 'PostalAddress', addressLocality: 'Mumbai', addressCountry: 'IN' },
  worksFor: { '@type': 'Organization', name: 'Zimx Solutions LLP', url: STUDIO_URL },
  knowsAbout: ['Website design', 'Software development', 'AI agents', 'React', 'Next.js', 'Node.js', 'Python', 'MVP development'],
  sameAs: [GITHUB_URL, LINKEDIN_URL],
};

const breadcrumbs = (name: string, path: string) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: absolute('/') },
    { '@type': 'ListItem', position: 2, name, item: absolute(path) },
  ],
});

/** Every page that search engines should list. The build writes one HTML file for each. */
export const pages: PageSeo[] = [
  {
    path: '/',
    title: 'Zimaad Azhari | Website Designer & Software Developer, Mumbai',
    description: 'Zimaad Azhari is a freelance website designer, software developer and startup co-founder in Mumbai, building websites, web apps and AI tools for clients worldwide.',
    jsonLd: [
      { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: 'Zimaad Azhari', publisher: { '@id': PERSON_ID } },
      person,
    ],
  },
  ...services.map(service => {
    const path = `/services/${service.slug}`;
    return {
      path,
      title: service.metaTitle,
      description: service.metaDescription,
      jsonLd: [
        {
          '@type': 'Service',
          name: service.heading,
          serviceType: service.name,
          description: service.metaDescription,
          url: absolute(path),
          provider: { '@id': PERSON_ID },
          areaServed: ['Mumbai', 'India', 'Worldwide'],
          offers: {
            '@type': 'Offer',
            priceSpecification: { '@type': 'PriceSpecification', minPrice: service.priceFrom, priceCurrency: 'USD' },
          },
        },
        person,
        breadcrumbs(service.name, path),
      ],
    };
  }),
  ...projects.map(project => {
    const path = `/project/${project.slug}`;
    return {
      path,
      title: `${project.title}: ${project.tagline} | Zimaad Azhari`,
      description: project.description,
      jsonLd: [
        {
          '@type': 'CreativeWork',
          name: project.title,
          headline: `${project.title}: ${project.tagline}`,
          description: project.description,
          url: absolute(path),
          creator: { '@id': PERSON_ID },
        },
        person,
        breadcrumbs(project.title, path),
      ],
    };
  }),
];

export const notFoundPage: PageSeo = {
  path: '/404',
  title: 'Page not found | Zimaad Azhari',
  description: 'This page does not exist or has moved.',
  noindex: true,
  jsonLd: [],
};

export const findPage = (pathname: string) =>
  pages.find(page => page.path === (pathname.replace(/\/+$/, '') || '/')) ?? notFoundPage;

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The <head> tags for one page, written into its HTML file at build time. */
export function renderHead(page: PageSeo) {
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = absolute(page.path);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
  ];
  if (page.noindex) return [...tags, '<meta name="robots" content="noindex" />'].join('\n    ');
  const image = `${SITE_URL}/og-image.jpg`;
  tags.push(
    '<meta name="robots" content="index, follow, max-image-preview:large" />',
    `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Zimaad Azhari" />',
    '<meta property="og:locale" content="en_US" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="Zimaad Azhari, website designer and software developer" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  );
  // "<" is escaped so no text can close the script tag early.
  const graph = JSON.stringify({ '@context': 'https://schema.org', '@graph': page.jsonLd }).replace(/</g, '\\u003c');
  tags.push(`<script type="application/ld+json">${graph}</script>`);
  return tags.join('\n    ');
}

export function renderSitemap() {
  const urls = pages.map(page => `  <url><loc>${absolute(page.path)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
