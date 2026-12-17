import { Role } from '../generated/prisma/enums.js';

export interface AuthenticatedRequest {
  user: {
    userId: string;
    storeId: string;
    role: Role;
  };
}
