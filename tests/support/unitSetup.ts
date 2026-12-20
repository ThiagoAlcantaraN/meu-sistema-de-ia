import { beforeEach } from 'vitest';
import { resetFakeApis } from './fakeApis';
import { setTestEnv } from './testEnv';

setTestEnv('');
beforeEach(resetFakeApis);
