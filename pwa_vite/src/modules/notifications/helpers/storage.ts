const KEY = 'push_subscribed';

export const saveTokenToLocalStorage = (endpoint: string): void => {
  localStorage.setItem(KEY, endpoint);
};

export const getTokenFromLocalStorage = (): string | null => {
  return localStorage.getItem(KEY);
};

export const removeTokenFromLocalStorage = (): void => {
  localStorage.removeItem(KEY);
};
