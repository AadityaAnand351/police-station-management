import { createContext, useContext, useEffect, useState } from 'react';

const PageMetaContext = createContext({ meta: {}, setMeta: () => {} });

export function PageMetaProvider({ children }) {
  const [meta, setMeta] = useState({ title: '', crumbs: [], text: '', aside: '' });
  return <PageMetaContext.Provider value={{ meta, setMeta }}>{children}</PageMetaContext.Provider>;
}

/**
 * Sets the heading of the current page. crumbs: [{label, to?}]. text: one line of guidance under the
 * title. aside: a short remark at the right end, such as the time of the figures.
 */
export function usePageMeta(title, crumbs = [], text = '', aside = '') {
  const { setMeta } = useContext(PageMetaContext);
  const key = title + JSON.stringify(crumbs) + text + aside;
  useEffect(() => {
    setMeta({ title, crumbs, text, aside });
    document.title = title ? `${title} | PCIMS` : 'PCIMS';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export const usePageMetaValue = () => useContext(PageMetaContext).meta;
