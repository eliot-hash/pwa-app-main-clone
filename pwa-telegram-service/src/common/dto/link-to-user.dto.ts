export class LinkToUserDto {
  userId!: string;
  tgId!: number;
  firstName?: string;
  lastName?: string;
  username?: string;
  hash!: string;
  authDate!: number;
  photoUrl?: string;
}
