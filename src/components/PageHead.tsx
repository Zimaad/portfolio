import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SITE_URL } from '../data/site';
import { findPage } from '../seo';

/** Keeps the tab title and page tags right when moving between pages without a reload. */
export default function PageHead() {
  const { pathname } = useLocation();
  useEffect(() => {
    const page = findPage(pathname);
    document.title = page.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', page.description);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE_URL + page.path);
  }, [pathname]);
  return null;
}
