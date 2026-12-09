import { useEffect, useState } from 'react';
import { api } from './api.js';

// Associate each response with the exact request so a previous movie's seats cannot flash on screen.
export function useResource(path, { auth = false, revision = 0 } = {}) {
  const [state, setState] = useState({});
  const key = JSON.stringify([path, auth, revision]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path, { auth, signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ key, data });
      },
      (error) => {
        if (!controller.signal.aborted) setState({ key, error: error.message });
      },
    );
    return () => controller.abort();
  }, [path, auth, key]);
  if (!path) return {};
  return state.key === key ? state : { loading: true };
}
