export interface TelegramSessionTgData {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  photoUrl?: string;
  authDate: number;
  hash: string;
}

export interface TelegramSession {
  mode: SessionMode;
  userId?: string;
  status: 'pending' | 'started' | 'confirmed';
  chatId?: number;
  tgData?: TelegramSessionTgData;
}

export enum SessionMode {
  AUTH = 'auth',
  LINK = 'link'
}