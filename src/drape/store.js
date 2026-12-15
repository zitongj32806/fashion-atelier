// 立裁项目存储（浏览器本地 IndexedDB，独立的数据库，不影响纸样仓库）
let dbP = null;
function db() {
  if (dbP) return dbP;
  dbP = new Promise((res, rej) => {
    const r = indexedDB.open('couture-atelier-drape', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbP;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('projects', mode), st = t.objectStore('projects'); const q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };

export async function listProjects() { try { const a = (await tx('readonly', s => s.getAll())) || []; return a.sort((x, y) => y.updated - x.updated); } catch (e) { console.warn(e); return []; } }
export async function getProject(id) { return tx('readonly', s => s.get(id)); }
export async function putProject(p) { p.updated = Date.now(); await tx('readwrite', s => s.put(p)); return p; }
export async function deleteProject(id) { await tx('readwrite', s => s.delete(id)); }
export const newId = () => 'dp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// Float32Array <-> base64（坯布顶点位置）
export function f32ToB64(a) { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
export function b64ToF32(b) { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Float32Array(u.buffer); }

/** 导出 / 导入项目文件 */
export function projectFile(p) { return JSON.stringify({ app: 'couture-atelier-drape', version: 1, project: p }); }
export function parseProjectFile(text) {
  const o = JSON.parse(text);
  if (o.app !== 'couture-atelier-drape' || !o.project) throw new Error('不是裁梦工坊的立裁项目文件');
  const p = o.project; p.id = newId(); p.name = (p.name || '立裁项目') + '（导入）'; p.vaultId = null;
  return p;
}
