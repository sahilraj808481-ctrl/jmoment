(() => {
  const config = globalThis.MOMENTS_SUPABASE || {};
  let clientPromise;

  function backendReady() {
    return Boolean(config.url && config.anonKey && /^https:\/\//.test(config.url));
  }

  async function getBackend() {
    if (!backendReady()) throw new Error('Supabase is not configured');
    if (!clientPromise) {
      clientPromise = import('https://esm.sh/@supabase/supabase-js@2').then(({ createClient }) => createClient(config.url, config.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      }));
    }
    return clientPromise;
  }

  async function getSessionUser(client) {
    const { data, error } = await client.auth.getUser();
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    return data?.user || null;
  }

  async function signIn(client) {
    const existing = await getSessionUser(client);
    if (existing) return existing;
    const { data, error } = await client.auth.signInAnonymously();
    if (error) throw error;
    return data.user;
  }

  async function uploadMemory(client, userId, surpriseId, dataUrl) {
    const blob = await (await fetch(dataUrl)).blob();
    const randomId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const path = `${userId}/${surpriseId}/${randomId}.jpg`;
    const { error } = await client.storage.from('moments-photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (error) throw error;
    return client.storage.from('moments-photos').getPublicUrl(path).data.publicUrl;
  }

  async function removeMemories(client, userId, photos) {
    const base = `${config.url}/storage/v1/object/public/moments-photos/`;
    const paths = (photos || []).map(photo => photo.url || '').filter(url => url.startsWith(base)).map(url => decodeURIComponent(url.slice(base.length))).filter(path => path.startsWith(`${userId}/`));
    if (!paths.length) return;
    const { error } = await client.storage.from('moments-photos').remove(paths);
    if (error) throw error;
  }

  globalThis.MomentsBackend = Object.freeze({ backendReady, getBackend, getSessionUser, signIn, uploadMemory, removeMemories });
})();
