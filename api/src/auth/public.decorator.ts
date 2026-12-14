import { SetMetadata } from '@nestjs/common';

// The key the auth guard looks for. Exported so the guard reads the same name.
export const IS_PUBLIC_KEY = 'isPublic';

// Marks a route (or a whole controller) as open: the auth guard lets it through
// without a token. Every route is protected by default; use this on purpose only.
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
