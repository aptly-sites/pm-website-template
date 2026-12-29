// The homepage's reviews: testimonials the company published in Aptly Reviews and its Google
// rating, fetched at BUILD TIME so they ship as static HTML (crawlable, no client-side JS).
// The feed is empty until the company turns them on in Aptly (Reviews -> Wall & widgets), and
// Aptly rebuilds the site when what it shows changes.

import { site } from '../config';

export interface Testimonial {
  quote: string;
  author: string;
  detail?: string;
  /** 1 to 5; left out when the author gave none. */
  rating?: number;
}

export interface GoogleRating {
  /** Google's own average, to one decimal; null when it has none. */
  rating: number | null;
  count: number;
  url: string | null;
}

export interface Reviews {
  /** The published testimonials or, while there are none, the ones in config.ts. */
  testimonials: Testimonial[];
  google: GoogleRating | null;
}

interface Feed {
  items?: Array<{ name?: string; title?: string; rating?: number; text?: string }>;
  google?: Partial<GoogleRating> | null;
}

const FEED_URL = 'https://app.getaptly.com/api/portal/reviews/site/';
// Short on purpose: Aptly's instant preview builds this page without network access.
const TIMEOUT_MS = 4000;
const RETRY_DELAY_MS = 1000;

const requestFeed = (companyId: string) =>
  fetch(`${FEED_URL}${encodeURIComponent(companyId)}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

/** The feed, or an empty one: a build never fails over reviews. */
async function fetchFeed(companyId: string): Promise<Feed> {
  if (!companyId) return {};
  try {
    let res = await requestFeed(companyId);
    // Busy or restarting: one more try, so a passing error does not drop the testimonials.
    if (res.status === 429 || res.status >= 500) {
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
      res = await requestFeed(companyId);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return ((await res.json()) as Feed | null) ?? {};
  } catch (err) {
    console.warn(`Aptly Reviews feed unavailable, building without it: ${err}`);
    return {};
  }
}

const isRating = (value: unknown): value is number =>
  typeof value === 'number' && value >= 1 && value <= 5;

const toTestimonials = (items: Feed['items']): Testimonial[] =>
  (items ?? []).flatMap(({ text, name, title, rating }) =>
    text
      ? [{ quote: text, author: name || '', detail: title, rating: isRating(rating) ? rating : undefined }]
      : []
  );

const toGoogleRating = (google: Feed['google']): GoogleRating | null =>
  google?.count
    ? {
        rating: isRating(google.rating) ? google.rating : null,
        count: google.count,
        url: google.url?.startsWith('https://') ? google.url : null,
      }
    : null;

async function loadReviews(): Promise<Reviews> {
  const feed = await fetchFeed(site.companyId);
  const published = toTestimonials(feed.items);
  return {
    testimonials: published.length ? published : (site.testimonials as Testimonial[]) ?? [],
    google: toGoogleRating(feed.google),
  };
}

let reviews: Promise<Reviews> | undefined;

/** Fetched once per build and shared by every page and component. */
export const getReviews = (): Promise<Reviews> => (reviews ??= loadReviews());

/** Whether the homepage has a reviews section, and so whether the nav links to it. */
export const hasReviews = ({ testimonials, google }: Reviews): boolean =>
  testimonials.length > 0 || google !== null;
