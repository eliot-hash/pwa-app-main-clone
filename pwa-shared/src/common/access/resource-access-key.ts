import { ResourceType } from "../../types/org/roles/enums/resource.enum";
import { UserPayload } from "../../types/auth/dto/user-payload.dto";

export type AccessKey = keyof UserPayload["access"];

/** Maps a domain resource to its key in the user's access profile. */
export const RESOURCE_ACCESS_KEY: Record<ResourceType, AccessKey> = {
  [ResourceType.PWA]: "pwaAccess",
  [ResourceType.PUSHES]: "pushesAccess",
  [ResourceType.DOMAINS]: "domainsAccess",
  [ResourceType.USERS]: "usersAccess",
  [ResourceType.TOKENS]: "tokensAccess",
  [ResourceType.BILLING]: "billingAccess",
  [ResourceType.TEMPLATES]: "templatesAccess",
};
