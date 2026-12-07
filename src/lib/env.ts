import 'server-only';

import { parseRuntimeEnv } from './env-schema';

export const env = parseRuntimeEnv(process.env);
