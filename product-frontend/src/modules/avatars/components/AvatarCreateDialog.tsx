'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Checkbox, Input, Modal, Radio, Select, Switch, Textarea } from '@/common/ui';
import { listStudioProjects } from '@/modules/studio/api/studio-projects.api';
import {
  type Avatar,
  createAvatar,
  enhanceAvatarDescription,
  estimateNewAvatar,
  requestCandidates,
  uploadAvatarPhoto,
  uploadStyleReference,
} from '../api/avatars.api';
import { useAvatarCatalog } from '../hooks/useAvatars';
import { formatUsd, ROUTE_LABEL } from '../lib/avatarLabels';
import styles from '../styles/Avatars.module.css';

const COPY = {
  title: 'Nuevo avatar',
  name: 'Nombre',
  kind: 'Tipo',
  framing: 'Encuadre',
  description: 'Descripción',
  descriptionHint: 'Cara, cabello, ropa, colores y actitud. Sin nombres de famosos ni marcas.',
  enhance: 'Mejorar con IA',
  preset: 'Estilo',
  noPreset: 'Sin estilo fijo',
  brand: 'Usar los colores de mi kit de marca',
  project: 'Proyecto',
  global: 'Todos mis proyectos',
  template: 'Set de tomas',
  photos: 'Fotos de la persona (opcional)',
  photosHint: 'Hasta 6 fotos PNG, JPG o WebP de hasta 12 MB.',
  consent: 'La persona de las fotos soy yo o me dio permiso para crear su avatar.',
  fromPhotosAi: 'Generar 4 candidatas con IA a partir de las fotos',
  fromPhotosAsIs: 'Usar mis fotos tal cual (solo se recorta el fondo, sin costo)',
  style: 'Imagen de referencia de estilo (opcional)',
  cost: (usd: string, route: string) =>
    `Las 4 candidatas cuestan ~${usd} con ${route}; el set completo se estima antes de generarlo.`,
  free: 'Las candidatas no tienen costo con tu servidor GPU.',
  noRoute:
    'No hay rutas de imagen: conecta una llave de Gemini, Grok u OpenAI en Conexiones de IA, o usa tus fotos tal cual.',
  create: 'Crear y generar candidatas',
  cancel: 'Cancelar',
  consentNeeded: 'Marca la casilla de permiso para usar las fotos.',
};

export interface AvatarCreateDialogProps {
  open: boolean;
  folderId: string | null;
  onClose: () => void;
  onCreated: (avatar: Avatar) => void;
}

/** Creation form (AV-2.3): describe or upload, then the four anchor candidates start. */
export default function AvatarCreateDialog({
  open,
  folderId,
  onClose,
  onCreated,
}: AvatarCreateDialogProps) {
  const catalog = useAvatarCatalog();
  const projects = useQuery({
    queryKey: ['studio-projects', 'all'],
    queryFn: listStudioProjects,
    enabled: open,
    staleTime: 60_000,
  });
  const estimate = useQuery({
    queryKey: ['avatars', 'estimate', 4],
    queryFn: () => estimateNewAvatar(4),
    enabled: open,
  });
  const [name, setName] = useState('');
  const [kind, setKind] = useState('illustrated');
  const [framing, setFraming] = useState('bust');
  const [description, setDescription] = useState('');
  const [preset, setPreset] = useState('');
  const [brand, setBrand] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [templateId, setTemplateId] = useState('default');
  const [photos, setPhotos] = useState<File[]>([]);
  const [consent, setConsent] = useState(false);
  const [asIs, setAsIs] = useState(false);
  const [style, setStyle] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = (list: Array<{ id: string; label: string }> | undefined) =>
    (list ?? []).map(item => ({ value: item.id, label: item.label }));
  const route = estimate.data?.routes[0];

  const enhance = async () => {
    setEnhancing(true);
    setError(null);
    try {
      setDescription((await enhanceAvatarDescription(kind, description)).description);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setEnhancing(false);
    }
  };

  const submit = async () => {
    if (photos.length > 0 && !consent) return setError(COPY.consentNeeded);
    setBusy(true);
    setError(null);
    try {
      let avatar = await createAvatar({
        name,
        kind,
        framing,
        description,
        stylePreset: preset || null,
        styleFromBrand: brand,
        projectId: projectId || null,
        templateId,
        folderId,
      });
      for (const photo of photos) avatar = await uploadAvatarPhoto(avatar.id, photo, consent);
      if (style) avatar = await uploadStyleReference(avatar.id, style);
      avatar = await requestCandidates(avatar.id, photos.length > 0 && asIs);
      onCreated(avatar);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={COPY.title}
      size="lg"
      onClose={onClose}
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>
            {COPY.cancel}
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            loading={busy}
            disabled={!name.trim() || description.trim().length < 3}
          >
            {COPY.create}
          </Button>
        </>
      }
    >
      <div className={styles.section}>
        <div className={styles.formGrid}>
          <Input
            label={COPY.name}
            value={name}
            maxLength={80}
            required
            onChange={event => setName(event.target.value)}
          />
          <Select
            label={COPY.kind}
            value={kind}
            options={options(catalog.data?.kinds)}
            onChange={event => setKind(event.target.value)}
          />
          <Select
            label={COPY.framing}
            value={framing}
            options={options(catalog.data?.framings)}
            onChange={event => setFraming(event.target.value)}
          />
        </div>
        <Textarea
          label={COPY.description}
          hint={COPY.descriptionHint}
          value={description}
          maxLength={2000}
          autoGrow
          onChange={event => setDescription(event.target.value)}
        />
        <div className={styles.row}>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={enhancing}
            disabled={description.trim().length < 3}
            onClick={() => void enhance()}
          >
            {COPY.enhance}
          </Button>
        </div>
        <div className={styles.formGrid}>
          <Select
            label={COPY.preset}
            value={preset}
            placeholder={COPY.noPreset}
            options={options(catalog.data?.stylePresets)}
            onChange={event => setPreset(event.target.value)}
          />
          <Select
            label={COPY.template}
            value={templateId}
            options={options(catalog.data?.templates)}
            onChange={event => setTemplateId(event.target.value)}
          />
          <Select
            label={COPY.project}
            value={projectId}
            placeholder={COPY.global}
            options={(projects.data ?? []).map(project => ({
              value: project.id,
              label: project.title,
            }))}
            onChange={event => setProjectId(event.target.value)}
          />
        </div>
        <Switch
          label={COPY.brand}
          checked={brand}
          onChange={event => setBrand(event.target.checked)}
        />
        <Input
          label={COPY.photos}
          hint={COPY.photosHint}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          onChange={event => setPhotos(Array.from(event.target.files ?? []).slice(0, 6))}
        />
        {photos.length > 0 && (
          <>
            <Checkbox
              label={COPY.consent}
              checked={consent}
              onChange={event => setConsent(event.target.checked)}
            />
            <Radio
              name="avatar-photos"
              label={COPY.fromPhotosAi}
              checked={!asIs}
              onChange={() => setAsIs(false)}
            />
            <Radio
              name="avatar-photos"
              label={COPY.fromPhotosAsIs}
              checked={asIs}
              onChange={() => setAsIs(true)}
            />
          </>
        )}
        <Input
          label={COPY.style}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={event => setStyle(event.target.files?.[0] ?? null)}
        />
        {estimate.data && (
          <p className={styles.hint}>
            {!route
              ? COPY.noRoute
              : route.costUsd === 0
                ? COPY.free
                : COPY.cost(formatUsd(estimate.data.totalUsd), ROUTE_LABEL[route.id] ?? route.id)}
          </p>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
