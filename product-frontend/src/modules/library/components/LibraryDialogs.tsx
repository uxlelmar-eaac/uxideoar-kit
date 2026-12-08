'use client';

import React, { useEffect, useState } from 'react';
import { Button, Input, Modal, Select } from '@/common/ui';
import type { FolderNode } from '../lib/libraryPlaces';

const CANCEL = 'Cancelar';

export interface NameDialogProps {
  open: boolean;
  title: string;
  label: string;
  initial?: string;
  confirm: string;
  maxLength: number;
  busy: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
}

/** One text field (a folder name or an item title) in a modal form. */
export function NameDialog({ open, title, label, initial = '', confirm, maxLength, busy, onClose, onSave }: NameDialogProps) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (open) setValue(initial);
  }, [open, initial]);
  const trimmed = value.trim();
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      dismissible={!busy}
      size="sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed) onSave(trimmed);
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {CANCEL}
          </Button>
          <Button type="submit" loading={busy} disabled={!trimmed}>
            {confirm}
          </Button>
        </>
      }
    >
      <Input label={label} value={value} maxLength={maxLength} autoFocus onChange={(event) => setValue(event.target.value)} />
    </Modal>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirm: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/** A destructive confirmation: nothing is deleted until the red button is pressed. */
export function ConfirmDialog({ open, title, description, confirm, busy, onClose, onConfirm }: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      dismissible={!busy}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {CANCEL}
          </Button>
          <Button variant="danger" loading={busy} onClick={onConfirm}>
            {confirm}
          </Button>
        </>
      }
    >
      {null}
    </Modal>
  );
}

export const NO_FOLDER = '';

export interface FolderPickerDialogProps {
  open: boolean;
  title: string;
  /** Label of the "no folder" option (top level or unfiled). */
  noneLabel: string;
  tree: readonly FolderNode[];
  current: string | null;
  /** Folders that cannot be picked, such as the folder being moved and its subfolders. */
  excluded?: ReadonlySet<string>;
  busy: boolean;
  onClose: () => void;
  onPick: (folderId: string | null) => void;
}

/** Chooses a destination folder from the indented tree. */
export function FolderPickerDialog({ open, title, noneLabel, tree, current, excluded, busy, onClose, onPick }: FolderPickerDialogProps) {
  const [value, setValue] = useState(current ?? NO_FOLDER);
  useEffect(() => {
    if (open) setValue(current ?? NO_FOLDER);
  }, [open, current]);
  const options = [
    { value: NO_FOLDER, label: noneLabel },
    ...tree
      .filter(({ folder }) => !excluded?.has(folder.id))
      .map(({ folder, depth }) => ({ value: folder.id, label: `${'\u2003'.repeat(depth)}${folder.name}` })),
  ];
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      dismissible={!busy}
      size="sm"
      onSubmit={(event) => {
        event.preventDefault();
        onPick(value === NO_FOLDER ? null : value);
      }}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {CANCEL}
          </Button>
          <Button type="submit" loading={busy} disabled={value === (current ?? NO_FOLDER)}>
            Mover
          </Button>
        </>
      }
    >
      <Select label="Carpeta" options={options} value={value} onChange={(event) => setValue(event.target.value)} />
    </Modal>
  );
}
