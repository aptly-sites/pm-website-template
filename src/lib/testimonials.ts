// Published testimonials and the Google rating from Aptly Reviews, fetched at BUILD TIME so they
// ship as static HTML (crawlable, no client-side JS). The feed is empty until the company turns
// them on in Aptly (Reviews -> Wall & widgets); Aptly rebuilds the site when what it shows
// changes. Only testimonials the company published, with the author's permission, are in the
// feed, and only first name + last initial: see core's docs/reviews.md ("Aptly Websites").

import { site } from '../config';

export interface Testimonial {
  quote: string;
  author: string;
  detail?: string;
  rating?: number;
}

export interface GoogleRating {
  rating: number | null;
  count: number;
  url: string | null;
}

interface Reviews {
  published: Testimonial[];
  google: GoogleRating | null;
}

interface FeedItem {
  id: string;
  name: string;
  title?: string;
  rating?: number;
  text: string;
  date?: string;
}

const FEED_URL = 'https://app.getaptly.com/api/portal/reviews/site/';

const NONE: Reviews = { published: [], google: null };
let cached: Promise<Reviews> | null = null;

async function fetchFeed(companyId: string): Promise<Reviews> {
  if (!companyId) return NONE;
  try {
    const res = await fetch(`${FEED_URL}${encodeURIComponent(companyId)}`);
    if (!res.ok) return NONE;
    const json = await res.json();
    const published = ((json.items || []) as FeedItem[])
      .filter((item) => item && item.text)
      .map((item) => ({
        quote: item.text,
        author: item.name,
        detail: item.title || '',
        rating: item.rating,
      }));
    const google = json.google && json.google.count > 0 ? (json.google as GoogleRating) : null;
    return { published, google };
  } catch {
    // A build never fails over reviews: testimonials fall back to config.ts below.
    return NONE;
  }
}

function getReviews(): Promise<Reviews> {
  if (!cached) cached = fetchFeed(site.companyId);
  return cached;
}

/**
 * What the homepage shows: the company's published Aptly testimonials, or, while it has none,
 * the ones written into config.ts. Fetched once per build, shared by every page and component.
 */
export async function getTestimonials(): Promise<Testimonial[]> {
  const { published } = await getReviews();
  return published.length ? published : ((site.testimonials || []) as Testimonial[]);
}

/** Google's own rating and review count, when the company chose to show it; otherwise null. */
export async function getGoogleRating(): Promise<GoogleRating | null> {
  return (await getReviews()).google;
}
