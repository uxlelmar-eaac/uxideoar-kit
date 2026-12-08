'use client';

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  HiArrowDown,
  HiArrowUp,
  HiOutlineBars3,
  HiOutlineDocumentDuplicate,
  HiOutlineFilm,
  HiOutlineLink,
  HiOutlineTrash,
  HiPlus,
} from 'react-icons/hi2';
import { Button, IconButton } from '@/common/ui';
import type { SceneActions } from '../../hooks/useScenesState';
import { scenesCopy as COPY } from '../../i18n/scenes.es';
import { findAsset, stillUrlOf, type SceneAsset } from '../../lib/sceneAssets';
import { isClipAsset } from '../../lib/sceneCards';
import { MAX_SCENES, type StudioScene } from '../../lib/studioScene';
import styles from '../../styles/ScenesWorkspace.module.css';

type SceneListProps = {
  scenes: readonly StudioScene[];
  /** Seconds each scene lasts in the render, by position. */
  seconds: readonly number[];
  assets: readonly SceneAsset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  actions: SceneActions;
  disabled?: boolean;
};

type SceneCardProps = {
  scene: StudioScene;
  index: number;
  count: number;
  seconds: number | undefined;
  assets: readonly SceneAsset[];
  selected: boolean;
  onSelect: () => void;
  actions: SceneActions;
  disabled: boolean;
  canGrow: boolean;
};

function SceneCard({
  scene,
  index,
  count,
  seconds,
  assets,
  selected,
  onSelect,
  actions,
  disabled,
  canGrow,
}: SceneCardProps) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: scene.id,
    disabled,
  });
  const asset = findAsset(assets, scene.backgroundId);
  const thumb = stillUrlOf(assets, scene.backgroundId);
  const isClip = asset ? isClipAsset(asset) : false;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={[
        styles.card,
        selected ? styles.cardSelected : '',
        isDragging ? styles.cardDragging : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <IconButton
        {...attributes}
        {...listeners}
        aria-label={COPY.drag(index)}
        className={styles.dragHandle}
        disabled={disabled}
        icon={<HiOutlineBars3 />}
        size="sm"
      />
      <Button
        aria-current={selected ? 'true' : undefined}
        aria-label={COPY.select(index)}
        className={styles.cardBody}
        onClick={onSelect}
        variant="ghost"
      >
        <span
          className={styles.thumb}
          style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}
          data-empty={scene.backgroundId === null ? 'true' : undefined}
        >
          {isClip && <HiOutlineFilm aria-label={COPY.clip} />}
        </span>
        <span className={styles.cardText}>
          <span className={styles.cardIndex}>
            {COPY.scene(index)}
            <span className={styles.cardSeconds}>
              {seconds !== undefined ? COPY.seconds(seconds) : ''}
              {scene.durationSeconds === undefined ? ` · ${COPY.auto}` : ''}
            </span>
          </span>
          <span className={styles.cardExcerpt}>{scene.text.trim() || '—'}</span>
          {scene.backgroundId === null && <span className={styles.badge}>{COPY.noImage}</span>}
        </span>
      </Button>
      <div className={styles.cardActions} aria-label={COPY.actions(index)} role="group">
        <IconButton
          aria-label={COPY.moveUp(index)}
          disabled={disabled || index === 0}
          icon={<HiArrowUp />}
          onClick={() => actions.reorder(index, index - 1)}
          size="sm"
        />
        <IconButton
          aria-label={COPY.moveDown(index)}
          disabled={disabled || index === count - 1}
          icon={<HiArrowDown />}
          onClick={() => actions.reorder(index, index + 1)}
          size="sm"
        />
        <IconButton
          aria-label={`${COPY.duplicate} · ${COPY.scene(index)}`}
          disabled={disabled || !canGrow}
          icon={<HiOutlineDocumentDuplicate />}
          onClick={() => actions.duplicate(scene.id)}
          size="sm"
        />
        <IconButton
          aria-label={`${COPY.mergeNext} · ${COPY.scene(index)}`}
          disabled={disabled || index === count - 1}
          icon={<HiOutlineLink />}
          onClick={() => actions.mergeWithNext(scene.id)}
          size="sm"
        />
        <IconButton
          aria-label={`${COPY.remove} · ${COPY.scene(index)}`}
          disabled={disabled || count === 1}
          icon={<HiOutlineTrash />}
          onClick={() => actions.remove(scene.id)}
          size="sm"
          variant="danger"
        />
      </div>
    </li>
  );
}

/** Scene cards in video order: drag (or arrow keys on the handle) to reorder. */
export default function SceneList({
  scenes,
  seconds,
  assets,
  selectedId,
  onSelect,
  actions,
  disabled = false,
}: SceneListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = scenes.map(scene => scene.id);
  const positionOf = (id: string | number) => ids.indexOf(String(id));
  const announcements: Announcements = {
    onDragStart: ({ active }) => COPY.dragStart(positionOf(active.id)),
    onDragOver: ({ active, over }) =>
      over ? COPY.dragOver(positionOf(active.id), positionOf(over.id)) : undefined,
    onDragEnd: ({ active, over }) =>
      over ? COPY.dragEnd(positionOf(active.id), positionOf(over.id)) : COPY.dragCancel,
    onDragCancel: () => COPY.dragCancel,
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = positionOf(active.id);
    const to = positionOf(over.id);
    if (from >= 0 && to >= 0) actions.reorder(from, to);
  };

  const canGrow = scenes.length < MAX_SCENES;
  return (
    <section aria-label={COPY.list} className={styles.listPanel}>
      <div className={styles.listHead}>
        <span className={styles.panelTitle}>{COPY.list}</span>
        <span className={styles.count}>{COPY.count(scenes.length, MAX_SCENES)}</span>
      </div>
      <DndContext
        accessibility={{ announcements }}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        sensors={sensors}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol className={styles.list}>
            {scenes.map((scene, index) => (
              <SceneCard
                actions={actions}
                assets={assets}
                canGrow={canGrow}
                count={scenes.length}
                disabled={disabled}
                index={index}
                key={scene.id}
                onSelect={() => onSelect(scene.id)}
                scene={scene}
                seconds={seconds[index]}
                selected={scene.id === selectedId}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <Button
        disabled={disabled || !canGrow}
        onClick={() => actions.add(selectedId ?? undefined)}
        size="sm"
        variant="secondary"
      >
        <HiPlus aria-hidden /> {COPY.add}
      </Button>
    </section>
  );
}
