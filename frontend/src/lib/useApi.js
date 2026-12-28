import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api/client';

/**
 * GET a resource and keep loading/error state. Re-fetches when `url` or `params` change.
 * Pass url = null to skip.
 */
export function useApi(url, params) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!!url);
  const [error, setError] = useState('');
  const key = url ? url + JSON.stringify(params || {}) : null;
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const n = ++latest.current;
    setLoading(true);
    setError('');
    try {
      const r = await api.get(url, { params });
      if (n === latest.current) setData(r.data);
    } catch (e) {
      if (n === latest.current && e.response?.status !== 401) setError(errorMessage(e));
    } finally {
      if (n === latest.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  // Report loading until the first response arrives (also covers url switching from null).
  return { data, loading: loading || (!!url && data === null && !error), error, reload: load, setData };
}
