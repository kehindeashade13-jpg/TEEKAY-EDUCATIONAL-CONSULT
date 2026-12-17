import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function isConfiguredUrl(val: string): boolean {
  return Boolean(val && val.startsWith('http') && !val.includes('YOUR_PROJECT_REF'));
}

function getSupabaseAdminClient() {
  if (!isConfiguredUrl(SUPABASE_URL) || !SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function verifyAdminRequest(req: express.Request): Promise<{ ok: true; adminUserId: string } | { ok: false; status: number; message: string }> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Missing authentication token.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, message: 'Invalid authentication token.' };
  }

  if (!isConfiguredUrl(SUPABASE_URL) || !SUPABASE_ANON_KEY) {
    return { ok: false, status: 503, message: 'Supabase environment variables are not configured on the server.' };
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { ok: false, status: 401, message: 'Session expired or invalid.' };
  }

  const { data: adminRow, error: adminErr } = await userClient
    .from('admins')
    .select('user_id')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (adminErr || !adminRow) {
    return { ok: false, status: 403, message: 'Administrator privileges required.' };
  }

  return { ok: true, adminUserId: userData.user.id };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, serverTime: new Date().toISOString() });
  });

  // Admin: Reset a student's password directly (requires SUPABASE_SERVICE_ROLE_KEY)
  app.post('/api/admin/students/:userId/reset-password', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.message });
      return;
    }

    const userId = String(req.params.userId || '').trim();
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(userId)) {
      res.status(400).json({ error: 'Invalid student user identifier.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      res.status(501).json({
        error: 'Direct password reset requires SUPABASE_SERVICE_ROLE_KEY in server environment variables. You can send a password reset email instead.',
        code: 'SERVICE_ROLE_MISSING',
      });
      return;
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ ok: true, message: 'Student password updated successfully.' });
  });

  // Admin: Delete a student from Supabase Auth + cascade database records
  app.delete('/api/admin/students/:userId', async (req, res) => {
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.message });
      return;
    }

    const userId = String(req.params.userId || '').trim();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(userId)) {
      res.status(400).json({ error: 'Invalid student user identifier.' });
      return;
    }

    const supabaseAdmin = getSupabaseAdminClient();
    if (!supabaseAdmin) {
      res.status(501).json({
        error: 'Full auth deletion requires SUPABASE_SERVICE_ROLE_KEY on the server.',
        code: 'SERVICE_ROLE_MISSING',
      });
      return;
    }

    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ ok: true, message: 'Student account permanently deleted.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          enforce: 'post',
          transform(code, id) {
            const cleanId = id.split('?')[0].replace(/\\/g, '/');
            if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
              return code
                .replace(
                  'ws.send(JSON.stringify(data));',
                  'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
                )
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* Vite HMR WebSocket disabled */'
                );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
