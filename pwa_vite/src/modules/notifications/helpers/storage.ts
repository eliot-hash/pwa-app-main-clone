export const saveTokenToLocalStorage = (token: string): void => {
  localStorage.setItem("push_token", token);
};

export const getTokenFromLocalStorage = (): string | null => {
  return localStorage.getItem("push_token");
};

export const removeTokenFromLocalStorage = (): void => {
  localStorage.removeItem("push_token");
};
