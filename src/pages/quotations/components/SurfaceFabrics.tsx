import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react';
import { quotationsApi, type SurfaceFabric } from '../../../api/quotations';
import type { RootState } from '../../../store';
import { createDraftId } from '../../../lib/draftIds';
import { useToast } from '../../../components/ui/Toast';
import { fabricKey } from './surfaceFabricState';
import { prepareFabricPhoto } from '../../../lib/fabricPhotos';
import './SurfaceFabrics.css';

export function FabricPhotoImage({ photo, alt }: { photo?: string | null; alt: string }) {
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [loaded, setLoaded] = useState<{ photo: string; userId?: number; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!photo) return;
    const controller = new AbortController();
    let url = '';
    let active = true;
    setFailed(false);
    quotationsApi.fabricPhotoBlob(photo, controller.signal).then(({ data }) => {
      if (!active) return;
      url = URL.createObjectURL(data);
      setLoaded({ photo, userId, url });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [photo, userId]);
  if (!photo) return <span className="surface-fabric-photo-placeholder"><ImagePlus aria-hidden="true" /><span>No photo</span></span>;
  if (loaded?.photo === photo && loaded.userId === userId) return <a href={loaded.url} target="_blank" rel="noreferrer" title="View fabric photo"><img src={loaded.url} alt={alt} /></a>;
  return <span className="surface-fabric-photo-placeholder">{failed ? 'Photo unavailable' : <Loader2 className="animate-spin" aria-label="Loading photo" />}</span>;
}

export function SurfaceFabricsEditor({ fabrics, onUpdate, onPhotoUploaded, onPendingChange, error }: {
  fabrics: SurfaceFabric[];
  onUpdate: (update: (current: SurfaceFabric[]) => SurfaceFabric[]) => void;
  onPhotoUploaded: (id: string) => void;
  onPendingChange: (delta: number) => void;
  error?: string;
}) {
  const { showToast } = useToast();
  const [uploading, setUploading] = useState<Set<string>>(new Set());
  const uploads = useRef(new Map<string, AbortController>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const controllers = uploads.current;
    return () => { mounted.current = false; for (const controller of controllers.values()) controller.abort(); };
  }, []);
  const update = (key: string, value: Partial<SurfaceFabric>) => onUpdate((rows) => rows.map((row, index) => fabricKey(row, index) === key ? { ...row, ...value } : row));
  const upload = async (key: string, file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      showToast('Choose a JPG, PNG, or WebP photo up to 10 MB.', 'error');
      return;
    }
    const controller = new AbortController();
    uploads.current.set(key, controller);
    setUploading((current) => new Set(current).add(key));
    onPendingChange(1);
    try {
      const prepared = await prepareFabricPhoto(file);
      if (controller.signal.aborted) return;
      const { data } = await quotationsApi.uploadFabricPhoto(prepared, controller.signal);
      onPhotoUploaded(data.id);
      if (mounted.current) update(key, { photo: data.id, photo_url: data.url });
    } catch (error: any) {
      if (!controller.signal.aborted) {
        const message = error?.response?.data?.image;
        showToast(Array.isArray(message) ? message.join(' ') : error?.message === 'Could not prepare this photo.' ? error.message : 'Could not upload this photo. Please try again.', 'error');
      }
    } finally {
      uploads.current.delete(key);
      if (mounted.current) setUploading((current) => { const next = new Set(current); next.delete(key); return next; });
      onPendingChange(-1);
    }
  };
  return <section className="surface-fabrics" aria-label="Surface fabrics">
    <div className="surface-fabrics-heading"><div><h3>Fabrics <span>{fabrics.length}/3</span></h3><p>Add up to three fabrics for this surface.</p></div>
      <button type="button" className="surface-fabric-add" disabled={fabrics.length >= 3} onClick={() => onUpdate((rows) => rows.length >= 3 ? rows : [...rows, { client_id: createDraftId('fabric'), code: '', name: '', photo: null }])}><Plus size={16} />Add Fabric</button>
    </div>
    {error && <p className="surface-fabrics-error" role="alert">{error}</p>}
    <div className="surface-fabrics-list">{fabrics.map((fabric, index) => {
      const key = fabricKey(fabric, index);
      const busy = uploading.has(key);
      return <div key={key} className="surface-fabric-card" role="group" aria-label={`Fabric ${index + 1}`}>
        <div className="surface-fabric-title"><strong>Fabric {index + 1}</strong><button type="button" disabled={busy} aria-label={`Remove fabric ${index + 1}`} onClick={() => onUpdate((rows) => rows.filter((row, rowIndex) => fabricKey(row, rowIndex) !== key))}><Trash2 size={15} /></button></div>
        <div className="surface-fabric-body">
          <div className="surface-fabric-photo"><FabricPhotoImage photo={fabric.photo} alt={fabric.name || fabric.code || `Fabric ${index + 1}`} />
            <label className={`surface-fabric-upload${busy ? ' is-busy' : ''}`}>{busy ? <><Loader2 size={14} className="animate-spin" />Uploading…</> : <><ImagePlus size={14} />{fabric.photo ? 'Replace photo' : 'Upload photo'}</>}
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Fabric ${index + 1} photo`} disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void upload(key, file); }} />
            </label>
            {fabric.photo && <button type="button" className="surface-fabric-remove-photo" disabled={busy} onClick={() => update(key, { photo: null, photo_url: null })}><X size={12} />Remove photo</button>}
          </div>
          <div className="surface-fabric-fields"><label>Fabric code<input className="qbc-input" maxLength={200} value={fabric.code} placeholder="e.g. FB-2041" onChange={(event) => update(key, { code: event.target.value })} /></label>
            <label>Fabric name<input className="qbc-input" maxLength={200} value={fabric.name} placeholder="e.g. Linen sheer" onChange={(event) => update(key, { name: event.target.value })} /></label>
            <span>JPG, PNG, WebP · up to 10 MB. Large photos are resized.</span>
          </div>
        </div>
      </div>;
    })}</div>
  </section>;
}

export function SurfaceFabricsView({ fabrics, legacyCode }: { fabrics?: SurfaceFabric[]; legacyCode?: string }) {
  const rows = fabrics?.length ? fabrics : legacyCode ? [{ code: legacyCode, name: '', photo: null }] : [];
  if (!rows.length) return null;
  return <section className="surface-fabrics surface-fabrics-saved" aria-label="Surface fabrics"><div className="surface-fabrics-heading"><h3>Fabrics <span>{rows.length}/3</span></h3></div>
    <div className="surface-fabrics-list">{rows.map((fabric, index) => <div key={fabricKey(fabric, index)} className="surface-fabric-saved-card"><div className="surface-fabric-photo"><FabricPhotoImage photo={fabric.photo} alt={fabric.name || fabric.code || `Fabric ${index + 1}`} /></div><div><span className="surface-fabric-number">Fabric {index + 1}</span><strong>{fabric.name || 'Fabric name not set'}</strong><span>{fabric.code || 'No fabric code'}</span></div></div>)}</div>
  </section>;
}
