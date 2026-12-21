import type { Test } from 'supertest';
import { issueToken } from '../../server/study/auth';

/** Manda o pedido com o login do dono do site (a senha é a de tests/support/testEnv.ts). */
export const asOwner = (test: Test) => test.set('Authorization', `Bearer ${issueToken().token}`);
