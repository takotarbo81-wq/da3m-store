import serverless from 'serverless-http';
import { createApiApp } from '../../app';

export const handler = serverless(createApiApp(), {
  binary: ['image/*', 'application/zip'],
});
