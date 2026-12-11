import path from 'node:path';
import { createAppServer } from '../server';

const { app } = createAppServer({
  dbPath: path.join('/tmp', 'taste_of_home.db'),
  artifactsDir: path.join('/tmp', 'models'),
});

export default app;