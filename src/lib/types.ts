export type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD: string;
  SESSION_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  // Email for password resets: MAIL_FROM plus either the Cloudflare Email Service binding (EMAIL) or a Resend API key.
  MAIL_FROM?: string;
  SITE_URL?: string;
  EMAIL?: { send(message: { from: string | { email: string; name?: string }; to: string; subject: string; html?: string; text?: string }): Promise<unknown> };
  RESEND_API_KEY?: string;
};

export type Settings = Record<string, string>;

export type Country = { id: number; slug: string; name: string; blurb: string; image: string; sort: number };
export type City = { id: number; country_id: number; name: string };

export type Property = {
  id: number;
  slug: string;
  ref_code: string;
  title: string;
  purpose: 'sale' | 'rent';
  status: 'ready' | 'offplan';
  rent_term: 'monthly' | 'yearly' | null;
  category: 'residential' | 'commercial';
  type: string;
  country_id: number | null;
  city_id: number | null;
  neighborhood: string;
  price: number;
  bedrooms: number | null;
  bathrooms: number | null;
  size_m2: number | null;
  description: string;
  features: string;
  cover_image: string;
  featured: number;
  published: number;
  created_at: string;
  updated_at: string;
  country_name?: string;
  country_slug?: string;
  city_name?: string;
};

export type Inquiry = {
  id: number;
  kind: 'contact' | 'property' | 'listing';
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  property_id: number | null;
  meta: string;
  status: 'new' | 'read' | 'archived';
  created_at: string;
  property_title?: string;
  property_slug?: string;
};

export type Faq = { id: number; question: string; answer: string; sort: number };
export type Service = { id: number; title: string; body: string; sort: number };

export const PROPERTY_TYPES = ['Apartment', 'Villa', 'Townhouse', 'Chalet', 'Penthouse', 'Land', 'Building', 'Office', 'Shop', 'Showroom', 'Warehouse'];

export type Insight = {
  id: number; slug: string; title: string; category: string; country: string; excerpt: string; body: string;
  image: string; published: number; published_at: string; created_at: string; updated_at: string;
};
export const INSIGHT_CATEGORIES = ['Market report', 'Price trends', 'Area guide', 'Investment', 'Buying guide', 'News'];
