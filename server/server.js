import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { app } from './app.js';

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');

  // --- Vite Dev / Production Serving ---
  if (!isProduction) {
    const vite = await createViteServer({
      configFile: path.resolve(process.cwd(), 'client', 'vite.config.js'),
      root: path.resolve(process.cwd(), 'client'),
      server: {
        middlewareMode: true,
        watch: {
          ignored: ['**/data/**', '**/*.json', '**/.git/**']
        }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'client', 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
